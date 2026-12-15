import 'server-only';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { dbConnect } from '@/lib/db';
import { GalleryItem, Media } from '@/lib/models';
import {
  ACCEPTED_MIME_TYPES,
  IMAGE_SPECS,
  MAX_REQUEST_BYTES,
  MAX_UPLOAD_BYTES,
  STORAGE_FOLDERS,
  THUMBNAIL_WIDTH,
  type ImagePurpose,
} from '@/lib/image-specs';
import { deleteObject, isS3Configured, putObject, storageBucket } from '@/lib/storage';

/** Legacy location for images stored before uploads moved into the database. */
const LEGACY_UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads');

/** Everything written to object storage sits under one prefix. */
const KEY_PREFIX = 'cms-media';

export type SavedImage = {
  id: string;
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  size: number;
  /** True when an identical image was already in the library and was reused. */
  duplicate: boolean;
};

/**
 * Validates, normalises and stores an uploaded image.
 *
 * Everything is re-encoded to WebP, which also strips any payload hidden in the
 * original file, and images with a fixed spec are resized and cropped to
 * exactly that size so the layout never shifts. A thumbnail is generated for
 * the library grid and the gallery.
 *
 * The bytes go to S3 when it is configured and to MongoDB otherwise; either
 * way the asset is addressed by /api/media/<id>.webp, so references to it never
 * depend on where it is kept.
 */
export async function saveUpload(
  file: File,
  purpose: ImagePurpose = 'general',
  alt = '',
  uploadedBy: string | null = null
): Promise<SavedImage> {
  if (!file || typeof file === 'string' || file.size === 0) {
    throw new Error('No file was received.');
  }
  if (!ACCEPTED_MIME_TYPES.includes(file.type as (typeof ACCEPTED_MIME_TYPES)[number])) {
    throw new Error('Only JPG, PNG and WebP images can be uploaded.');
  }
  // The CMS compresses large photos in the browser before sending them, so
  // only something that bypassed it can arrive this large.
  if (file.size > MAX_REQUEST_BYTES) {
    throw new Error(
      `That file is ${(file.size / (1024 * 1024)).toFixed(1)} MB, which is too large to receive. ` +
        'Please upload it through the content manager, which compresses it automatically.'
    );
  }

  const spec = IMAGE_SPECS[purpose];
  const inputBuffer = Buffer.from(await file.arrayBuffer());

  // Confirm the bytes really are one of the accepted image formats rather than
  // trusting the declared type, and fail before anything is stored.
  const probe = await sharp(inputBuffer, { failOn: 'error' })
    .metadata()
    .catch(() => null);

  if (!probe || !['jpeg', 'png', 'webp'].includes(probe.format ?? '')) {
    throw new Error('That file is not a readable JPG, PNG or WebP image.');
  }

  const base = sharp(inputBuffer, { failOn: 'error' }).rotate(); // honour EXIF orientation

  if (spec.fixed) {
    base.resize(spec.width, spec.height, {
      fit: 'cover',
      position: 'attention',
      kernel: 'lanczos3',
    });
  } else {
    base.resize({ width: spec.width, withoutEnlargement: true, kernel: 'lanczos3' });
  }

  // A light sharpen restores the crispness downscaling softens.
  base.sharpen({ sigma: 0.5 });

  // Start at high quality and only step down if the result would exceed the
  // stored-size limit. At these dimensions the first pass almost always fits.
  let encoded: { data: Buffer; info: sharp.OutputInfo } | null = null;
  for (const quality of [90, 85, 80, 74, 68]) {
    encoded = await base
      .clone()
      .webp({ quality, effort: 5, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    if (encoded.data.length <= MAX_UPLOAD_BYTES) break;
  }

  if (!encoded || encoded.data.length > MAX_UPLOAD_BYTES) {
    throw new Error('This image could not be compressed under 2 MB. Please try another photo.');
  }

  const { data, info } = encoded;
  const checksum = createHash('sha256').update(data).digest('hex');

  await dbConnect();

  // The same photo uploaded twice for the same purpose produces identical
  // bytes — reuse the existing asset instead of storing it again.
  const existing = await Media.findOne({ checksum, purpose, status: 'active' }).lean();
  if (existing) {
    const found = existing as any;
    return {
      id: String(found._id),
      url: found.url,
      thumbnailUrl: `${found.url}?size=thumb`,
      width: found.width ?? info.width,
      height: found.height ?? info.height,
      size: found.size ?? data.length,
      duplicate: true,
    };
  }

  const thumbnail = await sharp(data)
    .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true, kernel: 'lanczos3' })
    .webp({ quality: 72, effort: 4 })
    .toBuffer();

  const media = new Media({
    url: 'pending',
    filename: `${purpose}-${Date.now().toString(36)}.webp`,
    originalName: file.name?.slice(0, 180) ?? '',
    mimeType: 'image/webp',
    width: info.width,
    height: info.height,
    size: data.length,
    alt,
    purpose,
    checksum,
    uploadedBy,
    status: 'active',
  });

  // The record's own id forms its permanent, immutable URL.
  media.url = `/api/media/${media._id}.webp`;

  if (isS3Configured()) {
    const folder = STORAGE_FOLDERS[purpose] ?? 'general';
    const objectKey = `${KEY_PREFIX}/${folder}/${media._id}.webp`;
    const thumbnailKey = `${KEY_PREFIX}/thumbnails/${media._id}.webp`;

    // Upload first: a failure here must not leave a database record pointing
    // at an object that does not exist.
    await putObject(objectKey, data, 'image/webp');
    try {
      await putObject(thumbnailKey, thumbnail, 'image/webp');
    } catch (error) {
      await deleteObject(objectKey);
      throw error;
    }

    media.storage = 's3';
    media.bucket = storageBucket();
    media.objectKey = objectKey;
    media.thumbnailKey = thumbnailKey;

    try {
      await media.save();
    } catch (error) {
      // Equally, a database failure must not leave objects behind.
      await deleteObject(objectKey);
      await deleteObject(thumbnailKey);
      throw error;
    }
  } else {
    media.storage = 'db';
    media.data = data;
    media.thumbnailData = thumbnail;
    await media.save();
  }

  // A photograph filed under the gallery purpose belongs on the Gallery page
  // the moment it is uploaded — wherever in the CMS it was uploaded from.
  if (purpose === 'gallery') {
    try {
      const last = await GalleryItem.findOne().sort({ order: -1 }).select('order').lean();
      await GalleryItem.create({
        media: media._id,
        title: '',
        description: '',
        status: 'published',
        order: ((last as any)?.order ?? 0) + 1,
      });
    } catch (error) {
      // The image itself is saved; the CMS gallery screen recreates a missing
      // entry on its next load, so this must not fail the upload.
      console.error('Could not add the upload to the gallery:', error);
    }
  }

  return {
    id: String(media._id),
    url: media.url,
    thumbnailUrl: `${media.url}?size=thumb`,
    width: info.width,
    height: info.height,
    size: data.length,
    duplicate: false,
  };
}

