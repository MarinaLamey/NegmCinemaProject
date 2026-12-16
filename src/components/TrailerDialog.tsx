import { useEffect, useRef } from "react";
import { Close } from "./Icons";

/**
 * Full trailer with YouTube's controls, in a native <dialog>:
 * focus moves in and back out, Escape and a click outside close it,
 * and the video unloads on close so sound stops.
 */
export function TrailerDialog({ videoKey, title, open, onClose }: { videoKey: string; title: string; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={`${title} trailer`}
      className="m-auto w-[min(1100px,94vw)] overflow-visible bg-transparent p-0 text-screen backdrop:bg-velvet/90 backdrop:backdrop-blur-sm"
    >
      <div className="relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-12 right-0 grid size-10 place-items-center rounded-full bg-screen/10 ring-1 ring-screen/25 hover:bg-screen/20"
          aria-label="Close trailer"
          autoFocus
        >
          <Close className="size-5" />
        </button>
        <div className="aspect-video overflow-hidden rounded-2xl bg-black shadow-2xl shadow-black ring-1 ring-bulb/30">
          {open ? (
            <iframe
              title={`${title} trailer`}
              src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&rel=0&iv_load_policy=3`}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="size-full border-0"
            />
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
