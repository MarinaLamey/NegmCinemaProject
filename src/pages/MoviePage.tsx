import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  useGetCreditsQuery,
  useGetMovieQuery,
  useGetRecommendationsQuery,
  useGetVideosQuery,
} from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import {
  backdropSrc,
  backdropSrcSet,
  compactMoney,
  longDate,
  pickTrailer,
  posterSrc,
  posterSrcSet,
  profileSrc,
  rating,
  runtime,
  safeExternalUrl,
  year,
  type CrewMember,
} from "../lib/tmdb";
import { ArrowLeft, ExternalLink, Film, Person, Play, StarFill, Ticket } from "../components/Icons";
import { WatchlistButton } from "../components/WatchlistButton";
import { ErrorState } from "../components/States";
import { MovieRail, RailShell } from "../components/Rail";
import { TrailerDialog } from "../components/TrailerDialog";
import { Reviews } from "../components/Reviews";
import { NotFoundPage } from "./NotFoundPage";
import { describeApiError } from "../lib/apiError";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languageName = (code: string) => {
  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
};

/** One entry per person, in the order TMDB lists them. */
const uniqueById = (people: CrewMember[]) => people.filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i);

function PeopleLinks({ people }: { people: CrewMember[] }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={p.id}>
          {i > 0 ? (i === people.length - 1 ? " and " : ", ") : null}
          <Link to={`/person/${p.id}`} className="font-semibold text-screen underline decoration-bulb/40 underline-offset-4 hover:text-bulb">
            {p.name}
          </Link>
        </span>
      ))}
    </>
  );
}