/**
 * Removes an image from the library, including its objects in S3 and any
 * file left on disk by an earlier version of the site.
 */
export async function deleteUpload(url?: string | null): Promise<void> {
  if (!url) return;

  await dbConnect();

  if (url.startsWith('/api/media/')) {
    const record = (await Media.findOne({ url }).lean()) as any;
    if (!record) return;

    if (record.storage === 's3') {
      await deleteObject(record.objectKey, record.bucket || undefined);
      await deleteObject(record.thumbnailKey, record.bucket || undefined);
    }

    await Media.deleteOne({ _id: record._id });
    // A gallery entry without its photograph would render as a broken card.
    await GalleryItem.deleteMany({ media: record._id });
    return;
  }

  if (url.startsWith('/uploads/')) {
    const filename = path.basename(url);
    const resolved = path.resolve(path.join(LEGACY_UPLOAD_DIR, filename));

    // Never touch anything outside the uploads directory.
    if (resolved.startsWith(path.resolve(LEGACY_UPLOAD_DIR) + path.sep)) {
      try {
        await fs.unlink(resolved);
      } catch {
        // Already gone — removing the database record below is still correct.
      }
    }

    await Media.deleteOne({ url });
  }
}

/** True when the URL points at a file this app manages. */
export function isManagedUpload(url?: string | null): boolean {
  return Boolean(url && (url.startsWith('/api/media/') || url.startsWith('/uploads/')));
}
