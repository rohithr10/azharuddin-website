/**
 * Moves media that is currently stored in MongoDB into the configured S3
 * bucket.
 *
 *   npm run migrate:media            # report only, nothing is written
 *   npm run migrate:media -- --apply
 *   npm run migrate:media -- --apply --keep-db-copy
 *
 * Safety properties:
 *   • The object is uploaded and read back before the database row is changed.
 *   • /api/media/<id>.webp stays the canonical URL, so no stored reference,
 *     page, article or setting needs to change.
 *   • The bytes in MongoDB are cleared only after a verified upload, and never
 *     at all with --keep-db-copy, which leaves a rollback in place.
 *   • Re-running is safe: assets already on S3 are skipped.
 *
 * It never creates or reconfigures a bucket. If the bucket does not exist, or
 * the credentials cannot write to it, the script stops and reports why.
 */
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import sharp from 'sharp';
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/azharuddin_next';
const BUCKET = (process.env.AWS_S3_BUCKET_NAME || '').trim();
const REGION = (process.env.AWS_REGION || '').trim();
const ACCESS_KEY = (process.env.AWS_ACCESS_KEY_ID || '').trim();
const SECRET_KEY = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();

const APPLY = process.argv.includes('--apply');
const KEEP_DB_COPY = process.argv.includes('--keep-db-copy');

const KEY_PREFIX = 'cms-media';
const THUMBNAIL_WIDTH = 480;

/** Mirrors STORAGE_FOLDERS in lib/image-specs.ts. */
const FOLDERS = {
  hero: 'banners',
  featured: 'thumbnails',
  article: 'thumbnails',
  about: 'pages',
  footer: 'banners',
  gallery: 'gallery',
  general: 'general',
};

const Media = mongoose.model(
  'Media',
  new mongoose.Schema({}, { strict: false, timestamps: true })
);

