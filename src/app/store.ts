import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { tmdbApi } from "../features/movies/tmdbApi";
import watchlist, { loadWatchlist, STORAGE_KEY } from "../features/watchlist/watchlistSlice";

export const store = configureStore({
  reducer: {
    [tmdbApi.reducerPath]: tmdbApi.reducer,
    watchlist,
  },
  preloadedState: { watchlist: loadWatchlist() },
  middleware: (getDefault) => getDefault().concat(tmdbApi.middleware),
});

// Persist the watchlist whenever it changes.
let lastItems = store.getState().watchlist.items;
store.subscribe(() => {
  const items = store.getState().watchlist.items;
  if (items === lastItems) return;
  lastItems = items;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage full or blocked (private mode): the list still works for this visit.
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
