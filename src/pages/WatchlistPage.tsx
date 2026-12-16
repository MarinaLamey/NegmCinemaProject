import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useAppDispatch, useAppSelector } from "../app/store";
import { clear, type WatchItem } from "../features/watchlist/watchlistSlice";
import { Bookmark } from "../components/Icons";
import { MovieGrid } from "../components/MovieGrid";
import { EmptyState, PageHeader, pageShell } from "../components/States";

const ORDERS = {
  added: { label: "Recently added", sort: (a: WatchItem, b: WatchItem) => b.addedAt - a.addedAt },
  rating: { label: "Highest rated", sort: (a: WatchItem, b: WatchItem) => b.vote_average - a.vote_average },
  newest: { label: "Newest films", sort: (a: WatchItem, b: WatchItem) => b.release_date.localeCompare(a.release_date) },
  title: { label: "Title A to Z", sort: (a: WatchItem, b: WatchItem) => a.title.localeCompare(b.title) },
} as const;

type Order = keyof typeof ORDERS;

export function WatchlistPage() {
  const items = useAppSelector((s) => s.watchlist.items);
  const dispatch = useAppDispatch();
  const [order, setOrder] = useState<Order>("added");
  const sorted = useMemo(() => items.toSorted(ORDERS[order].sort), [items, order]);

  if (items.length === 0) {
    return (
      <div className={pageShell}>
        <title>Watchlist · NegmCinema</title>
        <h1 className="sr-only">Your watchlist</h1>
        <EmptyState icon={<Bookmark className="size-7" />} title="Your watchlist is empty">
          <p className="mt-2 text-projector">Tap the bookmark on any film to save it here. The list stays in this browser.</p>
          <Link
            to="/"
            className="mt-6 inline-flex h-11 items-center rounded-full bg-bulb px-6 text-[15px] font-bold text-velvet transition hover:bg-bulb-soft"
          >
            Find a film
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={pageShell}>
      <title>Watchlist · NegmCinema</title>
      <PageHeader title="Your watchlist" sub={`${items.length} ${items.length === 1 ? "film" : "films"} saved in this browser.`}>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-projector">
            Order
            <select
              value={order}
              onChange={(e) => setOrder(e.target.value as Order)}
              className="h-10 rounded-full border border-screen/15 bg-velvet-3 px-4 text-[15px] text-screen focus:border-bulb focus:outline-none"
            >
              {Object.entries(ORDERS).map(([key, o]) => (
                <option key={key} value={key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Remove all ${items.length} films from your watchlist? This can't be undone.`)) dispatch(clear());
            }}
            className="h-10 rounded-full px-4 text-sm font-semibold text-ember ring-1 ring-ember/40 transition hover:bg-ember/10"
          >
            Remove all
          </button>
        </div>
      </PageHeader>
      <MovieGrid movies={sorted} label="Saved films" />
    </div>
  );
}
