import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { skipToken } from "@reduxjs/toolkit/query";
import { useSearchMoviesQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import { useScrollTo } from "../lib/useScrollTo";
import { Search } from "../components/Icons";
import { MovieGrid, MovieGridSkeleton } from "../components/MovieGrid";
import { Pagination, readPage } from "../components/Pagination";
import { EmptyState, ErrorState, PageHeader, pageShell } from "../components/States";
import { describeApiError } from "../lib/apiError";

export function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const page = readPage(params.get("page"));
  const { data, isFetching, isError, error, refetch } = useSearchMoviesQuery(query ? { query, page } : skipToken);
  const movies = useMemo(() => data?.results.map(toWatchItem), [data]);
  useScrollTo(page, "results");

  if (!query) {
    return (
      <div className={pageShell}>
        <title>Search · NegmCinema</title>
        <EmptyState icon={<Search className="size-7" />} title="Search every film">
          <p className="mt-2 text-projector">Type a title in the search box. Results appear as you type.</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={pageShell}>
      <title>{`“${query}” · NegmCinema`}</title>
      <PageHeader
        id="results"
        title={`“${query}”`}
        sub={
          data && !isFetching ? (
            <span aria-live="polite">
              {data.total_results.toLocaleString()} {data.total_results === 1 ? "film" : "films"} found
            </span>
          ) : undefined
        }
      />

      {isError ? (
        <ErrorState onRetry={refetch} message={describeApiError(error)} />
      ) : !movies || isFetching ? (
        <MovieGridSkeleton />
      ) : movies.length === 0 ? (
        <EmptyState icon={<Search className="size-7" />} title="No films found">
          <p className="mt-2 text-projector">Nothing matches “{query}”. Check the spelling, or try fewer words.</p>
        </EmptyState>
      ) : (
        <MovieGrid movies={movies} label={`Results for ${query}, page ${page}`} />
      )}

      {data ? (
        <Pagination
          page={page}
          totalPages={data.total_pages}
          hrefFor={(p) => `/search?q=${encodeURIComponent(query)}${p > 1 ? `&page=${p}` : ""}`}
        />
      ) : null}
    </div>
  );
}
