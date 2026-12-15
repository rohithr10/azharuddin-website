'use client';

import { useCallback, useEffect, useState } from 'react';
import ConfirmSubmit from './ConfirmSubmit';
import CopyButton from './CopyButton';
import { deleteMediaAction, updateMediaAltAction } from '@/app/admin/actions';
import { IMAGE_SPECS } from '@/lib/image-specs';
import { formatDate } from '@/lib/utils';
import type { MediaListResult, MediaView } from '@/lib/types';

type Props = {
  initial: MediaListResult;
  /** Where each asset is used, so one in use cannot be deleted by accident. */
  usage: Record<string, string[]>;
};

const PURPOSES = [
  { value: '', label: 'All images' },
  ...Object.entries(IMAGE_SPECS).map(([value, spec]) => ({ value, label: spec.label })),
];

/**
 * The library screen: browse, search, inspect and tidy up every asset.
 * Selecting an image opens its details, where alt text can be corrected
 * without re-uploading the file.
 */
export default function MediaLibraryBrowser({ initial, usage }: Props) {
  const [items, setItems] = useState<MediaView[]>(initial.items);
  const [page, setPage] = useState(initial.page);
  const [pages, setPages] = useState(initial.pages);
  const [total, setTotal] = useState(initial.total);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initial.items[0]?.id ?? null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams({ page: String(page), limit: '24' });
        if (search.trim()) query.set('q', search.trim());
        if (filter) query.set('purpose', filter);

        const response = await fetch(`/api/admin/media?${query}`, { signal });
        if (!response.ok) throw new Error('The library could not be loaded.');

        const data = await response.json();
        setItems(data.items ?? []);
        setPages(data.pages ?? 1);
        setTotal(data.total ?? 0);
      } catch (caught) {
        if ((caught as Error)?.name === 'AbortError') return;
        setError(caught instanceof Error ? caught.message : 'The library could not be loaded.');
      } finally {
        setLoading(false);
      }
    },
    [page, search, filter]
  );

  // Skip the first run: the server already rendered that exact page.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) return;
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, touched]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const usedIn = selected ? (usage[selected.url] ?? []) : [];

  return (
    <>
      <div className="a-library-toolbar">
        <input
          type="search"
          className="a-input"
          placeholder="Search by file name or description…"
          value={search}
          onChange={(event) => {
            setTouched(true);
            setPage(1);
            setSearch(event.target.value);
          }}
          aria-label="Search the media library"
        />
        <select
          className="a-input"
          value={filter}
          onChange={(event) => {
            setTouched(true);
            setPage(1);
            setFilter(event.target.value);
          }}
          aria-label="Filter by what the image is for"
        >
          {PURPOSES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className="a-view-toggle" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
            Grid
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            List
          </button>
        </div>
      </div>

      {error && (
        <p className="a-notice a-notice--error" style={{ marginTop: '1rem' }}>
          {error}
        </p>
      )}

      {items.length === 0 && !loading ? (
        <p className="a-empty" style={{ marginTop: '1.25rem' }}>
          {search || filter ? 'No images match that search.' : 'No images uploaded yet.'}
        </p>
      ) : (
        <div className="a-library-layout">
          <div>
            {view === 'grid' ? (
              <div className="a-media-grid">
                {items.map((item) => {
                  const inUse = usage[item.url] ?? [];
                  return (
                    <div
                      className="a-media-card"
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={item.id === selectedId}
                      data-selected={item.id === selectedId ? 'true' : 'false'}
                      onClick={() => setSelectedId(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setSelectedId(item.id);
                        }
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.thumbnailUrl} alt={item.alt || item.originalName} loading="lazy" />
                      <div className="a-media-meta">
                        <strong
                          style={{
                            color: 'var(--a-ink)',
                            fontSize: '0.8rem',
                            wordBreak: 'break-all',
                          }}
                        >
                          {item.originalName || item.filename}
                        </strong>
                        <span>
                          {item.width} × {item.height} px · {(item.size / 1024).toFixed(0)} KB
                        </span>
                        <span>
                          {item.purpose} · {formatDate(item.createdAt)}
                        </span>
                        {inUse.length > 0 && (
                          <span style={{ color: 'var(--a-success)' }}>In use — {inUse.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="a-library-list">
                {items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className="a-library-row"
                    data-selected={item.id === selectedId ? 'true' : 'false'}
                    onClick={() => setSelectedId(item.id)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.thumbnailUrl} alt="" loading="lazy" />
                    <span>
                      <span className="a-library-row-name">{item.originalName || item.filename}</span>
                      <br />
                      <span className="a-library-row-meta">
                        {item.width} × {item.height} px · {(item.size / 1024).toFixed(0)} KB ·{' '}
                        {item.purpose}
                        {(usage[item.url] ?? []).length > 0 ? ' · in use' : ''}
                      </span>
                    </span>
                    <span className="a-library-row-meta">{formatDate(item.createdAt)}</span>
                  </button>
                ))}
              </div>
            )}

            {pages > 1 && (
              <div className="a-picker-pager">
                <button
                  type="button"
                  className="a-btn a-btn--ghost"
                  onClick={() => {
                    setTouched(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  disabled={page <= 1 || loading}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {pages} · {total} image{total === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  className="a-btn a-btn--ghost"
                  onClick={() => {
                    setTouched(true);
                    setPage((p) => Math.min(pages, p + 1));
                  }}
                  disabled={page >= pages || loading}
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {selected && (
            <aside className="a-details" aria-label="Image details">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selected.thumbnailUrl} alt={selected.alt || ''} />

              <dl>
                <dt>File</dt>
                <dd>{selected.originalName || selected.filename}</dd>
                <dt>Size</dt>
                <dd>
                  {selected.width} × {selected.height} px · {(selected.size / 1024).toFixed(0)} KB
                </dd>
                <dt>Used for</dt>
                <dd>{IMAGE_SPECS[selected.purpose as keyof typeof IMAGE_SPECS]?.label ?? selected.purpose}</dd>
                <dt>Stored in</dt>
                <dd>{selected.storage === 's3' ? 'S3 bucket' : 'Database'}</dd>
                <dt>Uploaded</dt>
                <dd>{formatDate(selected.createdAt)}</dd>
              </dl>

              {usedIn.length > 0 && <p className="a-inuse">In use — {usedIn.join(', ')}</p>}

              <form action={updateMediaAltAction} style={{ marginTop: '0.85rem' }}>
                <input type="hidden" name="id" value={selected.id} />
                <div className="a-field">
                  <label className="a-label" htmlFor={`title-${selected.id}`}>
                    Title
                  </label>
                  <input
                    id={`title-${selected.id}`}
                    className="a-input"
                    name="title"
                    defaultValue={selected.title}
                    maxLength={160}
                    key={`title-${selected.id}`}
                  />
                </div>
                <div className="a-field">
                  <label className="a-label" htmlFor={`alt-${selected.id}`}>
                    Description (for screen readers and SEO)
                  </label>
                  <input
                    id={`alt-${selected.id}`}
                    className="a-input"
                    name="alt"
                    defaultValue={selected.alt}
                    maxLength={200}
                    key={`alt-${selected.id}`}
                  />
                </div>
                <button type="submit" className="a-btn a-btn--secondary">
                  Save details
                </button>
              </form>

              <div className="a-media-actions" style={{ marginTop: '0.85rem' }}>
                <CopyButton value={selected.url} />
                <form action={deleteMediaAction} style={{ marginLeft: 'auto' }}>
                  <input type="hidden" name="url" value={selected.url} />
                  <ConfirmSubmit
                    message="Delete this image permanently?"
                    disabled={usedIn.length > 0}
                    title={
                      usedIn.length > 0
                        ? `Still used by: ${usedIn.join(', ')}. Replace or remove it there first.`
                        : undefined
                    }
                  >
                    Delete
                  </ConfirmSubmit>
                </form>
              </div>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
