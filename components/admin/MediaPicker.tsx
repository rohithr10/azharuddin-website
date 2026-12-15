'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ImageCropper from './ImageCropper';
import {
  ACCEPTED_EXTENSIONS,
  IMAGE_SPECS,
  type ImagePurpose,
} from '@/lib/image-specs';
import { prepareImageForUpload, validateImageFile } from '@/lib/client-image';
import type { MediaView } from '@/lib/types';

type Props = {
  /** What the chosen image is for. New uploads are cropped to its shape. */
  purpose: ImagePurpose;
  /** Allow choosing several at once — used when filling the gallery. */
  multiple?: boolean;
  onClose: () => void;
  onSelect: (items: MediaView[]) => void;
};

const PURPOSES: { value: string; label: string }[] = [
  { value: '', label: 'All images' },
  ...Object.entries(IMAGE_SPECS).map(([value, spec]) => ({ value, label: spec.label })),
];

/**
 * Browse everything already uploaded and reuse it anywhere in the CMS.
 *
 * Before this existed, each image field could only upload a new file, which is
 * why the library behaved like a write-only bucket: assets went in and could
 * never be picked again.
 */
export default function MediaPicker({ purpose, multiple = false, onClose, onSelect }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<MediaView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<MediaView[]>([]);
  const [pending, setPending] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams({ page: String(page), limit: '24' });
        if (search.trim()) query.set('q', search.trim());
        if (filter) query.set('purpose', filter);

        const response = await fetch(`/api/admin/media?${query}`, { signal });
        if (!response.ok) throw new Error('The media library could not be loaded.');

        const data = await response.json();
        setItems(data.items ?? []);
        setPages(data.pages ?? 1);
        setTotal(data.total ?? 0);
      } catch (caught) {
        if ((caught as Error)?.name === 'AbortError') return;
        setError(caught instanceof Error ? caught.message : 'The media library could not be loaded.');
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [page, search, filter]
  );

  // Typing filters the list, so the request is debounced and the previous one
  // cancelled rather than racing it.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load]);

  // Modal behaviour: lock page scroll, focus the dialog, trap Tab, Escape closes.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.body.classList.add('no-scroll');
    dialogRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, select, [href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable || focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('no-scroll');
      previous?.focus();
    };
  }, [onClose, pending]);

  function toggle(item: MediaView) {
    setSelected((current) => {
      const exists = current.some((entry) => entry.id === item.id);
      if (exists) return current.filter((entry) => entry.id !== item.id);
      return multiple ? [...current, item] : [item];
    });
  }

  function confirm() {
    if (selected.length === 0) return;
    onSelect(selected);
  }

  function choose(file: File) {
    const problem = validateImageFile(file);
    if (problem) {
      setError(problem);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setError('');
    setPending(file);
  }

  async function upload(file: File, alreadyPrepared: boolean) {
    setPending(null);
    setUploading(true);
    setError('');

    try {
      const prepared = alreadyPrepared ? file : (await prepareImageForUpload(file, purpose)).file;
      const body = new FormData();
      body.append('file', prepared);
      body.append('purpose', purpose);

      const response = await fetch('/api/admin/upload', { method: 'POST', body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The upload failed.');

      // Show it immediately and pre-select it, so uploading from the picker
      // behaves like choosing an image that was already there.
      await load();
      setSelected((current) => {
        const fresh: MediaView = {
          id: result.id,
          url: result.url,
          thumbnailUrl: result.thumbnailUrl ?? `${result.url}?size=thumb`,
          filename: '',
          originalName: prepared.name,
          title: '',
          alt: '',
          purpose,
          width: result.width,
          height: result.height,
          size: result.size,
          storage: 'db',
          status: 'active',
          createdAt: new Date().toISOString(),
        };
        return multiple ? [...current, fresh] : [fresh];
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const preview = selected[selected.length - 1];

  const dialog = (
    <div className="a-picker-backdrop" role="presentation">
      <div
        className="a-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={dialogRef}
      >
        <header className="a-picker-head">
          <div>
            <h2 id={titleId}>Media library</h2>
            <p>
              {multiple
                ? 'Choose any images already uploaded, or add new ones.'
                : 'Reuse an image already uploaded, or add a new one.'}
            </p>
          </div>
          <button type="button" className="a-icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="a-picker-toolbar">
          <input
            type="search"
            className="a-input"
            placeholder="Search by file name or description…"
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            aria-label="Search the media library"
          />
          <select
            className="a-input"
            value={filter}
            onChange={(event) => {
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

          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) choose(file);
            }}
          />
          <button
            type="button"
            className="a-btn a-btn--secondary"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? 'Uploading…' : 'Upload new'}
          </button>
        </div>

        <div className="a-picker-body">
          {error && <p className="a-notice a-notice--error">{error}</p>}

          {loading ? (
            <div className="a-picker-grid" aria-busy="true">
              {Array.from({ length: 8 }).map((_, index) => (
                <div className="a-picker-skeleton" key={index} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="a-empty">
              {search || filter
                ? 'No images match that search.'
                : 'Nothing in the library yet. Use “Upload new” to add the first image.'}
            </p>
          ) : (
            <div className="a-picker-grid">
              {items.map((item) => {
                const isSelected = selected.some((entry) => entry.id === item.id);
                return (
                  <button
                    type="button"
                    key={item.id}
                    className="a-picker-card"
                    data-selected={isSelected ? 'true' : 'false'}
                    aria-pressed={isSelected}
                    onClick={() => toggle(item)}
                    onDoubleClick={() => {
                      if (!multiple) onSelect([item]);
                    }}
                    title={item.originalName || item.filename}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.thumbnailUrl} alt="" loading="lazy" />
                    <span className="a-picker-name">{item.originalName || item.filename}</span>
                    <span className="a-picker-dims">
                      {item.width} × {item.height}
                    </span>
                    {isSelected && <span className="a-picker-tick" aria-hidden>✓</span>}
                  </button>
                );
              })}
            </div>
          )}

          {pages > 1 && (
            <div className="a-picker-pager">
              <button
                type="button"
                className="a-btn a-btn--ghost"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page >= pages || loading}
              >
                Next
              </button>
            </div>
          )}
        </div>

        <footer className="a-picker-foot">
          {preview ? (
            <div className="a-picker-selected">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.thumbnailUrl} alt="" />
              <span>
                {selected.length === 1
                  ? preview.originalName || preview.filename
                  : `${selected.length} images selected`}
              </span>
            </div>
          ) : (
            <span className="a-picker-hint">Nothing selected yet.</span>
          )}

          <div className="a-picker-foot-actions">
            <button type="button" className="a-btn a-btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="a-btn a-btn--primary"
              onClick={confirm}
              disabled={selected.length === 0}
            >
              {multiple && selected.length > 1 ? `Use ${selected.length} images` : 'Use this image'}
            </button>
          </div>
        </footer>
      </div>

      {pending && (
        <ImageCropper
          file={pending}
          purpose={purpose}
          onCancel={() => {
            setPending(null);
            if (fileRef.current) fileRef.current.value = '';
          }}
          onSkip={() => upload(pending, false)}
          onCropped={(cropped) => upload(cropped, true)}
        />
      )}
    </div>
  );

  const host = document.querySelector('.a-body') ?? document.body;
  return createPortal(dialog, host);
}
