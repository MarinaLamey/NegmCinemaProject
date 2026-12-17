import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";

/**
 * Turns a failed request into one plain sentence that says what went wrong,
 * so a misconfigured deployment explains itself instead of loading forever.
 */
export function describeApiError(error: FetchBaseQueryError | SerializedError | undefined): string {
  if (!error) return "The film data didn't load. Try again.";
  if ("status" in error) {
    const body = error.data as { error?: string; status_message?: string } | undefined;
    if (error.status === "FETCH_ERROR") return "The site couldn't reach its server. Check your connection, then try again.";
    if (error.status === "PARSING_ERROR") {
      // A non-JSON reply: usually the host's own 404 or error page, not our API.
      if (error.originalStatus === 404) return "The film data service isn't running on this deployment.";
      return "The film server sent back something unexpected. Try again in a moment.";
    }
    if (error.status === 404) return "The film data service isn't running on this deployment.";
    if (error.status === 401) return "TMDB rejected the API key. The site owner needs to update it.";
    if (error.status === 429) return "Too many requests to TMDB right now. Try again in a minute.";
    if (body?.error) return `${body.error}.`;
    if (body?.status_message) return body.status_message;
  }
  return "The film data didn't load. Try again.";
}
