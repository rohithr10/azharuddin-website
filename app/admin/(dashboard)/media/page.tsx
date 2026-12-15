import MediaUploader from '@/components/admin/MediaUploader';
import MediaLibraryBrowser from '@/components/admin/MediaLibraryBrowser';
import { getMediaLibrary, getMediaUsage } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function MediaPage() {
  const [media, usage] = await Promise.all([getMediaLibrary({ limit: 24 }), getMediaUsage()]);

  return (
    <>
      <div className="a-page-head">
        <div>
          <h1 className="a-title">Media Library</h1>
          <p className="a-subtitle">
            Every image uploaded to the website, reusable anywhere in the content manager. An image
            still in use cannot be deleted — and images that are not in use are the ones shown on
            the public Journey page.
          </p>
        </div>
      </div>

      <MediaUploader />

      <MediaLibraryBrowser initial={media} usage={usage} />
    </>
  );
}
