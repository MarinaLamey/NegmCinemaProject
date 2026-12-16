import { useMemo } from "react";
import { useGetListQuery } from "../features/movies/tmdbApi";
import { toWatchItem } from "../features/watchlist/watchlistSlice";
import type { ListName, Movie, Paged } from "../lib/tmdb";
import { Hero } from "../components/Hero";
import { MovieRail } from "../components/Rail";
import { RankedRail } from "../components/RankedRail";
import { GenreTickets } from "../components/GenreTickets";

/** Maps a page of results to card data once per response, not on every render. */
const useCards = (data: Paged<Movie> | undefined) => useMemo(() => data?.results.map(toWatchItem), [data]);

function ListRail({ list, id, title, seeAllLabel }: { list: ListName; id: string; title: string; seeAllLabel: string }) {
  // All rails request in parallel as soon as the page mounts: no waterfall.
  const { data, isFetching } = useGetListQuery({ list, page: 1 });
  const movies = useCards(data);
  return <MovieRail id={id} title={title} movies={movies} loading={isFetching && !data} seeAll={{ to: `/movies/${list}`, label: seeAllLabel }} />;
}

export function HomePage() {
  const { data: topRated } = useGetListQuery({ list: "top_rated", page: 1 });

  return (
    <>
      <title>NegmCinema: trailers, top films and what's on</title>
      <h1 className="sr-only">NegmCinema</h1>
      <Hero />

      <div className="pt-6">
        <ListRail list="now_playing" id="now-playing" title="In cinemas now" seeAllLabel="See all films in cinemas now" />
        <ListRail list="upcoming" id="upcoming" title="Coming soon" seeAllLabel="See all upcoming films" />
        <RankedRail movies={topRated?.results} />
        <GenreTickets />
        <ListRail list="popular" id="popular" title="Popular right now" seeAllLabel="See all popular films" />
      </div>
    </>
  );
}
