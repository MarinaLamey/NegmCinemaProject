import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useGetTrendingQuery, useGetVideosQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import { backdropSrc, backdropSrcSet, pickTrailer, rating, year } from "../lib/tmdb";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";
import { NegmStar, Pause, Play, SoundOff, SoundOn, StarFill } from "./Icons";
import { HeroVideo } from "./HeroVideo";
import { TrailerDialog } from "./TrailerDialog";
import { WatchlistButton } from "./WatchlistButton";

const SLIDES = 5;
const INTERVAL_MS = 8000;
/** With a trailer playing, each film gets longer before moving on. */
const VIDEO_INTERVAL_MS = 30000;

/** Respect the browser's data-saver setting: no background video. */
const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/**
 * This week's trending films, one at a time, billed like a cinema marquee.
 * Each film plays its trailer, muted, behind the title, with the backdrop image
 * as the fallback. Hovering or focusing the hero pauses the rotation. People who
 * prefer reduced motion (or have data saver on) get still images and no autoplay.
 */
export function Hero() {
  const { data, isLoading, isError } = useGetTrendingQuery();
  const slides = (data?.results ?? []).filter((m) => m.backdrop_path).slice(0, SLIDES);
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const reduced = usePrefersReducedMotion();
  const videoAllowed = !reduced && !saveData();

  const activeId = slides[active]?.id;
  const { data: videos } = useGetVideosQuery(activeId ?? 0, { skip: !activeId });
  const trailer = pickTrailer(videos?.results);

  const [muted, setMuted] = useState(true);
  const [videoPaused, setVideoPaused] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const videoPlaying = Boolean(videoAllowed && trailer && playingKey === trailer.key);

  const interval = videoPlaying ? VIDEO_INTERVAL_MS : INTERVAL_MS;
  const autoplay = !reduced && !hovered && !videoPaused && !dialogOpen && slides.length > 1;

  useEffect(() => {
    if (!autoplay) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % slides.length), interval);
    return () => clearTimeout(t);
  }, [active, autoplay, interval, slides.length]);

  if (isError) return <div className="h-24" />;

  if (isLoading || !slides.length) {
    return (
      <div className="relative -mt-[116px] h-[88svh] min-h-[600px] md:-mt-[68px]" aria-hidden="true">
        <div className="skeleton absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-t from-velvet via-velvet/40" />
      </div>
    );
  }

  const movie = slides[active];
  const choose = (i: number) => {
    setActive(i);
    setVideoPaused(false);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Trending this week"
      className="relative -mt-[116px] flex min-h-[max(88svh,620px)] items-end overflow-hidden md:-mt-[68px]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {slides.map((m, i) => (
        <img
          key={m.id}
          src={backdropSrc(m.backdrop_path!)}
          srcSet={backdropSrcSet(m.backdrop_path!)}
          sizes="100vw"
          alt=""
          loading={i === 0 ? "eager" : "lazy"}
          fetchPriority={i === 0 ? "high" : "auto"}
          className={`absolute inset-0 size-full object-cover object-top transition-[opacity,transform] duration-[1400ms] ease-out-expo ${
            i === active ? "scale-100 opacity-100" : "scale-105 opacity-0"
          }`}
        />
      ))}
      {videoAllowed && trailer ? (
        <HeroVideo
          key={trailer.key}
          videoKey={trailer.key}
          muted={muted}
          paused={videoPaused || dialogOpen}
          onPlaying={() => setPlayingKey(trailer.key)}
        />
      ) : null}

      {/* Curtain light from the left, the auditorium floor at the bottom. */}
      <div className="absolute inset-0 bg-gradient-to-r from-velvet via-velvet/75 to-curtain/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-velvet via-velvet/10 to-velvet/30" />

      <div className="relative mx-auto w-full max-w-[1400px] px-4 pb-14 pt-40 sm:px-6 sm:pb-16 md:pt-32 lg:px-10">
        <div key={movie.id} className="max-w-4xl">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-bulb">
            <NegmStar className="size-4" />
            Number {active + 1} this week
          </p>
          <div className="bulbs mt-5 w-full max-w-md" aria-hidden="true" />
          <h2 className="marquee-glow mt-4 animate-marquee-on font-marquee text-[clamp(3.2rem,min(9.5vw,14svh),8.75rem)] font-black uppercase leading-[0.84] tracking-normal text-balance">
            {movie.title}
          </h2>
          <div className="bulbs mt-5 w-full max-w-md" aria-hidden="true" />

          <p className="mt-6 flex items-center gap-5 text-[15px]">
            <span className="inline-flex items-center gap-1.5 font-bold tabular-nums text-bulb">
              <StarFill className="size-4" />
              <span className="sr-only">Rated</span>
              {rating(movie.vote_average)}
            </span>
            <span className="text-screen/80">{year(movie.release_date)}</span>
          </p>
          <p className="mt-3 line-clamp-2 max-w-xl text-[17px] leading-relaxed text-screen/85">{movie.overview}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={`/movie/${movie.id}`}
              className="inline-flex h-12 items-center rounded-full bg-bulb px-7 text-[15px] font-bold text-velvet shadow-[0_0_32px_rgb(242_193_78/0.35)] transition hover:bg-bulb-soft active:scale-[0.97]"
            >
              Film details
            </Link>
            {trailer ? (
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-screen/10 px-6 text-[15px] font-semibold ring-1 ring-screen/25 backdrop-blur-md transition hover:bg-screen/15 active:scale-[0.97]"
              >
                <Play className="size-4" />
                Watch trailer
              </button>
            ) : null}
            <WatchlistButton movie={toWatchItem(movie)} />
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-end justify-between gap-6">
          <div role="group" aria-label="Trending films" className="flex gap-3 sm:gap-6">
            {slides.map((m, i) => (
              <button
                key={m.id}
                type="button"
                onClick={() => choose(i)}
                aria-label={`Show ${m.title}`}
                aria-current={i === active}
                className={`group w-10 text-left transition-colors sm:w-36 ${i === active ? "text-screen" : "text-screen/50 hover:text-screen/80"}`}
              >
                <span className="hidden truncate text-sm font-semibold sm:block">{m.title}</span>
                <span className="relative mt-2 block h-[3px] overflow-hidden rounded-full bg-screen/20">
                  {i === active ? (
                    <span
                      key={`${m.id}-${autoplay}-${interval}`}
                      className={`absolute inset-0 origin-left rounded-full bg-bulb ${autoplay ? "animate-progress" : ""}`}
                      style={{ ["--hero-interval" as string]: `${interval}ms` }}
                    />
                  ) : null}
                </span>
              </button>
            ))}
          </div>

          {videoPlaying ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setVideoPaused((p) => !p)}
                aria-label={videoPaused ? "Play background trailer" : "Pause background trailer"}
                className="grid size-11 place-items-center rounded-full bg-velvet/50 ring-1 ring-screen/25 backdrop-blur-md transition hover:ring-bulb/60 active:scale-95"
              >
                {videoPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Turn trailer sound on" : "Turn trailer sound off"}
                aria-pressed={!muted}
                className="grid size-11 place-items-center rounded-full bg-velvet/50 ring-1 ring-screen/25 backdrop-blur-md transition hover:ring-bulb/60 active:scale-95"
              >
                {muted ? <SoundOff className="size-5" /> : <SoundOn className="size-5" />}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {trailer ? <TrailerDialog videoKey={trailer.key} title={movie.title} open={dialogOpen} onClose={() => setDialogOpen(false)} /> : null}
    </section>
  );
}
