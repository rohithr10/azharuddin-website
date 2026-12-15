/**
 * Single source of truth for upload guidance. The CMS renders these strings
 * next to each upload field, and the server uses maxWidth/maxBytes to
 * normalise what is stored on disk.
 */
export type ImagePurpose =
  | 'hero'
  | 'featured'
  | 'article'
  | 'about'
  | 'footer'
  | 'gallery'
  | 'general';

export type ImageSpec = {
  label: string;
  /** Exact stored width. Uploads are resized to this. */
  width: number;
  /** Exact stored height. Uploads are cropped to this. */
  height: number;
  ratio: string;
  maxBytes: number;
  /** false for the media library, where the original proportions are kept. */
  fixed: boolean;
  note: string;
};

/** Hard limit on the size of an image as stored. The server guarantees it. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Largest request the upload route accepts. Kept below Vercel's 4.5 MB
 * serverless request limit; anything bigger is compressed in the browser first.
 */
export const MAX_REQUEST_BYTES = 4 * 1024 * 1024; // 4 MB

/** Largest original photo the CMS will attempt to compress in the browser. */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024; // 30 MB

export const IMAGE_SPECS: Record<ImagePurpose, ImageSpec> = {
  hero: {
    label: 'Header banner (hero section)',
    width: 1920,
    height: 850,
    ratio: 'about 2.26:1, a wide banner',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: true,
    note: 'A wide, cinematic photograph. Keep the subject slightly right of centre so the headline stays readable.',
  },
  featured: {
    label: 'Featured story image',
    width: 1200,
    height: 675,
    ratio: '16:9',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: true,
    note: 'Used for the highlighted story on the homepage.',
  },
  article: {
    label: 'Journal / article image',
    width: 1200,
    height: 675,
    ratio: '16:9',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: true,
    note: 'Shown on the article card, the journal archive and the top of the article page.',
  },
  about: {
    label: 'About section image',
    width: 800,
    height: 600,
    ratio: '4:3',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: true,
    note: 'A portrait-style photograph works best here.',
  },
  footer: {
    label: 'Footer background image',
    width: 1920,
    height: 300,
    ratio: 'about 6.4:1, a thin strip',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: true,
    note: 'A dark, low-contrast image keeps the footer text readable.',
  },
  gallery: {
    label: 'Journey photograph',
    width: 1600,
    height: 1200,
    ratio: 'any',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: false,
    note: 'Any photograph uploaded here is shown on the Journey page. The original proportions are kept, so portrait and landscape both work.',
  },
  general: {
    label: 'Image',
    width: 1600,
    height: 900,
    ratio: 'any',
    maxBytes: MAX_UPLOAD_BYTES,
    fixed: false,
    note: 'General purpose image for the media library. Proportions are kept as they are.',
  },
};

/** Width of the generated thumbnail used by the library grid and the gallery. */
export const THUMBNAIL_WIDTH = 480;

/**
 * Folder each purpose is filed under in object storage. Storage layout is kept
 * independent of where an asset is used, so the same asset can be reused
 * anywhere without being copied.
 */
export const STORAGE_FOLDERS: Record<ImagePurpose, string> = {
  hero: 'banners',
  featured: 'thumbnails',
  article: 'thumbnails',
  about: 'pages',
  footer: 'banners',
  gallery: 'gallery',
  general: 'general',
};

export const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.webp';

export function describeSpec(purpose: ImagePurpose): string[] {
  const spec = IMAGE_SPECS[purpose];
  return [
    `${spec.fixed ? 'Required size' : 'Recommended size'}: ${spec.width} × ${spec.height} px`,
    `Aspect ratio: ${spec.ratio}`,
    `Saved under ${Math.round(spec.maxBytes / (1024 * 1024))} MB — larger photos are compressed automatically`,
    'Format: JPG, PNG or WebP',
  ];
}
