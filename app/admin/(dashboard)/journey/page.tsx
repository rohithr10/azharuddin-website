import Link from 'next/link';
import GalleryManager from '@/components/admin/GalleryManager';
import { getCategories, getGalleryAdmin } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function JourneyGalleryPage() {
  const [items, categories] = await Promise.all([getGalleryAdmin(), getCategories()]);

  return (
    <>
      <div className="a-page-head">
        <div>
          <h1 className="a-title">Gallery</h1>
          <p className="a-subtitle">
            The photographs shown on the Gallery page. Every image comes from the media library, so
            the same picture can be used elsewhere on the site as well.
          </p>
        </div>
        <Link href="/journey" className="a-btn a-btn--secondary" target="_blank">
          View Gallery ↗
        </Link>
      </div>

      <GalleryManager items={items} categories={categories} />
    </>
  );
}
