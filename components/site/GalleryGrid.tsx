'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './GalleryGrid.module.css';
import { ArrowLeft, ArrowRight, CloseIcon } from '@/components/ui/icons';
import type { JourneyPhoto } from '@/lib/types';

/**
 * A justified-masonry gallery of everything in the media library: photographs
 * keep their own proportions and flow into columns, and clicking one opens it
 * full screen over a frosted view of the page.
 */
export default function GalleryGrid({ photos }: { photos: JourneyPhoto[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // An image whose file can no longer be fetched would otherwise leave a
  // broken frame in the grid, so it is dropped once the browser says so.
  const [broken, setBroken] = useState<string[]>([]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const items = useMemo(
    () => photos.filter((photo) => !broken.includes(photo.id)),
    [photos, broken]
  );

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

  // Removing a photograph must not leave the full-screen view past the end.
  useEffect(() => {
    if (openIndex !== null && openIndex >= items.length) {
      setOpenIndex(items.length > 0 ? items.length - 1 : null);
    }
  }, [items.length, openIndex]);

  const open = openIndex === null ? null : items[openIndex];

  return (
    <>
      <ul className={styles.grid}>
        {items.map((photo, index) => (
          <li key={photo.id} className={styles.cell}>
            <button
              type="button"
              className={styles.card}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setOpenIndex(index);
              }}
              aria-label={`View ${photo.title || photo.alt || 'photograph'} full screen`}
            >
              <Image
                src={photo.thumbnailUrl}
                alt={photo.alt}
                width={photo.width || 1200}
                height={photo.height || 900}
                sizes="(max-width: 640px) 92vw, (max-width: 1024px) 45vw, 30vw"
                className={styles.image}
                loading="lazy"
                onError={() => setBroken((current) => [...current, photo.id])}
              />
              {photo.title && (
                <span className={styles.caption}>
                  <span className={styles.title}>{photo.title}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={open.title || 'Photograph'}
          tabIndex={-1}
          ref={dialogRef}
          onClick={close}
        >
          <button type="button" className={styles.close} onClick={close} aria-label="Close">
            <CloseIcon size={22} />
          </button>

          {items.length > 1 && (
            <button
              type="button"
              className={`${styles.nav} ${styles.navPrev}`}
              onClick={(event) => {
                event.stopPropagation();
                step(-1);
              }}
              aria-label="Previous photograph"
            >
              <ArrowLeft size={20} />
            </button>
          )}

          <figure className={styles.figure} onClick={(event) => event.stopPropagation()}>
            <Image
              src={open.image}
              alt={open.alt}
              width={open.width || 1600}
              height={open.height || 1200}
              sizes="92vw"
              className={styles.full}
              priority
            />
            {open.title && (
              <figcaption className={styles.figcaption}>
                <strong>{open.title}</strong>
              </figcaption>
            )}
            {items.length > 1 && (
              <p className={styles.counter}>
                {(openIndex ?? 0) + 1} of {items.length}
              </p>
            )}
          </figure>

          {items.length > 1 && (
            <button
              type="button"
              className={`${styles.nav} ${styles.navNext}`}
              onClick={(event) => {
                event.stopPropagation();
                step(1);
              }}
              aria-label="Next photograph"
            >
              <ArrowRight size={20} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
