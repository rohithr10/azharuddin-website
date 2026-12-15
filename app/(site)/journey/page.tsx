import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import GalleryGrid from '@/components/site/GalleryGrid';
import PageIntro from '@/components/site/PageIntro';
import Reveal from '@/components/ui/Reveal';
import { getJourneyPhotos, getPage } from '@/lib/data';
import styles from './journey.module.css';

export const dynamic = 'force-dynamic';

const PER_PAGE = 18;

/** Wording the CMS has not been given yet. */
const DEFAULTS = {
  eyebrow: 'Journey',
  title: 'Moments along the way',
  intro: 'A visual record of the places, people and work that have shaped the journey so far.',
};

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage('journey');
  return {
    title: page?.seoTitle || page?.title || DEFAULTS.title,
    description: page?.seoDescription || page?.intro || DEFAULTS.intro,
    alternates: { canonical: '/journey' },
  };
}

type Props = {
  searchParams: Promise<{ q?: string; page?: string }>;
};

export default async function JourneyPage({ searchParams }: Props) {
  const { q = '', page: rawPage = '1' } = await searchParams;
  const current = Math.max(1, Number.parseInt(rawPage, 10) || 1);

  const [page, gallery] = await Promise.all([
    getPage('journey'),
    getJourneyPhotos({ search: q, page: current, limit: PER_PAGE }),
  ]);

  const linkFor = (params: Record<string, string>) => {
    const query = new URLSearchParams();
    if (params.q) query.set('q', params.q);
    if (params.page && params.page !== '1') query.set('page', params.page);
    const string = query.toString();
    return string ? `/journey?${string}` : '/journey';
  };

  // A page number past the end — a stale link, or a photograph deleted since —
  // would otherwise be a dead end with no way back.
  if (current > gallery.pages && gallery.total > 0) {
    redirect(linkFor({ q, page: String(gallery.pages) }));
  }

  return (
    <>
      <PageIntro
        eyebrow={page?.eyebrow || DEFAULTS.eyebrow}
        title={page?.title || DEFAULTS.title}
        intro={page?.intro || DEFAULTS.intro}
        image={page?.image}
      />

      <section className="section">
        <div className="container">
          {page?.body && (
            <Reveal className={styles.body}>
              <div className="prose" dangerouslySetInnerHTML={{ __html: page.body }} />
            </Reveal>
          )}

          <div className={styles.toolbar}>
            <p className={styles.count}>
              {gallery.total === 0
                ? 'No photographs yet'
                : `${gallery.total} photograph${gallery.total === 1 ? '' : 's'}`}
            </p>

            <form className={styles.search} action="/journey" method="get">
              <label className="visually-hidden" htmlFor="gallery-search">
                Search the photographs
              </label>
              <input
                id="gallery-search"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search photographs…"
                className={styles.searchInput}
              />
              <button type="submit" className={styles.searchButton}>
                Search
              </button>
            </form>
          </div>

          {gallery.photos.length > 0 ? (
            <>
              <GalleryGrid photos={gallery.photos} />

              {gallery.pages > 1 && (
                <nav className={styles.pager} aria-label="Photograph pages">
                  {current > 1 && (
                    <Link
                      href={linkFor({ q, page: String(current - 1) })}
                      className="link-arrow link-arrow--muted"
                    >
                      ← Previous
                    </Link>
                  )}
                  <span className={styles.pagerCount}>
                    Page {gallery.page} of {gallery.pages}
                  </span>
                  {current < gallery.pages && (
                    <Link
                      href={linkFor({ q, page: String(current + 1) })}
                      className="link-arrow link-arrow--muted"
                    >
                      Next →
                    </Link>
                  )}
                </nav>
              )}
            </>
          ) : q ? (
            <div className={styles.empty}>
              <p>No photographs match that search.</p>
              <Link href="/journey" className="link-arrow link-arrow--muted">
                Show everything
              </Link>
            </div>
          ) : (
            <p className={styles.empty}>Photographs will be published here soon.</p>
          )}
        </div>
      </section>
    </>
  );
}
