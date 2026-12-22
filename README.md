# NegmCinema

Browse popular and trending films, search the TMDB catalogue as you type, open a page for any film, and keep a personal watchlist.

**Live app:** [negm-cinema-project.vercel.app](https://negm-cinema-project.vercel.app)

**Stack:** React 19, TypeScript, Redux Toolkit (RTK Query + a watchlist slice), React Router 7, Tailwind CSS 4, Vite. A small server function proxies TMDB so the API key stays on the server.

## Features

- **Trailer hero**: this week's trending films billed like a lit cinema marquee, each playing its official trailer muted behind the title. Sound and pause buttons, a full trailer with controls, and still images for people who prefer reduced motion or have data saver on.
- **Home rows**: in cinemas now, coming soon, popular, an all-time top ten ranking, and genres as ticket stubs.
- **Discover**: filter the whole catalogue by genre, release year and rating, in five orders. Every filter lives in the URL.
- **Full lists** for every home row, with numbered pages (`/movies/top_rated?page=3`).
- **Live search**: results appear 350 ms after you stop typing, shareable as `/search?q=…`.
- **Film pages**: backdrop, poster, rating, runtime, release date, genres, director and writers, budget and box office, trailer, cast, and similar films.
- **Pick your seat (3D)**: every film has a modern premium cinema drawn with three.js: a curved wide screen, plush seats with headrests and cup holders, acoustic walls and lit aisle steps, with ambient occlusion and filmic tone mapping. It opens from the back of the room with the screen across the full width; the house lights go down until the screen is the only real light, and stills from the film play on it (crossfading, slowly pushing in, its light flickering faintly) while dust drifts in the projector beam. Seats have channel-stitched backs and lit row letters; the walls are walnut slats under a starlit ceiling. Shadows are drawn once and the film effects run at 30 fps, so it stays smooth. Pick a seat in 3D or on the seat map and the camera glides to it, so you see the screen from there; drag to look around. Each seat shows how much of your view the screen fills, how far off-centre you sit and the distance, in plain words. The seat map makes it work with a keyboard, screen readers and devices without WebGL. three.js loads only on this page.
- **Person pages**: biography, best-known films and a full filmography by year.
- **Watchlist**: save from any card or page, sort it four ways; stored in the browser and checked on load.
- Loading skeletons, empty and error states with a way forward, a 404 page, a skip link, labelled controls and visible focus.

## Design

*Negm* is Arabic for star. The look comes from an old picture palace: plum-velvet background (`#170c12`), oxblood curtain light (`#4a1424`), one accent in marquee-bulb gold (`#f2c14e`) and silver-screen white text (`#f4ede1`). Titles are set in Big Shoulders Display, a condensed signage face; everything else in Hanken Grotesk.

## Performance

- Each page is its own chunk, loaded on first visit.
- Hovering or focusing a film card prefetches that film's details.
- RTK Query caches and de-duplicates every request; home rows load in parallel.
- A small in-house icon set instead of an icon library with a 1,500-file barrel.
- Off-screen rows use `content-visibility: auto`; cards are memoised.

## Security

- The TMDB key lives only on the server (`api/tmdb.ts`). It is never prefixed with `VITE_`, so it can't reach the browser bundle.
- The proxy accepts GET only, a fixed list of TMDB endpoints, and query parameters that match strict patterns.
- Links from API data must be http(s); YouTube keys must match YouTube's ID format; saved watchlist data is re-validated on load.
- `vercel.json` sets a Content Security Policy (scripts from this site only, images from TMDB, frames from youtube-nocookie.com), plus HSTS, nosniff, Referrer-Policy and Permissions-Policy. `npm run preview` applies the same headers locally.

## How the data flows

```
Browser ──> /api/tmdb?path=movie/popular&page=2 ──> api/tmdb.ts adds TMDB_API_KEY ──> api.themoviedb.org
   ▲                                                                                        │
   └──────────── RTK Query caches each response and tracks loading and errors ◄─────────────┘
```

- `api/tmdb.ts` is one handler used twice: as a Vercel Function in production, and as Vite middleware in development (`vite.config.ts`). It only forwards the endpoints the app uses, so it can't be used as an open proxy.
- `src/features/movies/tmdbApi.ts` defines every TMDB request with RTK Query.
- `src/features/watchlist/watchlistSlice.ts` holds the watchlist. `src/app/store.ts` saves it to localStorage whenever it changes.

## Run it locally

1. Get a free API key at <https://www.themoviedb.org/settings/api>.
2. Copy `.env.example` to `.env` and paste the key after `TMDB_API_KEY=`.
3. Install and start:

```bash
npm install
npm run dev
```

The `.env` file is git-ignored. The key is not prefixed with `VITE_`, so Vite never puts it in the browser bundle.

## Deploy on Vercel

1. Import the repository in Vercel. It detects Vite automatically.
2. Under **Project Settings → Environment Variables**, add `TMDB_API_KEY`.
3. Deploy. `vercel.json` sends every non-API route to the app, so links like `/movie/155` work on refresh.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the TMDB proxy |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve the production build locally, proxy included |
| `npm run typecheck` | Type-check only |

---

Film data and images from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
