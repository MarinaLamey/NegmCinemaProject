import { Link } from "react-router";
import { MAX_PAGES } from "../lib/tmdb";
import { ChevronLeft, ChevronRight } from "./Icons";

type Props = {
  page: number;
  totalPages: number;
  /** Builds the link for a page, keeping the rest of the URL (like the search query or filters). */
  hrefFor: (page: number) => string;
};

/** Page numbers to show: first, last, and a window around the current page. */
function pageItems(page: number, total: number): (number | "gap")[] {
  const pages = [...new Set([1, total, page - 1, page, page + 1])].filter((p) => p >= 1 && p <= total).toSorted((a, b) => a - b);
  const out: (number | "gap")[] = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const btn = "grid h-11 min-w-11 place-items-center rounded-full px-3 text-[15px] font-semibold tabular-nums transition";

/** Real links, so every page has its own URL and works with the back button. */
export function Pagination({ page, totalPages, hrefFor }: Props) {
  const total = Math.min(totalPages, MAX_PAGES);
  if (total <= 1) return null;

  const prev = page > 1 ? hrefFor(page - 1) : null;
  const next = page < total ? hrefFor(page + 1) : null;

  return (
    <nav aria-label="Pages" className="mt-16 flex items-center justify-center gap-2">
      {prev ? (
        <Link to={prev} className={`${btn} ring-1 ring-screen/20 hover:ring-bulb/60`} aria-label="Previous page">
          <ChevronLeft className="size-5" />
        </Link>
      ) : (
        <span className={`${btn} text-screen/25 ring-1 ring-screen/10`} aria-hidden="true">
          <ChevronLeft className="size-5" />
        </span>
      )}

      <ol className="hidden items-center gap-1 sm:flex">
        {pageItems(page, total).map((p, i) =>
          p === "gap" ? (
            <li key={`gap-${i}`} className="px-1 text-projector" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                to={hrefFor(p)}
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p}`}
                className={`${btn} ${p === page ? "bg-bulb text-velvet" : "text-screen/80 hover:bg-screen/10 hover:text-screen"}`}
              >
                {p}
              </Link>
            </li>
          ),
        )}
      </ol>
      <p className="px-3 text-[15px] tabular-nums text-screen/80 sm:hidden">
        Page {page} of {total}
      </p>

      {next ? (
        <Link to={next} className={`${btn} ring-1 ring-screen/20 hover:ring-bulb/60`} aria-label="Next page">
          <ChevronRight className="size-5" />
        </Link>
      ) : (
        <span className={`${btn} text-screen/25 ring-1 ring-screen/10`} aria-hidden="true">
          <ChevronRight className="size-5" />
        </span>
      )}
    </nav>
  );
}

/** Reads a valid page number from the URL. */
export function readPage(value: string | null) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGES) : 1;
}
