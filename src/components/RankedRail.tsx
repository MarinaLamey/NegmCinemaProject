import { Link } from "react-router";
import type { Movie } from "../lib/tmdb";
import { posterSrc, rating } from "../lib/tmdb";
import { usePrefetch } from "../features/movies/tmdbApi";
import { RailShell } from "./Rail";

/**
 * The ten highest-rated films as a ranking: the number is real information here,
 * set large in outline like the numerals on a marquee board.
 */
export function RankedRail({ movies }: { movies: Movie[] | undefined }) {
  const prefetchMovie = usePrefetch("getMovie");
  if (!movies) return null;
  const top = movies.slice(0, 10);

  return (
    <RailShell id="ranked" title="The all-time top ten" seeAll={{ to: "/movies/top_rated", label: "See all top rated films" }}>
      {top.map((m, i) => (
        <li key={m.id} className="flex shrink-0 snap-start items-end">
          <span
            aria-hidden="true"
            className="-mr-3 font-marquee text-[8.5rem] font-black leading-[0.78] text-transparent [-webkit-text-stroke:2px_var(--color-bulb)] sm:text-[10rem]"
          >
            {i + 1}
          </span>
          <Link
            to={`/movie/${m.id}`}
            onMouseEnter={() => prefetchMovie(m.id, { ifOlderThan: 300 })}
            onFocus={() => prefetchMovie(m.id, { ifOlderThan: 300 })}
            className="group relative block w-32 rounded-xl sm:w-36"
          >
            <span className="sr-only">
              Number {i + 1}: {m.title}, rated {rating(m.vote_average)}
            </span>
            <div className="aspect-[2/3] overflow-hidden rounded-xl bg-velvet-2 shadow-[-12px_0_24px_rgb(23_12_18/0.9)] ring-1 ring-screen/5 transition group-hover:ring-2 group-hover:ring-bulb/70">
              {m.poster_path ? <img src={posterSrc(m.poster_path, "w185")} alt="" loading="lazy" className="size-full object-cover" /> : null}
            </div>
          </Link>
        </li>
      ))}
    </RailShell>
  );
}
