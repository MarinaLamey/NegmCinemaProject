import { createBrowserRouter } from "react-router";
import { Layout } from "../components/Layout";
import { RouteError } from "../pages/RouteError";

/**
 * Every page is its own chunk, loaded when the route is first visited,
 * so the first screen only downloads the code it needs.
 */
export const router = createBrowserRouter([
  {
    path: "/",
    Component: Layout,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: () => import("../pages/HomePage").then((m) => ({ Component: m.HomePage })) },
      { path: "movies/:list", lazy: () => import("../pages/ListPage").then((m) => ({ Component: m.ListPage })) },
      { path: "discover", lazy: () => import("../pages/DiscoverPage").then((m) => ({ Component: m.DiscoverPage })) },
      { path: "search", lazy: () => import("../pages/SearchPage").then((m) => ({ Component: m.SearchPage })) },
      { path: "movie/:id", lazy: () => import("../pages/MoviePage").then((m) => ({ Component: m.MoviePage })) },
      { path: "movie/:id/seats", lazy: () => import("../pages/SeatPage").then((m) => ({ Component: m.SeatPage })) },
      { path: "person/:id", lazy: () => import("../pages/PersonPage").then((m) => ({ Component: m.PersonPage })) },
      { path: "watchlist", lazy: () => import("../pages/WatchlistPage").then((m) => ({ Component: m.WatchlistPage })) },
      { path: "*", lazy: () => import("../pages/NotFoundPage").then((m) => ({ Component: m.NotFoundPage })) },
    ],
  },
]);
