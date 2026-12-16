import { useAppDispatch, useAppSelector } from "../app/store";
import { toggle, type WatchItem } from "../features/watchlist/watchlistSlice";
import { Bookmark, BookmarkFilled } from "./Icons";

type Props = {
  movie: Omit<WatchItem, "addedAt">;
  variant?: "icon" | "full";
  className?: string;
};

/** Adds or removes a film from the watchlist. Saved in this browser. */
export function WatchlistButton({ movie, variant = "full", className = "" }: Props) {
  const dispatch = useAppDispatch();
  // Subscribe to a derived boolean, so only this button re-renders when it changes.
  const saved = useAppSelector((s) => s.watchlist.items.some((m) => m.id === movie.id));
  const Icon = saved ? BookmarkFilled : Bookmark;
  const label = saved ? `Remove ${movie.title} from your watchlist` : `Add ${movie.title} to your watchlist`;
  const onClick = () => dispatch(toggle(movie));

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={saved}
        aria-label={label}
        title={saved ? "In your watchlist" : "Add to watchlist"}
        className={`grid size-9 place-items-center rounded-full backdrop-blur-md transition active:scale-90 ${
          saved ? "bg-bulb text-velvet" : "bg-velvet/70 text-screen ring-1 ring-screen/25 hover:bg-velvet/90 hover:text-bulb"
        } ${className}`}
      >
        <Icon className="size-[17px]" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={label}
      className={`inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold transition active:scale-[0.97] ${
        saved
          ? "bg-screen/15 text-bulb ring-1 ring-bulb/50 hover:bg-screen/20"
          : "bg-screen/10 text-screen ring-1 ring-screen/25 backdrop-blur-md hover:bg-screen/15"
      } ${className}`}
    >
      <Icon className="size-[18px]" />
      {saved ? "In your watchlist" : "Add to watchlist"}
    </button>
  );
}
