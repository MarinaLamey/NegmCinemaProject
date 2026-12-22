/** TMDB response shapes, limited to the fields the app reads. */

export type Movie = {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  vote_count: number;
  genre_ids?: number[];
};

export type Paged<T> = {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
};

export type Genre = { id: number; name: string };

export type MovieDetails = Movie & {
  tagline: string;
  runtime: number | null;
  genres: Genre[];
  homepage: string | null;
  status: string;
  budget: number;
  revenue: number;
  original_language: string;
};

export type CastMember = {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
};

export type CrewMember = {
  id: number;
  name: string;
  job: string;
  department: string;
};

export type Credits = { id: number; cast: CastMember[]; crew: CrewMember[] };

export type Video = {
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
};

export type Videos = { id: number; results: Video[] };

export type Review = {
  id: string;
  author: string;
  author_details: { name: string; username: string; avatar_path: string | null; rating: number | null };
  content: string;
  created_at: string;
  url: string;
};

/**
 * Review text from TMDB is user-written Markdown, sometimes with stray HTML.
 * Reduce it to plain readable text (React still escapes whatever is left).
 */
export function reviewText(raw: string) {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|\s)[*_](\S.*?\S|\S)[*_](?=\s|$|[.,!?])/g, "$1$2")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type Person = {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  profile_path: string | null;
  known_for_department: string;
};

export type PersonCredit = Movie & { character?: string; job?: string; credit_id: string };

export type PersonCredits = { id: number; cast: PersonCredit[]; crew: PersonCredit[] };

/** The four TMDB lists the app shows, with the names people use for them. */
export const LISTS = {
  now_playing: { title: "In cinemas now", short: "In cinemas" },
  upcoming: { title: "Coming soon", short: "Coming soon" },
  top_rated: { title: "Highest rated of all time", short: "Top rated" },
  popular: { title: "Popular right now", short: "Popular" },
} as const;

export type ListName = keyof typeof LISTS;

export const isListName = (value: string | undefined): value is ListName => !!value && value in LISTS;

/** Sort options offered on the Discover page. */
export const SORTS = {
  "popularity.desc": "Most popular",
  "vote_average.desc": "Highest rated",
  "primary_release_date.desc": "Newest first",
  "primary_release_date.asc": "Oldest first",
  "revenue.desc": "Biggest box office",
} as const;

export type SortKey = keyof typeof SORTS;

/** Best YouTube trailer for a film: official trailer, then any trailer, then a teaser. */
export function pickTrailer(videos: Video[] | undefined) {
  const yt = (videos ?? []).filter((v) => v.site === "YouTube" && /^[\w-]{6,20}$/.test(v.key));
  return (
    yt.find((v) => v.type === "Trailer" && v.official) ??
    yt.find((v) => v.type === "Trailer") ??
    yt.find((v) => v.type === "Teaser") ??
    null
  );
}

/** TMDB serves at most 500 pages for list and search endpoints. */
export const MAX_PAGES = 500;

const IMG = "https://image.tmdb.org/t/p";

export const posterSrcSet = (path: string) => `${IMG}/w185${path} 185w, ${IMG}/w342${path} 342w, ${IMG}/w500${path} 500w`;
export const posterSrc = (path: string, size: "w185" | "w342" | "w500" = "w342") => `${IMG}/${size}${path}`;
/** Capped at 1280px: the original files run to several MB and look the same under the dark overlays. */
export type MovieImage = { file_path: string; width: number; height: number; vote_average: number; iso_639_1: string | null };
export type MovieImages = { id: number; backdrops: MovieImage[] };

export const backdropSrcSet = (path: string) => `${IMG}/w780${path} 780w, ${IMG}/w1280${path} 1280w`;
export const backdropSrc = (path: string, size: "w780" | "w1280" = "w1280") => `${IMG}/${size}${path}`;
export const profileSrc = (path: string, size: "w185" | "h632" = "w185") => `${IMG}/${size}${path}`;

export const year = (date: string | null | undefined) => (date ? date.slice(0, 4) : "");

export const rating = (value: number) => (value ? value.toFixed(1) : "–");

export function runtime(minutes: number | null) {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" });
export const longDate = (iso: string | null | undefined) => (iso ? dateFormat.format(new Date(iso)) : "");

const money = new Intl.NumberFormat("en", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
export const compactMoney = (n: number) => (n > 0 ? money.format(n) : "");

/** Only http(s) links from the API may become hrefs (never `javascript:` and the like). */
export function safeExternalUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** TMDB image paths look like "/abc123.jpg"; anything else is ignored. */
export const isImagePath = (value: unknown): value is string => typeof value === "string" && /^\/[\w.-]+\.(jpe?g|png|webp)$/i.test(value);
