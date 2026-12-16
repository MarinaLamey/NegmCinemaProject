import { useMemo, useState } from "react";
import { useGetReviewsQuery } from "../features/movies/tmdbApi";
import { isImagePath, longDate, reviewText, safeExternalUrl, type Review } from "../lib/tmdb";
import { ExternalLink, StarFill } from "./Icons";

const FIRST_SHOWN = 3;
const LONG = 600; // characters before a review is folded

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function ReviewItem({ review }: { review: Review }) {
  const [open, setOpen] = useState(false);
  const text = useMemo(() => reviewText(review.content), [review.content]);
  const name = review.author_details.name || review.author || review.author_details.username;
  const rating = review.author_details.rating;
  const avatar = isImagePath(review.author_details.avatar_path) ? `https://image.tmdb.org/t/p/w45${review.author_details.avatar_path}` : null;
  const long = text.length > LONG;
  const link = safeExternalUrl(review.url);
  const textId = `review-${review.id}`;

  return (
    <li className="max-w-3xl border-l-2 border-bulb/40 pl-5 sm:pl-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {avatar ? (
          <img src={avatar} alt="" loading="lazy" className="size-10 rounded-full object-cover ring-1 ring-screen/10" />
        ) : (
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-curtain font-marquee text-lg font-bold text-bulb-soft">
            {initials(name) || "?"}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-semibold leading-tight">{name}</p>
          <p className="text-sm text-projector">{longDate(review.created_at)}</p>
        </div>
        {rating ? (
          <p className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-bulb/10 px-3 py-1 text-sm font-bold tabular-nums text-bulb ring-1 ring-bulb/30">
            <StarFill className="size-3.5" />
            <span className="sr-only">Rated </span>
            {rating}
            <span className="font-normal text-bulb/70">/ 10</span>
          </p>
        ) : null}
      </div>

      <p id={textId} className={`mt-4 max-w-[70ch] whitespace-pre-line text-[16px] leading-relaxed text-screen/88 ${long && !open ? "line-clamp-5" : ""}`}>
        {text}
      </p>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
        {long ? (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={textId} className="font-semibold text-bulb hover:underline">
            {open ? "Show less" : "Read the full review"}
          </button>
        ) : null}
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-projector hover:text-screen">
            On TMDB
            <ExternalLink className="size-3.5" />
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** Real reviews written by TMDB users, newest first. */
export function Reviews({ movieId, title }: { movieId: number; title: string }) {
  const { data, isLoading, isError } = useGetReviewsQuery(movieId);
  const [showAll, setShowAll] = useState(false);
  const reviews = useMemo(() => (data ? data.results.toSorted((a, b) => b.created_at.localeCompare(a.created_at)) : []), [data]);
  const allOnTmdb = `https://www.themoviedb.org/movie/${movieId}/reviews`;

  if (isError) return null;

  return (
    <section aria-labelledby="reviews" className="defer-render mx-auto mt-16 max-w-[1400px] px-4 sm:mt-20 sm:px-6 lg:px-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews" className="font-marquee text-3xl font-extrabold leading-none tracking-wide sm:text-4xl">
            Reviews
          </h2>
          {data ? (
            <p className="mt-2 text-[15px] text-projector">
              {data.total_results === 0
                ? `No one has reviewed ${title} on TMDB yet.`
                : `${data.total_results.toLocaleString()} ${data.total_results === 1 ? "review" : "reviews"} by TMDB users.`}
            </p>
          ) : null}
        </div>
        <a
          href={allOnTmdb}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-bulb ring-1 ring-bulb/40 transition hover:bg-bulb/10"
        >
          {data?.total_results === 0 ? "Write the first review on TMDB" : "All reviews on TMDB"}
          <ExternalLink className="size-3.5" />
        </a>
      </div>

      {isLoading ? (
        <div className="space-y-6" role="status" aria-label="Loading reviews">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3 border-l-2 border-screen/10 pl-6">
              <div className="skeleton h-10 w-48 rounded-full" />
              <div className="skeleton h-20 w-full max-w-3xl rounded-xl" />
            </div>
          ))}
        </div>
      ) : reviews.length ? (
        <>
          <ul className="space-y-10">
            {(showAll ? reviews : reviews.slice(0, FIRST_SHOWN)).map((r) => (
              <ReviewItem key={r.id} review={r} />
            ))}
          </ul>
          {reviews.length > FIRST_SHOWN ? (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              aria-expanded={showAll}
              className="mt-10 h-11 rounded-full px-6 text-[15px] font-semibold ring-1 ring-screen/25 transition hover:ring-bulb/60"
            >
              {showAll ? "Show fewer reviews" : `Show all ${reviews.length} reviews`}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
