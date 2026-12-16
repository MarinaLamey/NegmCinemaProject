import { Link } from "react-router";
import { Film } from "../components/Icons";
import { EmptyState, pageShell } from "../components/States";

export function NotFoundPage({ title = "This page isn't showing" }: { title?: string }) {
  return (
    <div className={pageShell}>
      <title>{`${title} · NegmCinema`}</title>
      <EmptyState icon={<Film className="size-7" />} title={title}>
        <p className="mt-2 text-projector">The link may be old, or the address has a typo.</p>
        <Link
          to="/"
          className="mt-6 inline-flex h-11 items-center rounded-full bg-bulb px-6 text-[15px] font-bold text-velvet transition hover:bg-bulb-soft"
        >
          Go to the home page
        </Link>
      </EmptyState>
    </div>
  );
}
