'use client';

import { useActionState, useRef, useState } from 'react';
import ConfirmSubmit from './ConfirmSubmit';
import MediaPicker from './MediaPicker';
import SubmitButton from './SubmitButton';
import {
  addGalleryItemsAction,
  deleteGalleryItemAction,
  moveGalleryItemAction,
  saveGalleryItemAction,
  toggleGalleryStatusAction,
} from '@/app/admin/actions';
import { toDateInputValue } from '@/lib/utils';
import type { ActionState, CategoryView, GalleryItemView } from '@/lib/types';

type Props = {
  items: GalleryItemView[];
  categories: CategoryView[];
};

/**
 * The Gallery, built from assets that already live in the media
 * library. Adding a photograph here points at the asset; it never copies it,
 * so the same picture can also be an article image or a page banner.
 */
export default function GalleryManager({ items, categories }: Props) {
  const [picking, setPicking] = useState(false);
  const [addState, addAction] = useActionState<ActionState | undefined, FormData>(
    addGalleryItemsAction,
    undefined
  );
  const addFormRef = useRef<HTMLFormElement>(null);
  const idsRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="a-panel">
        <h2 className="a-panel-title">Add photographs</h2>
        <p className="a-panel-note">
          Anything uploaded to the Media Library as a <strong>Gallery photograph</strong> appears
          here on its own. Use this button to add a picture that was uploaded for something else,
          or to upload new ones — you can pick several at once.
        </p>

        {addState?.error && (
          <p className="a-notice a-notice--error" role="alert">
            {addState.error}
          </p>
        )}
        {addState?.ok && addState.message && (
          <p className="a-notice a-notice--success" role="status">
            {addState.message}
          </p>
        )}

        <form action={addAction} ref={addFormRef}>
          <input type="hidden" name="mediaIds" ref={idsRef} />
          <button type="button" className="a-btn a-btn--primary" onClick={() => setPicking(true)}>
            Choose from Media Library
          </button>
        </form>
      </div>

      <div className="a-panel" style={{ marginTop: '1.25rem' }}>
        <h2 className="a-panel-title">Gallery order</h2>
        <p className="a-panel-note">
          Photographs appear on the Gallery page in this order. Hidden ones stay out of sight
          from visitors but remain here.
        </p>

        {items.length === 0 ? (
          <p className="a-empty">No photographs in the gallery yet.</p>
        ) : (
          <div className="a-gallery-rows">
            {items.map((item, index) => (
              <GalleryRow
                /* The fields are uncontrolled, so the key carries the saved
                   values: the row remounts with fresh defaults once a save
                   changes them, and keeps unsaved edits otherwise. */
                key={`${item.id}:${item.title}:${item.category?.id ?? ''}:${item.takenAt ?? ''}:${item.status}`}
                item={item}
                categories={categories}
                isFirst={index === 0}
                isLast={index === items.length - 1}
              />
            ))}
          </div>
        )}
      </div>

      {picking && (
        <MediaPicker
          purpose="gallery"
          multiple
          onClose={() => setPicking(false)}
          onSelect={(chosen) => {
            setPicking(false);
            if (idsRef.current) idsRef.current.value = chosen.map((item) => item.id).join(',');
            addFormRef.current?.requestSubmit();
          }}
        />
      )}
    </>
  );
}

function GalleryRow({
  item,
  categories,
  isFirst,
  isLast,
}: {
  item: GalleryItemView;
  categories: CategoryView[];
  isFirst: boolean;
  isLast: boolean;
}) {
  const [state, formAction] = useActionState<ActionState | undefined, FormData>(
    saveGalleryItemAction,
    undefined
  );

  return (
    <div className="a-gallery-row">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.thumbnailUrl} alt={item.alt} loading="lazy" />

      <form action={formAction} className="a-gallery-fields">
        <input type="hidden" name="id" value={item.id} />

        <div className="a-field">
          <label className="a-label" htmlFor={`title-${item.id}`}>
            Title
          </label>
          <input
            id={`title-${item.id}`}
            name="title"
            className="a-input"
            defaultValue={item.title}
            maxLength={160}
            placeholder="e.g. Sunrise over the valley"
          />
        </div>

        <div className="a-field">
          <label className="a-label" htmlFor={`description-${item.id}`}>
            Description
          </label>
          <textarea
            id={`description-${item.id}`}
            name="description"
            className="a-textarea"
            defaultValue={item.description}
            maxLength={600}
            rows={2}
            placeholder="Optional — shown under the title in the large view."
          />
        </div>

        <div className="a-row">
          <div className="a-field">
            <label className="a-label" htmlFor={`category-${item.id}`}>
              Collection
            </label>
            <select
              id={`category-${item.id}`}
              name="category"
              className="a-input"
              defaultValue={item.category?.id ?? ''}
            >
              <option value="">No collection</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="a-field">
            <label className="a-label" htmlFor={`takenAt-${item.id}`}>
              Date taken
            </label>
            <input
              id={`takenAt-${item.id}`}
              name="takenAt"
              type="date"
              className="a-input"
              defaultValue={toDateInputValue(item.takenAt)}
            />
          </div>
        </div>

        <div className="a-actions">
          <SubmitButton className="a-btn a-btn--secondary" pendingLabel="Saving…">
            Save
          </SubmitButton>
          {state?.ok && <span className="a-hint">Saved.</span>}
          {state?.error && <span className="a-hint">{state.error}</span>}
        </div>
      </form>

      <div className="a-gallery-side">
        <span
          className={`a-badge ${item.status === 'published' ? 'a-badge--published' : 'a-badge--draft'}`}
        >
          {item.status === 'published' ? 'shown' : 'hidden'}
        </span>

        <form action={toggleGalleryStatusAction}>
          <input type="hidden" name="id" value={item.id} />
          <button type="submit" className="a-btn a-btn--ghost">
            {item.status === 'published' ? 'Hide' : 'Show'}
          </button>
        </form>

        <div className="a-gallery-move">
          <form action={moveGalleryItemAction}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="direction" value="up" />
            <button type="submit" className="a-btn a-btn--ghost" disabled={isFirst} aria-label="Move up">
              ↑
            </button>
          </form>
          <form action={moveGalleryItemAction}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="direction" value="down" />
            <button type="submit" className="a-btn a-btn--ghost" disabled={isLast} aria-label="Move down">
              ↓
            </button>
          </form>
        </div>

        <form action={deleteGalleryItemAction}>
          <input type="hidden" name="id" value={item.id} />
          <ConfirmSubmit message="Remove this photograph from the gallery? It stays in the Media Library, filed as a general image, and can be added back at any time.">
            Remove
          </ConfirmSubmit>
        </form>
      </div>
    </div>
  );
}
