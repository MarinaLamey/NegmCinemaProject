import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Close, Search } from "./Icons";

const DEBOUNCE_MS = 350;
const MAX_LENGTH = 100;

/**
 * Live search: typing waits briefly, then moves to /search?q=…
 * The query lives in the URL, so results can be shared, bookmarked and
 * revisited with the back button. Clearing the box returns home.
 */
export function SearchBox({ className = "" }: { className?: string }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const onSearch = pathname === "/search";
  const urlQuery = onSearch ? (params.get("q") ?? "") : "";

  const [value, setValue] = useState(urlQuery);

  // Keep the box in step with the URL (back/forward, links), derived during render.
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery);
    setValue(urlQuery);
  }

  useEffect(() => {
    const q = value.trim();
    if (q === urlQuery.trim()) return;
    const t = setTimeout(() => {
      if (q) navigate(`/search?q=${encodeURIComponent(q)}`, { replace: onSearch });
      else if (onSearch) navigate("/", { replace: true });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [value, urlQuery, onSearch, navigate]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor="site-search" className="sr-only">
        Search films
      </label>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-projector" />
      <input
        id="site-search"
        type="search"
        value={value}
        maxLength={MAX_LENGTH}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setValue("");
        }}
        placeholder="Search films"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-11 w-full rounded-full border border-screen/10 bg-velvet-3/70 pl-11 pr-10 text-[15px] text-screen transition placeholder:text-projector hover:border-screen/20 focus:border-bulb/70 focus:bg-velvet-3 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => setValue("")}
          className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-projector hover:bg-screen/10 hover:text-screen"
          aria-label="Clear search"
        >
          <Close className="size-4" />
        </button>
      ) : null}
    </form>
  );
}
