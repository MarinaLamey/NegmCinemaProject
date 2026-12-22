import { useCallback, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useGetImagesQuery, useGetMovieQuery } from "../features/movies/tmdbApi";
import { CinemaScene, type ViewMode } from "../features/seats/CinemaScene";
import { SeatMap } from "../features/seats/SeatMap";
import { DEFAULT_SEAT_ID, SEAT_BY_ID, viewingFrom } from "../features/seats/auditorium";
import { backdropSrc, year } from "../lib/tmdb";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";
import { ArrowLeft, Ticket } from "../components/Icons";
import { ErrorState, pageShell } from "../components/States";
import { NotFoundPage } from "./NotFoundPage";

/**
 * Preview the view from any seat. Pick one in the 3D cinema or on the seat map and the
 * camera walks you to it, so you see the screen from there. The seat is kept in the URL
 * (?seat=F8), so a view can be shared.
 */
export function SeatPage() {
  const params = useParams();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const movie = useGetMovieQuery(id, { skip: !valid });
  const images = useGetImagesQuery(id, { skip: !valid });
  const [search, setSearch] = useSearchParams();
  const reducedMotion = usePrefersReducedMotion();

  // Colour scheme being compared: ?look=red | blue | black (temporary, while one is chosen).
  const lookParam = search.get("look");
  const look = lookParam === "blue" || lookParam === "black" ? lookParam : "red";
  const seatParam = search.get("seat");
  const selectedId = seatParam && SEAT_BY_ID.has(seatParam) ? seatParam : null;
  const [mode, setMode] = useState<ViewMode>(selectedId ? "seat" : "overview");
  const [webgl, setWebgl] = useState<boolean | null>(null);

  const pick = useCallback(
    (seatId: string) => {
      const next = new URLSearchParams(search);
      next.set("seat", seatId);
      setSearch(next, { replace: true, preventScrollReset: true });
      setMode("seat");
    },
    [search, setSearch],
  );

  // What plays on the screen: the film's main image first, then its best-rated stills
  // without text on them. The main image alone is enough to start; more join when they arrive.
  const mainBackdrop = movie.data?.backdrop_path ?? null;
  const stillPaths = images.data?.backdrops;
  const stills = useMemo(() => {
    const paths = [mainBackdrop, ...(stillPaths ?? []).filter((b) => b.width >= 1280).sort((a, b) => b.vote_average - a.vote_average).map((b) => b.file_path)];
    return [...new Set(paths.filter((x): x is string => Boolean(x)))].slice(0, 7).map((x) => backdropSrc(x));
  }, [mainBackdrop, stillPaths]);

  const seat = selectedId ? SEAT_BY_ID.get(selectedId)! : null;
  const view = useMemo(() => (seat ? viewingFrom(seat) : null), [seat]);

  if (!valid) return <NotFoundPage title="Film not found" />;
  if (movie.isError) return <ErrorState onRetry={movie.refetch} />;

  const m = movie.data;

  return (
    <>
      <div className={pageShell}>
      <title>{m ? `Pick a seat for ${m.title} · NegmCinema` : "Pick a seat · NegmCinema"}</title>

      <Link
        to={`/movie/${id}`}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-screen/20 transition hover:ring-bulb/60"
      >
        <ArrowLeft className="size-4" />
        {m ? m.title : "Back to the film"}
      </Link>

      <header className="mb-8 mt-6">
        <h1 className="font-marquee text-5xl font-black leading-[0.9] tracking-wide sm:text-7xl">Pick your seat</h1>
        <p className="mt-3 max-w-2xl text-projector">
          {m ? `See ${m.title}${m.release_date ? ` (${year(m.release_date)})` : ""} from any seat in the house. ` : ""}
          This is a model cinema for previewing the view; NegmCinema doesn't sell tickets.
        </p>
      </header>
      </div>

      {/* The cinema fills the whole width of the page, nearly a screen tall, as if you were sitting in it */}
      <section aria-label="The cinema" className="relative">
        <div>
          <div className="relative h-[min(86svh,64vw)] min-h-[460px] w-full overflow-hidden border-y border-bulb/15 bg-velvet-2 sm:min-h-[540px]">
            {webgl === false ? (
              <div className="grid size-full place-items-center p-6 text-center text-projector">
                <p>This browser can't draw the 3D cinema. Use the seat map to see how each seat compares.</p>
              </div>
            ) : (
              <div role="img" aria-label={seat ? `3D view of the screen from row ${seat.row}, seat ${seat.number}` : "3D view of the whole cinema"} className="size-full">
                <CinemaScene
                  stills={stills}
                  theme={look}
                  selectedId={selectedId}
                  mode={mode}
                  reducedMotion={reducedMotion}
                  onPick={pick}
                  onReady={setWebgl}
                />
              </div>
            )}
            {webgl === null ? <div className="skeleton absolute inset-0" aria-hidden="true" /> : null}
            {/* Soft edges, so the room melts into the page */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-velvet/70 to-transparent" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-velvet/80 to-transparent" />
            {webgl ? (
              <p className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-velvet/70 px-3 py-1.5 text-[13px] text-screen/85 backdrop-blur sm:bottom-6 sm:left-6 lg:left-10">
                {mode === "seat" ? "Drag to look around" : "Tap a seat to sit there"}
              </p>
            ) : null}
          </div>
        </div>

        {/* What you'd see: below the cinema on phones, floating over its corner on wide screens (1280px+) */}
        <aside
          aria-live="polite"
          className="mx-4 mt-6 rounded-2xl bg-velvet-2 p-6 ring-1 ring-screen/10 sm:mx-6 lg:mx-10 xl:absolute xl:bottom-8 xl:right-8 xl:mx-0 xl:mt-0 xl:w-[340px] xl:bg-velvet/65 xl:p-5 xl:shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)] xl:backdrop-blur-xl"
        >
          {seat && view ? (
            <>
              <h2 className="font-marquee text-4xl font-extrabold tracking-wide">
                Row {seat.row}, seat {seat.number}
              </h2>
              <p className="mt-4 text-lg font-semibold text-bulb">{view.verdict.title}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-screen/85">{view.verdict.body}</p>
              <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-screen/10 pt-5">
                <div>
                  <dt className="text-[13px] text-projector">Screen width</dt>
                  <dd className="mt-0.5 font-marquee text-3xl font-bold tabular-nums">{Math.round(view.screenAngle)}°</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-projector">Off centre</dt>
                  <dd className="mt-0.5 font-marquee text-3xl font-bold tabular-nums">{Math.round(view.offAxis)}°</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-projector">To the screen</dt>
                  <dd className="mt-0.5 font-marquee text-3xl font-bold tabular-nums">{view.distance.toFixed(1)} m</dd>
                </div>
              </dl>
              <p className="mt-3 text-[13px] text-projector">Screen width is how much of your view the screen fills, side to side.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                {mode === "seat" ? (
                  <button
                    type="button"
                    onClick={() => setMode("overview")}
                    className="h-11 rounded-full px-5 text-[15px] font-semibold ring-1 ring-screen/25 transition hover:ring-bulb/60"
                  >
                    Stand up and see all seats
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMode("seat")}
                    className="h-11 rounded-full bg-bulb px-5 text-[15px] font-bold text-velvet transition hover:bg-bulb-soft"
                  >
                    Sit in {seat.row}
                    {seat.number}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Ticket className="size-8 text-bulb" />
              <h2 className="mt-3 font-marquee text-4xl font-extrabold tracking-wide">Choose a seat</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-screen/85">
                Tap a seat in the cinema or on the map below. You'll be taken there to see the screen from it, with how big and how
                straight-on the picture will look.
              </p>
              <button
                type="button"
                onClick={() => pick(DEFAULT_SEAT_ID)}
                className="mt-6 h-11 rounded-full bg-bulb px-5 text-[15px] font-bold text-velvet transition hover:bg-bulb-soft"
              >
                Try the middle of the room
              </button>
            </>
          )}
        </aside>
      </section>

      <div className={pageShell}>
      <section aria-labelledby="seat-map" className="mt-12">
        <h2 id="seat-map" className="mb-6 font-marquee text-3xl font-extrabold tracking-wide">
          Seat map
        </h2>
        <SeatMap selectedId={selectedId} onPick={pick} />
      </section>
      </div>
    </>
  );
}
