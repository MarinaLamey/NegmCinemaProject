import { Link } from "react-router";
import { useGetGenresQuery } from "../features/movies/tmdbApi";
import { NegmStar } from "./Icons";

/** Genres as cinema ticket stubs. Each one opens Discover filtered to that genre. */
export function GenreTickets() {
  const { data } = useGetGenresQuery();
  if (!data) return null;

  return (
    <section aria-labelledby="genres" className="defer-render mx-auto mt-16 max-w-[1400px] px-4 sm:mt-20 sm:px-6 lg:px-10">
      <h2 id="genres" className="font-marquee text-3xl font-extrabold leading-none tracking-wide sm:text-4xl">
        Pick a genre
      </h2>
      <ul className="mt-6 flex flex-wrap gap-3">
        {data.genres.map((g) => (
          <li key={g.id}>
            <Link
              to={`/discover?genre=${g.id}`}
              className="ticket group relative flex h-12 items-center gap-3 bg-gradient-to-r from-curtain to-curtain/70 pl-5 pr-6 text-[15px] font-semibold transition hover:from-bulb hover:to-bulb-soft hover:text-velvet"
            >
              {g.name}
              <span aria-hidden="true" className="h-6 border-l border-dashed border-screen/35 group-hover:border-velvet/40" />
              <NegmStar className="size-3.5 text-bulb group-hover:text-velvet" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
