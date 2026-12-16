import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router";
import { useAppSelector } from "../app/store";
import { Bookmark, Film, NegmStar, Sliders } from "./Icons";
import { SearchBox } from "./SearchBox";

export function Logo() {
  return (
    <Link to="/" className="group flex items-center gap-2 rounded-lg" aria-label="NegmCinema home">
      <NegmStar className="size-6 text-bulb transition-transform duration-700 ease-out-expo group-hover:rotate-90" />
      <span className="font-marquee text-[1.7rem] font-extrabold leading-none tracking-wide">NegmCinema</span>
    </Link>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative rounded-full px-4 py-2 text-[15px] font-medium transition-colors ${
    isActive ? "text-bulb" : "text-screen/75 hover:text-screen"
  }`;

/** Subscribes to the count only, so the bar doesn't re-render on other watchlist changes. */
const useWatchCount = () => useAppSelector((s) => s.watchlist.items.length);

export function Navbar() {
  const count = useWatchCount();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 transition-[background-color,box-shadow] duration-300 ${
        scrolled
          ? "bg-velvet/85 shadow-[0_1px_0_rgb(242_193_78/0.12)] backdrop-blur-xl"
          : "bg-gradient-to-b from-velvet/90 via-velvet/45 to-transparent"
      }`}
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-10">
        <Logo />

        <nav aria-label="Main" className="hidden items-center md:flex">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/discover" className={linkClass}>
            Discover
          </NavLink>
          <NavLink to="/watchlist" className={linkClass}>
            Watchlist
            {count > 0 ? (
              <span className="ml-1.5 rounded-full bg-bulb px-1.5 py-px text-xs font-bold tabular-nums text-velvet">{count}</span>
            ) : null}
          </NavLink>
        </nav>

        <SearchBox className="order-last w-full md:order-none md:ml-auto md:w-80" />
      </div>
    </header>
  );
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${isActive ? "text-bulb" : "text-screen/70"}`;

/** Phone navigation: a bar at the bottom, in thumb reach. */
export function TabBar() {
  const count = useWatchCount();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 flex border-t border-bulb/15 bg-velvet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <NavLink to="/" end className={tabClass}>
        <Film className="size-6" />
        Home
      </NavLink>
      <NavLink to="/discover" className={tabClass}>
        <Sliders className="size-6" />
        Discover
      </NavLink>
      <NavLink to="/watchlist" className={tabClass}>
        <span className="relative">
          <Bookmark className="size-6" />
          {count > 0 ? (
            <span className="absolute -right-2.5 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-bulb px-1 text-[10px] font-bold tabular-nums text-velvet">
              {count}
            </span>
          ) : null}
        </span>
        Watchlist
      </NavLink>
    </nav>
  );
}
