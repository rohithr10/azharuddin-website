import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import GalleryGrid from '@/components/site/GalleryGrid';
import PageIntro from '@/components/site/PageIntro';
import SectionBlocks from '@/components/site/SectionBlocks';
import Reveal from '@/components/ui/Reveal';
import { getGalleryCategories, getGalleryItems, getPage } from '@/lib/data';
import styles from './journey.module.css';

export const dynamic = 'force-dynamic';

const PER_PAGE = 18;

/**
 * The page content still lives under its original key when the site has not
 * been migrated yet, so both are accepted.
 */
async function getJourneyPage() {
  return (await getPage('journey')) ?? (await getPage('media'));
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await getJourneyPage();
  return {
    title: page?.seoTitle || page?.title || 'Gallery',
    description: page?.seoDescription || page?.intro,
    alternates: { canonical: '/journey' },
  };
}

type Props = {
  searchParams: Promise<{ category?: string; q?: string; page?: string }>;
};

export default async function JourneyPage({ searchParams }: Props) {
  const { category = '', q = '', page: rawPage = '1' } = await searchParams;
  const current = Math.max(1, Number.parseInt(rawPage, 10) || 1);

  const [page, gallery, categories] = await Promise.all([
    getJourneyPage(),
    getGalleryItems({ category, search: q, page: current, limit: PER_PAGE }),
    getGalleryCategories(),
  ]);

  const hasFilters = Boolean(category || q);
  const linkFor = (params: Record<string, string>) => {
    const query = new URLSearchParams();
    if (params.category) query.set('category', params.category);
    if (params.q) query.set('q', params.q);
    if (params.page && params.page !== '1') query.set('page', params.page);
    const string = query.toString();
    return string ? `/journey?${string}` : '/journey';
  };

  // A page number past the end — a stale link, or a photograph removed since —
  // would otherwise be a dead end with no way back.
  if (current > gallery.pages && gallery.total > 0) {
    redirect(linkFor({ category, q, page: String(gallery.pages) }));
  }

  return (
    <>
      <PageIntro
        eyebrow={page?.eyebrow || 'Gallery'}
        title={page?.title || 'Moments along the way'}
        intro={
          page?.intro ||
          'A visual record of the places, people and work that have shaped the journey so far.'
        }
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
            <nav className={styles.filters} aria-label="Filter photographs">
              <Link
                href={linkFor({ q })}
                className={styles.filter}
                data-active={!category ? 'true' : 'false'}
              >
                All
              </Link>
              {categories.map((item) => (
                <Link
                  key={item.id}
                  href={linkFor({ category: item.slug, q })}
                  className={styles.filter}
                  data-active={category === item.slug ? 'true' : 'false'}
                >
                  {item.name}
                </Link>
              ))}
            </nav>

            <form className={styles.search} action="/journey" method="get">
              {category && <input type="hidden" name="category" value={category} />}
              <label className="visually-hidden" htmlFor="gallery-search">
                Search the gallery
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

          {gallery.items.length > 0 ? (
            <>
              <GalleryGrid items={gallery.items} />

              {gallery.pages > 1 && (
                <nav className={styles.pager} aria-label="Gallery pages">
                  {current > 1 && (
                    <Link
                      href={linkFor({ category, q, page: String(current - 1) })}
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
                      href={linkFor({ category, q, page: String(current + 1) })}
                      className="link-arrow link-arrow--muted"
                    >
                      Next →
                    </Link>
                  )}
                </nav>
              )}
            </>
          ) : hasFilters ? (
            <div className={styles.empty}>
              <p>No photographs match that search.</p>
              <Link href="/journey" className="link-arrow link-arrow--muted">
                Show everything
              </Link>
            </div>
          ) : page?.sections?.length ? (
            // Nothing in the gallery yet, but this page already had content —
            // keep showing it rather than leaving the page blank.
            <div className={styles.list}>
              <SectionBlocks sections={page.sections} variant="media" />
            </div>
          ) : (
            <p className={styles.empty}>Photographs will be published here soon.</p>
          )}
        </div>
      </section>
    </>
  );
}
