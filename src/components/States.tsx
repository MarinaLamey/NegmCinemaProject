import type { ReactNode } from "react";
import { Alert } from "./Icons";

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="grid size-16 place-items-center rounded-2xl bg-curtain/40 text-bulb ring-1 ring-bulb/25">{icon}</div>
      <h2 className="mt-6 font-marquee text-4xl font-extrabold tracking-wide">{title}</h2>
      {children}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="grid size-16 place-items-center rounded-2xl bg-ember/10 text-ember ring-1 ring-ember/40">
        <Alert className="size-7" />
      </div>
      <h2 className="mt-6 font-marquee text-4xl font-extrabold tracking-wide">Films didn't load</h2>
      <p className="mt-2 text-projector">{message ?? "The connection to the film database dropped. Check your internet, then try again."}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 h-11 rounded-full bg-bulb px-6 text-[15px] font-semibold text-velvet transition hover:bg-bulb-soft active:scale-[0.97]"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** Page title in marquee type, with optional supporting line and actions. */
export function PageHeader({ title, sub, children, id }: { title: string; sub?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div>
        <h1 id={id} className="scroll-mt-28 font-marquee text-5xl font-extrabold leading-[0.9] tracking-wide text-balance sm:text-7xl">
          {title}
        </h1>
        {sub ? <p className="mt-3 text-projector">{sub}</p> : null}
      </div>
      {children}
    </header>
  );
}

export const pageShell = "mx-auto max-w-[1400px] px-4 pt-8 sm:px-6 sm:pt-12 lg:px-10";
