import { memo } from "react";
import { Link } from "react-router";
import { usePrefetch } from "../features/movies/tmdbApi";
import type { WatchItem } from "../features/watchlist/watchlistSlice";
import { posterSrc, posterSrcSet, rating, year } from "../lib/tmdb";
import { Film, StarFill } from "./Icons";
import { WatchlistButton } from "./WatchlistButton";

export type CardMovie = Omit<WatchItem, "addedAt">;

const SIZES = "(min-width: 1280px) 210px, (min-width: 1024px) 18vw, (min-width: 640px) 30vw, 45vw";

/**
 * A film poster card. Hovering or focusing it starts loading the film's details,
 * so the next page often opens with its data already there.
 * Memoised: grids re-render without redrawing every unchanged card.
 */
export const MovieCard = memo(function MovieCard({ movie, eager = false }: { movie: CardMovie; eager?: boolean }) {
  const prefetchMovie = usePrefetch("getMovie");
  const prefetch = () => prefetchMovie(movie.id, { ifOlderThan: 300 });

  return (
    <article className="group relative">
      <Link to={`/movie/${movie.id}`} onMouseEnter={prefetch} onFocus={prefetch} className="block rounded-xl">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-velvet-2 ring-1 ring-screen/5 transition duration-300 group-hover:ring-2 group-hover:ring-bulb/70">
          {movie.poster_path ? (
            <img
              src={posterSrc(movie.poster_path)}
              srcSet={posterSrcSet(movie.poster_path)}
              sizes={SIZES}
              alt=""
              loading={eager ? "eager" : "lazy"}
              decoding="async"
              className="size-full object-cover"
            />
          ) : (
            <div className="grid size-full place-items-center bg-gradient-to-b from-curtain/60 to-velvet-2">
              <Film className="size-10 text-projector/60" />
            </div>
          )}
        </div>
        <h3 className="mt-3 line-clamp-1 text-[15px] font-semibold leading-snug group-hover:text-bulb-soft">{movie.title}</h3>
        <p className="mt-0.5 flex items-center gap-3 text-sm text-projector">
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-bulb">
            <StarFill className="size-3.5" />
            <span className="sr-only">Rated </span>
            {rating(movie.vote_average)}
          </span>
          <span>{year(movie.release_date) || "Date to be announced"}</span>
        </p>
      </Link>
      <WatchlistButton movie={movie} variant="icon" className="absolute right-2 top-2" />
    </article>
  );
});

export function MovieCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="skeleton aspect-[2/3] rounded-xl" />
      <div className="skeleton mt-3 h-4 w-3/4 rounded" />
      <div className="skeleton mt-2 h-3 w-1/3 rounded" />
    </div>
  );
}
