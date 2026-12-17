import { useMemo, useTransition, type ChangeEvent } from "react";
import { useSearchParams } from "react-router";
import { useDiscoverQuery, useGetGenresQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import { SORTS, type SortKey } from "../lib/tmdb";
import { useScrollTo } from "../lib/useScrollTo";
import { Sliders } from "../components/Icons";
import { MovieGrid, MovieGridSkeleton } from "../components/MovieGrid";
import { Pagination, readPage } from "../components/Pagination";
import { EmptyState, ErrorState, PageHeader, pageShell } from "../components/States";
import { describeApiError } from "../lib/apiError";

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1949 }, (_, i) => THIS_YEAR + 1 - i);
const RATINGS = [9, 8, 7, 6, 5];

const isSort = (v: string | null): v is SortKey => !!v && v in SORTS;
const readInt = (v: string | null, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

const selectClass =
  "h-11 w-full appearance-none rounded-xl border border-screen/15 bg-velvet-3 bg-[length:12px] bg-[right_14px_center] bg-no-repeat pl-4 pr-10 text-[15px] text-screen transition hover:border-screen/30 focus:border-bulb focus:outline-none";
const chevron = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%23f2c14e' stroke-width='1.8' fill='none'/%3E%3C/svg%3E")`;

/** Browse the whole catalogue by genre, year, rating and order. Every filter lives in the URL. */
export function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const [pending, startTransition] = useTransition();
  const { data: genreData } = useGetGenresQuery();

  const sort: SortKey = isSort(params.get("sort")) ? (params.get("sort") as SortKey) : "popularity.desc";
  const genre = readInt(params.get("genre"), 1, 999999);
  const year = readInt(params.get("year"), 1900, THIS_YEAR + 1);
  const minRating = readInt(params.get("rating"), 1, 9);
  const page = readPage(params.get("page"));

  const { data, isFetching, isError, error, refetch } = useDiscoverQuery({ page, sort, genre, year, minRating });
  const movies = useMemo(() => data?.results.map(toWatchItem), [data]);
  useScrollTo(page, "discover-title");

  const genreName = genreData?.genres.find((g) => g.id === genre)?.name;
  const title = genreName ? `${genreName} films` : "Discover films";

  const setFilter = (key: string) => (e: ChangeEvent<HTMLSelectElement>) => {
    const next = new URLSearchParams(params);
    if (e.target.value) next.set(key, e.target.value);
    else next.delete(key);
    next.delete("page"); // new filters start from the first page
    startTransition(() => setParams(next));
  };

  const hrefFor = (p: number) => {
    const next = new URLSearchParams(params);
    if (p > 1) next.set("page", String(p));
    else next.delete("page");
    const qs = next.toString();
    return `/discover${qs ? `?${qs}` : ""}`;
  };

  const hasFilters = Boolean(genre || year || minRating || sort !== "popularity.desc");

  return (
    <div className={pageShell}>
      <title>{`${title} · NegmCinema`}</title>
      <PageHeader
        id="discover-title"
        title={title}
        sub={data ? `${data.total_results.toLocaleString()} films match.` : "Filter the whole catalogue by genre, year and rating."}
      />

      <form
        aria-label="Filters"
        onSubmit={(e) => e.preventDefault()}
        className="mb-12 grid grid-cols-2 gap-3 rounded-2xl bg-velvet-2 p-4 ring-1 ring-screen/5 sm:p-5 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
      >
        <label className="block">
          <span className="mb-1.5 block text-sm text-projector">Genre</span>
          <select value={genre ?? ""} onChange={setFilter("genre")} className={selectClass} style={{ backgroundImage: chevron }}>
            <option value="">All genres</option>
            {genreData?.genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-projector">Release year</span>
          <select value={year ?? ""} onChange={setFilter("year")} className={selectClass} style={{ backgroundImage: chevron }}>
            <option value="">Any year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-projector">Rating</span>
          <select value={minRating ?? ""} onChange={setFilter("rating")} className={selectClass} style={{ backgroundImage: chevron }}>
            <option value="">Any rating</option>
            {RATINGS.map((r) => (
              <option key={r} value={r}>
                {r} stars or more
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-projector">Order</span>
          <select value={sort} onChange={setFilter("sort")} className={selectClass} style={{ backgroundImage: chevron }}>
            {Object.entries(SORTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => startTransition(() => setParams({}))}
            className="col-span-2 h-11 self-end rounded-xl px-4 text-[15px] font-semibold text-bulb ring-1 ring-bulb/40 transition hover:bg-bulb/10 lg:col-span-1"
          >
            Clear filters
          </button>
        ) : null}
      </form>

      <div aria-busy={pending || isFetching} className={pending ? "opacity-60 transition-opacity" : ""}>
        {isError ? (
          <ErrorState onRetry={refetch} message={describeApiError(error)} />
        ) : !movies || isFetching ? (
          <MovieGridSkeleton count={18} />
        ) : movies.length === 0 ? (
          <EmptyState icon={<Sliders className="size-7" />} title="No films match">
            <p className="mt-2 text-projector">Try a different year, or lower the rating.</p>
          </EmptyState>
        ) : (
          <MovieGrid movies={movies} label={`${title}, page ${page}`} />
        )}
      </div>
      {data ? <Pagination page={page} totalPages={data.total_pages} hrefFor={hrefFor} /> : null}
    </div>
  );
}
