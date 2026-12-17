import { useMemo } from "react";
import { useGetListQuery, useGetTrendingQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import type { ListName, Movie, Paged } from "../lib/tmdb";
import { describeApiError } from "../lib/apiError";
import { Hero } from "../components/Hero";
import { MovieRail } from "../components/Rail";
import { RankedRail } from "../components/RankedRail";
import { GenreTickets } from "../components/GenreTickets";
import { ErrorState, pageShell } from "../components/States";

/** Maps a page of results to card data once per response, not on every render. */
const useCards = (data: Paged<Movie> | undefined) => useMemo(() => data?.results.map(toWatchItem), [data]);

function ListRail({ list, id, title, seeAllLabel }: { list: ListName; id: string; title: string; seeAllLabel: string }) {
  // All rails request in parallel as soon as the page mounts: no waterfall.
  const { data, isFetching, isError } = useGetListQuery({ list, page: 1 });
  const movies = useCards(data);
  if (isError) return null; // a row that failed is left out rather than loading forever
  return <MovieRail id={id} title={title} movies={movies} loading={isFetching && !data} seeAll={{ to: `/movies/${list}`, label: seeAllLabel }} />;
}

export function HomePage() {
  // The same requests the rows make; RTK Query shares them, so nothing is fetched twice.
  const trending = useGetTrendingQuery();
  const nowPlaying = useGetListQuery({ list: "now_playing", page: 1 });
  const upcoming = useGetListQuery({ list: "upcoming", page: 1 });
  const topRated = useGetListQuery({ list: "top_rated", page: 1 });
  const popular = useGetListQuery({ list: "popular", page: 1 });
  const queries = [trending, nowPlaying, upcoming, topRated, popular];

  // If nothing at all loaded, say why once, instead of a page of empty placeholders.
  const firstError = queries.find((q) => q.isError);
  const nothingLoaded = queries.every((q) => q.isError || !q.data) && queries.every((q) => !q.isFetching);

  if (firstError && nothingLoaded) {
    return (
      <div className={pageShell}>
        <title>NegmCinema</title>
        <h1 className="sr-only">NegmCinema</h1>
        <ErrorState message={describeApiError(firstError.error)} onRetry={() => queries.forEach((q) => q.refetch())} />
      </div>
    );
  }

  return (
    <>
      <title>NegmCinema: trailers, top films and what's on</title>
      <h1 className="sr-only">NegmCinema</h1>
      <Hero />

      <div className="pt-6">
        <ListRail list="now_playing" id="now-playing" title="In cinemas now" seeAllLabel="See all films in cinemas now" />
        <ListRail list="upcoming" id="upcoming" title="Coming soon" seeAllLabel="See all upcoming films" />
        <RankedRail movies={topRated.data?.results} />
        <GenreTickets />
        <ListRail list="popular" id="popular" title="Popular right now" seeAllLabel="See all popular films" />
      </div>
    </>
  );
}
