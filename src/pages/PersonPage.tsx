import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useGetPersonCreditsQuery, useGetPersonQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import { longDate, profileSrc, year, type PersonCredit } from "../lib/tmdb";
import { Person } from "../components/Icons";
import { MovieRail } from "../components/Rail";
import { ErrorState, pageShell } from "../components/States";
import { NotFoundPage } from "./NotFoundPage";

type Entry = { movie: PersonCredit; roles: string[] };

/** Merges acting and crew credits into one entry per film, newest first, grouped by year. */
function buildFilmography(cast: PersonCredit[], crew: PersonCredit[]) {
  const byId = new Map<number, Entry>();
  for (const c of [...cast, ...crew]) {
    const role = c.character ? `as ${c.character}` : c.job ?? "";
    const entry = byId.get(c.id);
    if (entry) {
      if (role && !entry.roles.includes(role)) entry.roles.push(role);
    } else {
      byId.set(c.id, { movie: c, roles: role ? [role] : [] });
    }
  }
  const entries = [...byId.values()].toSorted((a, b) => (b.movie.release_date || "9999").localeCompare(a.movie.release_date || "9999"));
  const years = new Map<string, Entry[]>();
  for (const e of entries) {
    const y = year(e.movie.release_date) || "Upcoming";
    years.set(y, [...(years.get(y) ?? []), e]);
  }
  return { entries, years: [...years.entries()] };
}

export function PersonPage() {
  const params = useParams();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const person = useGetPersonQuery(id, { skip: !valid });
  const credits = useGetPersonCreditsQuery(id, { skip: !valid });
  const [bioOpen, setBioOpen] = useState(false);

  const film = useMemo(() => (credits.data ? buildFilmography(credits.data.cast, credits.data.crew) : null), [credits.data]);
  const knownFor = useMemo(
    () =>
      film?.entries
        .filter((e) => e.movie.poster_path)
        .toSorted((a, b) => b.movie.vote_count - a.movie.vote_count)
        .slice(0, 12)
        .map((e) => toWatchItem(e.movie)),
    [film],
  );

  if (!valid) return <NotFoundPage title="Person not found" />;
  if (person.isError) {
    const status = person.error && "status" in person.error ? person.error.status : null;
    return status === 404 ? <NotFoundPage title="Person not found" /> : <ErrorState onRetry={person.refetch} />;
  }
  if (!person.data || person.isFetching) {
    return (
      <div className={pageShell} role="status" aria-label="Loading">
        <div className="grid gap-10 md:grid-cols-[280px_1fr]">
          <div className="skeleton aspect-[2/3] w-56 rounded-2xl md:w-full" />
          <div className="space-y-4">
            <div className="skeleton h-20 w-2/3 rounded-xl" />
            <div className="skeleton h-40 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  const p = person.data;
  const bio = p.biography.trim();
  const longBio = bio.length > 700;

  return (
    <div>
      <title>{`${p.name} · NegmCinema`}</title>
      <div className={pageShell}>
        <div className="grid gap-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-14">
          <div className="w-56 md:w-full">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-velvet-2 ring-1 ring-bulb/20">
              {p.profile_path ? (
                <img src={profileSrc(p.profile_path, "h632")} alt={`Portrait of ${p.name}`} className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center">
                  <Person className="size-14 text-projector/60" />
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <h1 className="font-marquee text-6xl font-black leading-[0.86] tracking-wide text-balance sm:text-8xl">{p.name}</h1>
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-[15px]">
              {p.known_for_department ? (
                <div>
                  <dt className="text-sm text-projector">Known for</dt>
                  <dd className="mt-0.5 font-semibold">{p.known_for_department}</dd>
                </div>
              ) : null}
              {p.birthday ? (
                <div>
                  <dt className="text-sm text-projector">Born</dt>
                  <dd className="mt-0.5 font-semibold">
                    {longDate(p.birthday)}
                    {p.place_of_birth ? <span className="font-normal text-screen/80">, {p.place_of_birth}</span> : null}
                  </dd>
                </div>
              ) : null}
              {p.deathday ? (
                <div>
                  <dt className="text-sm text-projector">Died</dt>
                  <dd className="mt-0.5 font-semibold">{longDate(p.deathday)}</dd>
                </div>
              ) : null}
              {film ? (
                <div>
                  <dt className="text-sm text-projector">Films</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{film.entries.length}</dd>
                </div>
              ) : null}
            </dl>

            <h2 className="sr-only">Biography</h2>
            {bio ? (
              <div className="mt-8 max-w-[68ch]">
                <p id="bio" className={`whitespace-pre-line text-[17px] leading-relaxed text-screen/90 ${longBio && !bioOpen ? "line-clamp-6" : ""}`}>
                  {bio}
                </p>
                {longBio ? (
                  <button
                    type="button"
                    onClick={() => setBioOpen((o) => !o)}
                    aria-expanded={bioOpen}
                    aria-controls="bio"
                    className="mt-3 text-[15px] font-semibold text-bulb hover:underline"
                  >
                    {bioOpen ? "Show less" : "Read the full biography"}
                  </button>
                ) : null}
              </div>
            ) : (
              <p className="mt-8 text-projector">No biography has been written for {p.name} yet.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-20">
        <MovieRail id="known-for" title="Best known for" movies={knownFor} loading={credits.isFetching && !credits.data} />
      </div>

      {film && film.years.length ? (
        <section aria-labelledby="filmography" className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <h2 id="filmography" className="font-marquee text-4xl font-extrabold tracking-wide">
            Filmography
          </h2>
          <ol className="mt-8 border-l border-bulb/25">
            {film.years.map(([y, entries]) => (
              <li key={y} className="defer-render relative pb-8 pl-8 [contain-intrinsic-size:auto_120px]">
                <span aria-hidden="true" className="absolute -left-[5px] top-3 size-2.5 rounded-full bg-bulb shadow-[0_0_10px_var(--color-bulb)]" />
                <h3 className="font-marquee text-3xl font-bold text-bulb">{y}</h3>
                <ul className="mt-2 space-y-1.5">
                  {entries.map((e) => (
                    <li key={e.movie.id} className="text-[15px]">
                      <Link to={`/movie/${e.movie.id}`} className="font-semibold hover:text-bulb">
                        {e.movie.title}
                      </Link>
                      {e.roles.length ? <span className="text-projector"> {e.roles.join(", ")}</span> : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
