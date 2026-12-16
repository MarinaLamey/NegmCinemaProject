import { useEffect, useRef, useState } from "react";

const ORIGIN = "https://www.youtube-nocookie.com";
/** Trailers open on dark studio logos and rating cards; start a few seconds in. */
const START_SECONDS = 12;

type Props = {
  videoKey: string;
  muted: boolean;
  paused: boolean;
  /** Called once the trailer is actually playing, so the controls can appear. */
  onPlaying: () => void;
};

/**
 * A YouTube trailer used as a background video: muted, looping, no controls,
 * cropped to cover the hero like `object-fit: cover`.
 * It stays invisible until YouTube reports it is playing, so if autoplay is
 * blocked or the video fails, the backdrop image underneath simply stays.
 * Sound and pause are driven from our own buttons through the IFrame API.
 */
export function HeroVideo({ videoKey, muted, paused, onPlaying }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [visible, setVisible] = useState(false);
  const latest = useRef({ muted, paused, onPlaying });

  const command = (func: string) =>
    ref.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), ORIGIN);

  useEffect(() => {
    latest.current = { muted, paused, onPlaying };
    if (!visible) return; // the player applies these once it starts
    command(muted ? "mute" : "unMute");
    command(paused ? "pauseVideo" : "playVideo");
  }, [muted, paused, onPlaying, visible]);

  // Listen for the player's state: 1 is playing, 0 is ended.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== ref.current?.contentWindow) return;
      let data: { info?: { playerState?: number } } | null = null;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const state = data?.info?.playerState;
      if (state === 0) {
        // Loop by hand: YouTube's own loop needs a playlist, which adds prev/next buttons.
        ref.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "seekTo", args: [START_SECONDS, true] }), ORIGIN);
        command("playVideo");
      }
      if (state === 1 && !visible && !timer) {
        // Give YouTube time to clear its start-up overlay before showing the video.
        timer = setTimeout(() => {
          setVisible(true);
          latest.current.onPlaying();
        }, 1800);
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [visible]);

  const params = new URLSearchParams({
    autoplay: "1",
    start: String(START_SECONDS),
    mute: "1", // browsers only autoplay muted video; our sound button unmutes
    controls: "0",
    playsinline: "1",
    rel: "0",
    iv_load_policy: "3",
    disablekb: "1",
    enablejsapi: "1",
    origin: window.location.origin,
  });

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden [container-type:size]" aria-hidden="true">
      <iframe
        ref={ref}
        title="Trailer"
        tabIndex={-1}
        src={`${ORIGIN}/embed/${videoKey}?${params}`}
        allow="autoplay; encrypted-media"
        onLoad={() =>
          // Ask the player to post its state to us.
          ref.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: videoKey, channel: "widget" }), ORIGIN)
        }
        className={`absolute left-1/2 top-1/2 h-[max(56.25cqw,100cqh)] w-[max(100cqw,177.78cqh)] -translate-x-1/2 -translate-y-1/2 scale-[1.18] border-0 transition-opacity duration-1000 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
