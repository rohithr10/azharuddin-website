import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/db';
import { Media } from '@/lib/models';
import { getObject } from '@/lib/storage';

export const runtime = 'nodejs';

/**
 * Serves an uploaded image, wherever its bytes are kept.
 *
 * Assets uploaded before object storage was configured live in MongoDB; newer
 * ones live in a private S3 bucket. Both answer on this URL, so moving an asset
 * between them breaks nothing and the bucket never has to be public.
 *
 * Every stored image has an immutable URL — replacing an image creates a new
 * record — so responses can be cached indefinitely. `?size=thumb` returns the
 * smaller copy used by the library grid and the gallery.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const objectId = id.replace(/\.[a-z0-9]+$/i, '');

  if (!/^[a-f0-9]{24}$/i.test(objectId)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const wantsThumbnail = new URL(request.url).searchParams.get('size') === 'thumb';

  try {
    await dbConnect();
    const media = (await Media.findById(objectId)
      .select('+data +thumbnailData mimeType storage bucket objectKey thumbnailKey')
      .lean()) as any;

    if (!media) {
      return new NextResponse('Not found', { status: 404 });
    }

    let bytes: Buffer | null = null;

    if (media.storage === 's3') {
      // Fall back to the full-size object for records stored before
      // thumbnails were generated.
      const key = wantsThumbnail ? media.thumbnailKey || media.objectKey : media.objectKey;
      if (key) {
        bytes = await getObject(key, media.bucket || undefined);
      }
    } else {
      const raw = wantsThumbnail ? (media.thumbnailData ?? media.data) : media.data;
      if (raw) {
        // A lean() read returns BSON Binary rather than a Node Buffer, and its
        // `length` is a method — normalise before reading the byte count.
        bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw.buffer ?? raw.value?.() ?? raw);
      }
    }

    if (!bytes) {
      return new NextResponse('Not found', { status: 404 });
    }

    // Buffer is backed by ArrayBufferLike, which is not accepted as a response
    // body; Uint8Array.from gives a plain ArrayBuffer-backed view.
    const body = Uint8Array.from(bytes);

    return new NextResponse(body, {
      status: 200,
      headers: {
        'content-type': media.mimeType || 'image/webp',
        'cache-control': 'public, max-age=31536000, immutable',
        'content-length': String(bytes.byteLength),
      },
    });
  } catch (error) {
    console.error('Could not serve media:', error);
    return new NextResponse('Not found', { status: 404 });
  }
}
