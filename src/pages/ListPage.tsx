import { useMemo } from "react";
import { useParams, useSearchParams } from "react-router";
import { useGetListQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import { isListName, LISTS } from "../lib/tmdb";
import { useScrollTo } from "../lib/useScrollTo";
import { MovieGrid, MovieGridSkeleton } from "../components/MovieGrid";
import { Pagination, readPage } from "../components/Pagination";
import { ErrorState, PageHeader, pageShell } from "../components/States";
import { NotFoundPage } from "./NotFoundPage";
import { describeApiError } from "../lib/apiError";

/** The full, paged version of a home-page row: /movies/now_playing, /movies/top_rated… */
export function ListPage() {
  const { list } = useParams();
  const [params] = useSearchParams();
  const page = readPage(params.get("page"));
  const valid = isListName(list);
  const { data, isFetching, isError, error, refetch } = useGetListQuery({ list: valid ? list : "popular", page }, { skip: !valid });
  const movies = useMemo(() => data?.results.map(toWatchItem), [data]);
  useScrollTo(page, "list-title");

  if (!valid) return <NotFoundPage />;
  const { title } = LISTS[list];

  return (
    <div className={pageShell}>
      <title>{`${title} · NegmCinema`}</title>
      <PageHeader
        id="list-title"
        title={title}
        sub={data ? `${data.total_results.toLocaleString()} films. Page ${page} of ${Math.min(data.total_pages, 500)}.` : undefined}
      />
      {isError ? (
        <ErrorState onRetry={refetch} message={describeApiError(error)} />
      ) : !movies || isFetching ? (
        <MovieGridSkeleton count={18} />
      ) : (
        <MovieGrid movies={movies} label={`${title}, page ${page}`} />
      )}
      {data ? <Pagination page={page} totalPages={data.total_pages} hrefFor={(p) => `/movies/${list}${p > 1 ? `?page=${p}` : ""}`} /> : null}
    </div>
  );
}