function human(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Clears the MongoDB copy of assets that are already served from S3 — the
 * second half of a --keep-db-copy migration. Each object is confirmed present
 * in the bucket before its bytes are dropped.
 */
async function reclaimDatabaseCopies(s3) {
  const docs = await Media.find({ storage: 's3' }).select('+data').sort({ createdAt: 1 });
  const withCopies = docs.filter((doc) => {
    const data = doc.get('data');
    return data && data.length;
  });

  if (!withCopies.length) return;

  console.log(`\n${withCopies.length} migrated asset(s) still hold a database copy.`);

  if (!APPLY) {
    console.log('  (dry run — re-run with --apply to clear them)');
    return;
  }

  let cleared = 0;
  for (const doc of withCopies) {
    const key = doc.get('objectKey');
    try {
      await s3.send(new HeadObjectCommand({ Bucket: doc.get('bucket') || BUCKET, Key: key }));
      await Media.updateOne({ _id: doc._id }, { $unset: { data: '', thumbnailData: '' } });
      cleared += 1;
      console.log(`  cleared ${doc._id}`);
    } catch (error) {
      console.error(`  kept    ${doc._id} — object not confirmed in the bucket (${error.name ?? error.message}).`);
    }
  }
  console.log(`${cleared} database copy/copies cleared.`);
}

async function main() {
  if (!BUCKET || !REGION) {
    console.error(
      'AWS_S3_BUCKET_NAME and AWS_REGION must be set before running this migration.\n' +
        'See docs/S3-SETUP.md for the bucket policy and IAM permissions to review first.'
    );
    process.exitCode = 1;
    return;
  }

  const s3 = new S3Client({
    region: REGION,
    ...(ACCESS_KEY && SECRET_KEY
      ? { credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY } }
      : {}),
  });

  console.log(`Bucket   : ${BUCKET} (${REGION})`);
  console.log(`Credentials: ${ACCESS_KEY && SECRET_KEY ? 'static keys' : 'default chain / IAM role'}`);

  // Confirm the bucket exists and is reachable. This script will not create it.
  // A prefix-scoped list is used rather than HeadBucket so the IAM policy can
  // stay confined to the cms-media/ prefix.
  try {
    await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: `${KEY_PREFIX}/`, MaxKeys: 1 }));
  } catch (error) {
    console.error(
      `\nThe bucket could not be reached: ${error.name ?? error.message}.\n` +
        'This script does not create or modify buckets. Create it and attach the\n' +
        'policy in docs/S3-SETUP.md, then run this again.'
    );
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(MONGODB_URI);
  const host = MONGODB_URI.replace(/^[a-z+]+:\/\//i, '').replace(/^[^@/]*@/, '').split('/')[0];
  console.log(`Database : ${host}\n`);

  const total = await Media.countDocuments({});
  const alreadyOnS3 = await Media.countDocuments({ storage: 's3' });
  const pending = await Media.find({ storage: { $ne: 's3' } })
    .select('+data +thumbnailData')
    .sort({ createdAt: 1 });

  console.log(`${total} asset(s) in the library — ${alreadyOnS3} already on S3, ${pending.length} to move.`);

  if (!pending.length) {
    console.log('Nothing left to move.');
    if (!KEEP_DB_COPY) await reclaimDatabaseCopies(s3);
    return;
  }

  if (!APPLY) {
    for (const doc of pending) {
      const folder = FOLDERS[doc.get('purpose')] ?? 'general';
      console.log(
        `  would upload ${doc._id} → s3://${BUCKET}/${KEY_PREFIX}/${folder}/${doc._id}.webp ` +
          `(${human(doc.get('size') ?? 0)})`
      );
    }
    console.log('\nDry run. Re-run with --apply to perform the migration.');
    return;
  }

  let moved = 0;
  let skipped = 0;
  let failed = 0;

  for (const doc of pending) {
    const id = String(doc._id);
    const data = doc.get('data');

    if (!data || !data.length) {
      console.warn(`  skip  ${id} — no bytes stored in the database (nothing to move).`);
      skipped += 1;
      continue;
    }

    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer ?? data);
    const folder = FOLDERS[doc.get('purpose')] ?? 'general';
    const objectKey = `${KEY_PREFIX}/${folder}/${id}.webp`;
    const thumbnailKey = `${KEY_PREFIX}/thumbnails/${id}.webp`;

    let thumbnail = doc.get('thumbnailData');
    thumbnail = thumbnail && thumbnail.length
      ? Buffer.isBuffer(thumbnail)
        ? thumbnail
        : Buffer.from(thumbnail.buffer ?? thumbnail)
      : null;

    try {
      if (!thumbnail) {
        thumbnail = await sharp(buffer)
          .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true, kernel: 'lanczos3' })
          .webp({ quality: 72, effort: 4 })
          .toBuffer();
      }

      const common = {
        Bucket: BUCKET,
        ContentType: doc.get('mimeType') || 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      };

      await s3.send(new PutObjectCommand({ ...common, Key: objectKey, Body: buffer }));
      await s3.send(new PutObjectCommand({ ...common, Key: thumbnailKey, Body: thumbnail }));

      // Read the object's metadata back before trusting the upload.
      const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: objectKey }));
      if (Number(head.ContentLength) !== buffer.length) {
        throw new Error(
          `uploaded size ${head.ContentLength} does not match source size ${buffer.length}`
        );
      }

      const update = {
        $set: {
          storage: 's3',
          bucket: BUCKET,
          objectKey,
          thumbnailKey,
        },
      };

      if (!doc.get('checksum')) {
        update.$set.checksum = createHash('sha256').update(buffer).digest('hex');
      }
      if (!KEEP_DB_COPY) {
        update.$unset = { data: '', thumbnailData: '' };
      }

      await Media.updateOne({ _id: doc._id }, update);
      moved += 1;
      console.log(`  moved ${id} (${human(buffer.length)})${KEEP_DB_COPY ? ' — database copy kept' : ''}`);
    } catch (error) {
      failed += 1;
      console.error(`  FAIL  ${id} — ${error.message}`);
      console.error('        the database row was left unchanged; the asset still serves from MongoDB.');
    }
  }

  console.log(`\n${moved} moved, ${skipped} skipped, ${failed} failed.`);
  if (KEEP_DB_COPY && moved) {
    console.log(
      'The database still holds a copy of every migrated asset. Once the site has been\n' +
        'verified against S3, re-run without --keep-db-copy to reclaim that space.'
    );
  }
  if (!KEEP_DB_COPY) await reclaimDatabaseCopies(s3);
  if (failed) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
