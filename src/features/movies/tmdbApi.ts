import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  Credits,
  Genre,
  ListName,
  Movie,
  MovieDetails,
  MovieImages,
  Paged,
  Person,
  PersonCredits,
  Review,
  SortKey,
  Videos,
} from "../../lib/tmdb";

export type DiscoverArgs = {
  page: number;
  sort: SortKey;
  genre?: number;
  year?: number;
  minRating?: number;
};

/**
 * All TMDB data goes through RTK Query: requests are cached and deduplicated,
 * and every list knows its own loading and error state.
 * Requests hit our own /api/tmdb proxy, which holds the API key on the server.
 */
export const tmdbApi = createApi({
  reducerPath: "tmdb",
  baseQuery: fetchBaseQuery({ baseUrl: "/api/tmdb" }),
  keepUnusedDataFor: 300,
  endpoints: (build) => ({
    getTrending: build.query<Paged<Movie>, void>({
      query: () => ({ url: "", params: { path: "trending/movie/week" } }),
    }),
    getList: build.query<Paged<Movie>, { list: ListName; page: number }>({
      query: ({ list, page }) => ({ url: "", params: { path: `movie/${list}`, page } }),
    }),
    getGenres: build.query<{ genres: Genre[] }, void>({
      query: () => ({ url: "", params: { path: "genre/movie/list" } }),
      keepUnusedDataFor: 3600,
    }),
    discover: build.query<Paged<Movie>, DiscoverArgs>({
      query: ({ page, sort, genre, year, minRating }) => ({
        url: "",
        params: {
          path: "discover/movie",
          page,
          sort_by: sort,
          ...(genre ? { with_genres: genre } : {}),
          ...(year ? { primary_release_year: year } : {}),
          ...(minRating ? { "vote_average.gte": minRating } : {}),
          // Ratings mean little with a handful of votes.
          ...(sort === "vote_average.desc" || minRating ? { "vote_count.gte": 300 } : {}),
        },
      }),
    }),
    searchMovies: build.query<Paged<Movie>, { query: string; page: number }>({
      query: ({ query, page }) => ({ url: "", params: { path: "search/movie", query, page } }),
    }),
    getMovie: build.query<MovieDetails, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}` } }),
    }),
    getCredits: build.query<Credits, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}/credits` } }),
    }),
    /** Stills from the film; `null` language means images without text on them. */
    getImages: build.query<MovieImages, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}/images`, include_image_language: "null" } }),
      keepUnusedDataFor: 3600,
    }),
    getVideos: build.query<Videos, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}/videos` } }),
    }),
    getRecommendations: build.query<Paged<Movie>, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}/recommendations` } }),
    }),
    getReviews: build.query<Paged<Review>, number>({
      query: (id) => ({ url: "", params: { path: `movie/${id}/reviews` } }),
    }),
    getPerson: build.query<Person, number>({
      query: (id) => ({ url: "", params: { path: `person/${id}` } }),
    }),
    getPersonCredits: build.query<PersonCredits, number>({
      query: (id) => ({ url: "", params: { path: `person/${id}/movie_credits` } }),
    }),
  }),
});

export const {
  useGetTrendingQuery,
  useGetListQuery,
  useGetGenresQuery,
  useDiscoverQuery,
  useSearchMoviesQuery,
  useGetMovieQuery,
  useGetCreditsQuery,
  useGetImagesQuery,
  useGetVideosQuery,
  useGetRecommendationsQuery,
  useGetReviewsQuery,
  useGetPersonQuery,
  useGetPersonCreditsQuery,
  usePrefetch,
} = tmdbApi;
