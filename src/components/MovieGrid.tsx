import { MovieCard, MovieCardSkeleton, type CardMovie } from "./MovieCard";

const GRID = "grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6";

export function MovieGrid({ movies, label }: { movies: CardMovie[]; label: string }) {
  return (
    <ul className={GRID} aria-label={label}>
      {movies.map((m, i) => (
        <li key={m.id}>
          <MovieCard movie={m} eager={i < 6} />
        </li>
      ))}
    </ul>
  );
}

export function MovieGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className={GRID} role="status" aria-label="Loading films">
      {Array.from({ length: count }, (_, i) => (
        <MovieCardSkeleton key={i} />
      ))}
    </div>
  );
}
