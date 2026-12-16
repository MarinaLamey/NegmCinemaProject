import { Link } from "react-router";
import { Logo } from "./Navbar";

const linkClass = "text-screen/75 transition-colors hover:text-bulb";

export function Footer() {
  return (
    <footer className="mt-28 bg-velvet-2">
      <div className="bulbs opacity-70" aria-hidden="true" />
      <div className="mx-auto grid max-w-[1400px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr_1fr] lg:px-10">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[15px] text-projector">
            Negm means star in Arabic. Find your next film, watch the trailer, and keep a list of what to see.
          </p>
        </div>

        <nav aria-labelledby="footer-browse">
          <h2 id="footer-browse" className="font-marquee text-xl font-bold">
            Browse
          </h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            <li>
              <Link to="/movies/now_playing" className={linkClass}>
                In cinemas now
              </Link>
            </li>
            <li>
              <Link to="/movies/upcoming" className={linkClass}>
                Coming soon
              </Link>
            </li>
            <li>
              <Link to="/movies/top_rated" className={linkClass}>
                Top rated
              </Link>
            </li>
            <li>
              <Link to="/discover" className={linkClass}>
                Discover by genre
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-you">
          <h2 id="footer-you" className="font-marquee text-xl font-bold">
            Your list
          </h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            <li>
              <Link to="/watchlist" className={linkClass}>
                Watchlist
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="font-marquee text-xl font-bold">Built by Marina Lamey</h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            <li>
              <a href="https://github.com/MarinaLamey" target="_blank" rel="noopener noreferrer" className={linkClass}>
                GitHub
              </a>
            </li>
            <li>
              <a href="https://www.linkedin.com/in/marina-lamey-03650b225" target="_blank" rel="noopener noreferrer" className={linkClass}>
                LinkedIn
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p className="mx-auto max-w-[1400px] border-t border-screen/5 px-4 py-6 text-[13px] text-projector sm:px-6 lg:px-10">
        Film data and images from{" "}
        <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-screen">
          TMDB
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </footer>
  );
}
