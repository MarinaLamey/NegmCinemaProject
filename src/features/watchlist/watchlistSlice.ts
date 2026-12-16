import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { isImagePath, type Movie } from "../../lib/tmdb";

/** What the watchlist keeps per film: enough to draw a card without refetching. */
export type WatchItem = Pick<Movie, "id" | "title" | "poster_path" | "release_date" | "vote_average"> & {
  addedAt: number;
};

type WatchlistState = { items: WatchItem[] };

/** Versioned key: a future change to the stored shape gets a new key, not a crash. */
export const STORAGE_KEY = "negmcinema:watchlist:v1";
const MAX_ITEMS = 500;

/** Rebuilds an item from storage, keeping only well-formed fields. */
function sanitize(raw: unknown): WatchItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Number.isInteger(r.id) || typeof r.title !== "string") return null;
  return {
    id: r.id as number,
    title: r.title.slice(0, 200),
    poster_path: isImagePath(r.poster_path) ? r.poster_path : null,
    release_date: typeof r.release_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.release_date) ? r.release_date : "",
    vote_average: typeof r.vote_average === "number" && r.vote_average >= 0 && r.vote_average <= 10 ? r.vote_average : 0,
    addedAt: typeof r.addedAt === "number" ? r.addedAt : 0,
  };
}

export function loadWatchlist(): WatchlistState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const items = Array.isArray(parsed) ? parsed.map(sanitize).filter((x): x is WatchItem => x !== null) : [];
    return { items: items.slice(0, MAX_ITEMS) };
  } catch {
    return { items: [] };
  }
}

const watchlistSlice = createSlice({
  name: "watchlist",
  initialState: { items: [] } as WatchlistState,
  reducers: {
    toggle(state, action: PayloadAction<Omit<WatchItem, "addedAt">>) {
      const i = state.items.findIndex((m) => m.id === action.payload.id);
      if (i >= 0) state.items.splice(i, 1);
      else if (state.items.length < MAX_ITEMS) state.items.unshift({ ...action.payload, addedAt: Date.now() });
    },
    clear(state) {
      state.items = [];
    },
  },
});

export const { toggle, clear } = watchlistSlice.actions;
export default watchlistSlice.reducer;

/** Picks the fields the watchlist stores from any movie object. */
export const toWatchItem = (m: Movie): Omit<WatchItem, "addedAt"> => ({
  id: m.id,
  title: m.title,
  poster_path: m.poster_path,
  release_date: m.release_date,
  vote_average: m.vote_average,
});
