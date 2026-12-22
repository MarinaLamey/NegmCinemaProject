import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Server-side proxy to the TMDB API.
 *
 * The browser calls `/api/tmdb?path=movie/popular&page=2`; this handler adds the
 * secret key and forwards the request, so the key never reaches the client bundle.
 * Runs as a Vercel Function in production and as Vite middleware in development
 * (see vite.config.ts), so both environments behave the same.
 *
 * Hardening:
 * - only GET, only the endpoints the app uses (no open proxy)
 * - every forwarded query parameter is checked against a strict pattern
 * - upstream errors are passed through as status codes, never with our key
 */
const ALLOWED_PATHS = [
  /^movie\/(popular|now_playing|upcoming|top_rated)$/,
  /^trending\/movie\/(day|week)$/,
  /^search\/movie$/,
  /^discover\/movie$/,
  /^genre\/movie\/list$/,
  /^movie\/\d{1,9}$/,
  /^movie\/\d{1,9}\/(credits|videos|recommendations|reviews|images)$/,
  /^person\/\d{1,9}$/,
  /^person\/\d{1,9}\/movie_credits$/,
];

/** Parameters we forward, each with the only values it may take. */
const PARAM_RULES: Record<string, RegExp> = {
  page: /^([1-9]\d{0,2})$/, // 1–999 (TMDB caps at 500)
  query: /^[^\u0000-\u001f]{1,100}$/, // printable, at most 100 characters
  language: /^[a-z]{2}-[A-Z]{2}$/,
  region: /^[A-Z]{2}$/,
  with_genres: /^\d{1,6}(,\d{1,6}){0,4}$/,
  primary_release_year: /^(18|19|20)\d{2}$/,
  sort_by: /^(popularity|vote_average|primary_release_date|revenue)\.(asc|desc)$/,
  "vote_average.gte": /^(10|\d(\.\d)?)$/,
  "vote_count.gte": /^\d{1,5}$/,
  include_image_language: /^(null|[a-z]{2})(,(null|[a-z]{2})){0,2}$/,
};

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }

  const url = new URL(req.url ?? "/", "http://localhost");
  const path = (url.searchParams.get("path") ?? "").replace(/^\/+/, "");
  if (!ALLOWED_PATHS.some((re) => re.test(path))) {
    return send(res, 400, { error: "Unsupported TMDB path" });
  }

  const key = process.env.TMDB_API_KEY;
  if (!key) return send(res, 500, { error: "The server is missing its TMDB key" });

  const upstream = new URL(`https://api.themoviedb.org/3/${path}`);
  for (const [name, rule] of Object.entries(PARAM_RULES)) {
    const value = url.searchParams.get(name);
    if (value === null) continue;
    if (!rule.test(value)) return send(res, 400, { error: `Invalid value for ${name}` });
    upstream.searchParams.set(name, value);
  }
  if (!upstream.searchParams.has("language")) upstream.searchParams.set("language", "en-US");
  upstream.searchParams.set("include_adult", "false");

  // Accept either a v3 API key or a v4 read access token (a long JWT).
  const headers: Record<string, string> = { Accept: "application/json" };
  if (key.length > 64) headers.Authorization = `Bearer ${key}`;
  else upstream.searchParams.set("api_key", key);

  try {
    const response = await fetch(upstream, { headers, signal: AbortSignal.timeout(8000) });
    const body = await response.text();
    res.statusCode = response.status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (response.ok) {
      // Let the CDN cache TMDB responses for a while; the data changes slowly.
      res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
    }
    res.end(body);
  } catch {
    send(res, 502, { error: "TMDB did not respond. Try again in a moment." });
  }
}
