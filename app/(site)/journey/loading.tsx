import styles from './loading.module.css';

/** Placeholder tiles while the gallery is fetched. */
export default function Loading() {
  return (
    <section className="section">
      <div className="container">
        <div className={styles.grid} aria-hidden>
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className={styles.tile} data-tall={index % 3 === 1 ? 'true' : 'false'} />
          ))}
        </div>
        <p className="visually-hidden" role="status">
          Loading photographs…
        </p>
      </div>
    </section>
  );
}
