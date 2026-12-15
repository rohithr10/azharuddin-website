'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './GalleryGrid.module.css';
import { ArrowLeft, ArrowRight, CloseIcon } from '@/components/ui/icons';
import type { GalleryItemView } from '@/lib/types';

/**
 * A justified-masonry gallery: photographs keep their own proportions and flow
 * into columns, and clicking one opens it full screen.
 */
export default function GalleryGrid({ items }: { items: GalleryItemView[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => setOpenIndex(null), []);
  const step = useCallback(
    (direction: 1 | -1) => {
      setOpenIndex((current) => {
        if (current === null) return current;
        return (current + direction + items.length) % items.length;
      });
    },
    [items.length]
  );

  // Full-screen behaviour: lock the page, trap focus, and support the
  // keyboard — Escape closes, the arrows move between photographs.
  useEffect(() => {
    if (openIndex === null) return;

    document.body.classList.add('no-scroll');
    dialogRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button');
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
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('no-scroll');
      triggerRef.current?.focus();
    };
  }, [openIndex, close, step]);

  const open = openIndex === null ? null : items[openIndex];

  return (
    <>
      <ul className={styles.grid}>
        {items.map((item, index) => (
          <li key={item.id} className={styles.cell}>
            <button
              type="button"
              className={styles.card}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setOpenIndex(index);
              }}
              aria-label={`View ${item.title || 'photograph'} full screen`}
            >
              <Image
                src={item.thumbnailUrl}
                alt={item.alt}
                width={item.width || 1200}
                height={item.height || 900}
                sizes="(max-width: 640px) 92vw, (max-width: 1024px) 45vw, 30vw"
                className={styles.image}
                loading="lazy"
              />
              {(item.title || item.category) && (
                <span className={styles.caption}>
                  {item.category && <span className={styles.tag}>{item.category.name}</span>}
                  {item.title && <span className={styles.title}>{item.title}</span>}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <div className={styles.lightbox} role="presentation" onClick={close}>
          <div
            className={styles.lightboxInner}
            role="dialog"
            aria-modal="true"
            aria-label={open.title || 'Photograph'}
            tabIndex={-1}
            ref={dialogRef}
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className={styles.close} onClick={close} aria-label="Close">
              <CloseIcon size={22} />
            </button>

            {items.length > 1 && (
              <button
                type="button"
                className={`${styles.nav} ${styles.navPrev}`}
                onClick={() => step(-1)}
                aria-label="Previous photograph"
              >
                <ArrowLeft size={20} />
              </button>
            )}

            <figure className={styles.figure}>
              <Image
                src={open.image}
                alt={open.alt}
                width={open.width || 1600}
                height={open.height || 1200}
                sizes="92vw"
                className={styles.full}
                priority
              />
              {(open.title || open.description) && (
                <figcaption className={styles.figcaption}>
                  {open.title && <strong>{open.title}</strong>}
                  {open.description && <span>{open.description}</span>}
                </figcaption>
              )}
            </figure>

            {items.length > 1 && (
              <button
                type="button"
                className={`${styles.nav} ${styles.navNext}`}
                onClick={() => step(1)}
                aria-label="Next photograph"
              >
                <ArrowRight size={20} />
              </button>
            )}

            <p className={styles.counter}>
              {(openIndex ?? 0) + 1} of {items.length}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
