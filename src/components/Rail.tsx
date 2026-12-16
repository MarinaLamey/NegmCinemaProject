import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "./Icons";
import { MovieCard, MovieCardSkeleton, type CardMovie } from "./MovieCard";

type RailShellProps = {
  id: string;
  title: string;
  seeAll?: { to: string; label: string };
  children: ReactNode;
};

/**
 * A horizontal row that scrolls with touch, trackpad or the arrow buttons.
 * Rows lower on the page skip rendering work until they come near the screen.
 */
export function RailShell({ id, title, seeAll, children }: RailShellProps) {
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  };

  const arrow =
    "hidden size-10 place-items-center rounded-full ring-1 ring-screen/20 transition hover:bg-screen/10 hover:ring-bulb/60 disabled:opacity-30 disabled:hover:bg-transparent md:grid";

  return (
    <section aria-labelledby={id} className="defer-render mx-auto mt-16 max-w-[1400px] first:mt-0 sm:mt-20">
      <div className="mb-5 flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <h2 id={id} className="font-marquee text-3xl font-extrabold leading-none tracking-wide sm:text-4xl">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {seeAll ? (
            <Link to={seeAll.to} className="mr-2 rounded-full px-3 py-1.5 text-sm font-semibold text-bulb hover:bg-bulb/10" aria-label={seeAll.label}>
              See all
            </Link>
          ) : null}
          <button type="button" className={arrow} onClick={() => scrollBy(-1)} disabled={edges.start} aria-label={`Scroll ${title} back`}>
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" className={arrow} onClick={() => scrollBy(1)} disabled={edges.end} aria-label={`Scroll ${title} forward`}>
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>
      <ul
        ref={scroller}
        aria-label={title}
        className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:scroll-px-6 sm:px-6 lg:scroll-px-10 lg:px-10"
      >
        {children}
      </ul>
    </section>
  );
}

const ITEM = "w-[42vw] shrink-0 snap-start sm:w-[28vw] md:w-[200px] lg:w-[210px]";

export function MovieRail({
  id,
  title,
  movies,
  loading,
  seeAll,
}: {
  id: string;
  title: string;
  movies: CardMovie[] | undefined;
  loading?: boolean;
  seeAll?: { to: string; label: string };
}) {
  if (!loading && movies && movies.length === 0) return null;
  return (
    <RailShell id={id} title={title} seeAll={seeAll}>
      {!movies || loading
        ? Array.from({ length: 7 }, (_, i) => (
            <li key={i} className={ITEM}>
              <MovieCardSkeleton />
            </li>
          ))
        : movies.map((m) => (
            <li key={m.id} className={ITEM}>
              <MovieCard movie={m} />
            </li>
          ))}
    </RailShell>
  );
}
