import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { Alert } from "../components/Icons";

/** Last-resort screen if something throws while loading or rendering a route. */
export function RouteError() {
  const error = useRouteError();
  const title = isRouteErrorResponse(error) ? `Error ${error.status}` : "This page stopped working";

  return (
    <div role="alert" className="grid min-h-svh place-items-center bg-velvet px-4 text-center text-screen">
      <div className="max-w-md">
        <Alert className="mx-auto size-10 text-ember" />
        <h1 className="mt-4 font-marquee text-5xl font-extrabold tracking-wide">{title}</h1>
        <p className="mt-2 text-projector">Reload the page. If it happens again, go back to the home page.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-11 rounded-full bg-bulb px-6 text-[15px] font-bold text-velvet"
          >
            Reload
          </button>
          <Link to="/" className="inline-flex h-11 items-center rounded-full px-6 text-[15px] font-semibold ring-1 ring-screen/25">
            Home page
          </Link>
        </div>
      </div>
    </div>
  );
}