export function MoviePage() {
  const params = useParams();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  // Four independent requests start together; RTK Query refetches them when `id` changes.
  const movie = useGetMovieQuery(id, { skip: !valid });
  const credits = useGetCreditsQuery(id, { skip: !valid });
  const videos = useGetVideosQuery(id, { skip: !valid });
  const recs = useGetRecommendationsQuery(id, { skip: !valid });
  const navigate = useNavigate();
  const [trailerOpen, setTrailerOpen] = useState(false);

  const recCards = useMemo(() => recs.data?.results.slice(0, 14).map(toWatchItem), [recs.data]);
  const crew = credits.data?.crew ?? [];
  const directors = useMemo(() => uniqueById(crew.filter((c) => c.job === "Director")), [crew]);
  const writers = useMemo(
    () => uniqueById(crew.filter((c) => c.department === "Writing")).filter((w) => !directors.some((d) => d.id === w.id)).slice(0, 3),
    [crew, directors],
  );

  if (!valid) return <NotFoundPage title="Film not found" />;
  if (movie.isError) {
    const status = movie.error && "status" in movie.error ? movie.error.status : null;
    if (status === 404) return <NotFoundPage title="Film not found" />;
    return <ErrorState onRetry={movie.refetch} message={describeApiError(movie.error)} />;
  }
  if (!movie.data || movie.isFetching) return <MovieSkeleton />;

  const m = movie.data;
  const cast = (credits.data?.cast ?? []).slice(0, 15);
  const trailer = pickTrailer(videos.data?.results);
  const homepage = safeExternalUrl(m.homepage);
  const facts = [
    { term: "Status", value: m.status },
    { term: "Original language", value: m.original_language ? languageName(m.original_language) : "" },
    { term: "Budget", value: compactMoney(m.budget) },
    { term: "Box office", value: compactMoney(m.revenue) },
  ].filter((f) => f.value);
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"));

  return (
    <article>
      <title>{`${m.title} (${year(m.release_date)}) · NegmCinema`}</title>

      <div className="relative -mt-[116px] h-[66svh] min-h-[440px] overflow-hidden md:-mt-[68px]">
        {m.backdrop_path ? (
          <img
            src={backdropSrc(m.backdrop_path)}
            srcSet={backdropSrcSet(m.backdrop_path)}
            sizes="100vw"
            alt=""
            fetchPriority="high"
            className="size-full object-cover object-top"
          />
        ) : (
          <div className="size-full bg-gradient-to-br from-curtain via-velvet-2 to-velvet" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-velvet via-velvet/55 to-velvet/25" />
        <div className="absolute inset-0 bg-gradient-to-r from-velvet/85 to-transparent" />
      </div>

      <div className="relative mx-auto -mt-72 max-w-[1400px] px-4 sm:-mt-80 sm:px-6 lg:px-10">
        <button
          type="button"
          onClick={goBack}
          className="mb-6 inline-flex items-center gap-2 rounded-full bg-velvet/60 px-4 py-2 text-sm font-medium ring-1 ring-screen/20 backdrop-blur-md transition hover:ring-bulb/60"
        >
          <ArrowLeft className="size-4" />
          Back
        </button>

        <div className="grid gap-8 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-14">
          <div className="mx-auto w-52 sm:w-64 md:w-full">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-velvet-2 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)] ring-1 ring-bulb/20">
              {m.poster_path ? (
                <img
                  src={posterSrc(m.poster_path, "w500")}
                  srcSet={posterSrcSet(m.poster_path)}
                  sizes="(min-width: 768px) 300px, 256px"
                  alt={`Poster for ${m.title}`}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center">
                  <Film className="size-12 text-projector/60" />
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <h1 className="font-marquee text-6xl font-black leading-[0.86] tracking-wide text-balance sm:text-7xl lg:text-8xl">
              {m.title}
              {m.release_date ? (
                <>
                  {" "}
                  <span className="font-bold text-screen/45">{year(m.release_date)}</span>
                </>
              ) : null}
            </h1>
            {m.tagline ? <p className="mt-4 max-w-2xl text-xl text-bulb-soft">{m.tagline}</p> : null}

            <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px]">
              <li className="inline-flex items-center gap-1.5">
                <StarFill className="size-[18px] text-bulb" />
                <span className="font-bold tabular-nums text-bulb">{rating(m.vote_average)}</span>
                <span className="text-projector">from {m.vote_count.toLocaleString()} votes</span>
              </li>
              {m.runtime ? <li className="text-screen/85">{runtime(m.runtime)}</li> : null}
              {m.release_date ? <li className="text-screen/85">Released {longDate(m.release_date)}</li> : null}
            </ul>

            {m.genres.length > 0 ? (
              <ul className="mt-5 flex flex-wrap gap-2" aria-label="Genres">
                {m.genres.map((g) => (
                  <li key={g.id}>
                    <Link
                      to={`/discover?genre=${g.id}`}
                      className="ticket inline-flex h-9 items-center bg-curtain/80 px-4 text-sm font-semibold transition hover:bg-bulb hover:text-velvet"
                    >
                      {g.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}

            <p className="mt-7 max-w-[68ch] text-[17px] leading-relaxed text-screen/90">{m.overview || "No synopsis has been written for this film yet."}</p>

            {directors.length || writers.length ? (
              <div className="mt-6 space-y-1.5 text-[15px] text-projector">
                {directors.length ? (
                  <p>
                    Directed by <PeopleLinks people={directors} />
                  </p>
                ) : null}
                {writers.length ? (
                  <p>
                    Written by <PeopleLinks people={writers} />
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-8 flex flex-wrap gap-3">
              {trailer ? (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-bulb px-7 text-[15px] font-bold text-velvet shadow-[0_0_32px_rgb(242_193_78/0.3)] transition hover:bg-bulb-soft active:scale-[0.97]"
                >
                  <Play className="size-4" />
                  Watch trailer
                </button>
              ) : null}
              <Link
                to={`/movie/${m.id}/seats`}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-screen/10 px-6 text-[15px] font-semibold ring-1 ring-screen/25 transition hover:ring-bulb/60"
              >
                <Ticket className="size-[18px]" />
                Pick your seat
              </Link>
              <WatchlistButton movie={toWatchItem(m)} />
              {homepage ? (
                <a
                  href={homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold ring-1 ring-screen/25 transition hover:ring-bulb/60"
                >
                  Official site
                  <ExternalLink className="size-4" />
                </a>
              ) : null}
            </div>

            {facts.length ? (
              <dl className="mt-10 grid max-w-2xl grid-cols-2 gap-x-8 gap-y-5 border-t border-screen/10 pt-6 sm:grid-cols-4">
                {facts.map((f) => (
                  <div key={f.term}>
                    <dt className="text-sm text-projector">{f.term}</dt>
                    <dd className="mt-1 font-semibold">{f.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-20">
        {cast.length ? (
          <RailShell id="cast" title="Cast">
            {cast.map((c) => (
              <li key={c.id} className="w-32 shrink-0 snap-start sm:w-36">
                <Link to={`/person/${c.id}`} className="group block rounded-xl">
                  <div className="aspect-[3/4] overflow-hidden rounded-xl bg-velvet-2 ring-1 ring-screen/5 transition group-hover:ring-2 group-hover:ring-bulb/70">
                    {c.profile_path ? (
                      <img src={profileSrc(c.profile_path)} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <div className="grid size-full place-items-center">
                        <Person className="size-8 text-projector/60" />
                      </div>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-1 text-[15px] font-semibold group-hover:text-bulb-soft">{c.name}</p>
                  <p className="line-clamp-1 text-sm text-projector">{c.character || "Role not listed"}</p>
                </Link>
              </li>
            ))}
          </RailShell>
        ) : null}

        <Reviews movieId={m.id} title={m.title} />

        <MovieRail id="more-like-this" title="If you liked this" movies={recCards} loading={recs.isFetching && !recs.data} />
      </div>

      {trailer ? <TrailerDialog videoKey={trailer.key} title={m.title} open={trailerOpen} onClose={() => setTrailerOpen(false)} /> : null}
    </article>
  );
}

function MovieSkeleton() {
  return (
    <div role="status" aria-label="Loading film">
      <div className="skeleton -mt-[116px] h-[66svh] min-h-[440px] md:-mt-[68px]" />
      <div className="relative mx-auto -mt-72 grid max-w-[1400px] gap-8 px-4 sm:-mt-80 sm:px-6 md:grid-cols-[300px_1fr] lg:px-10">
        <div className="skeleton mx-auto aspect-[2/3] w-52 rounded-2xl sm:w-64 md:w-full" />
        <div className="space-y-4 pt-16">
          <div className="skeleton h-16 w-2/3 rounded-xl" />
          <div className="skeleton h-5 w-1/3 rounded" />
          <div className="skeleton h-28 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
