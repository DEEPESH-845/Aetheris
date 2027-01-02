"use client";

import { useEffect, useState } from "react";
import { ArrowCounterClockwise, Pause, Play } from "@phosphor-icons/react";
import { formatTime } from "@/lib/format";
import { replayDelay } from "@/lib/replay";
import { Button } from "@/components/ui/button";

type Timed = { ts: Date | string | number };
const time = (e: Timed) => new Date(e.ts).getTime();

/** Steps through recorded events. `at` is how many are shown, or null for all of them, including new ones. */
export function useReplay(events: Timed[], listRef: React.RefObject<HTMLElement | null>) {
  const [at, setAt] = useState<number | null>(null);
  const [wantsPlay, setPlaying] = useState(false);
  const playing = wantsPlay && at !== null && at < events.length;
  const delay = playing ? (at === 0 ? 200 : replayDelay(time(events[at - 1]), time(events[at]))) : 0;

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => setAt((n) => (n === null ? n : n + 1)), delay);
    return () => clearTimeout(id);
  }, [playing, at, delay]);

  // Newest event in view, without moving the page.
  useEffect(() => {
    const list = listRef.current;
    if (at !== null && list) list.scrollTop = list.scrollHeight;
  }, [at, listRef]);

  return {
    at,
    playing,
    toggle() {
      if (!playing && (at === null || at >= events.length)) setAt(0);
      setPlaying(!playing);
    },
    seek(n: number) {
      setPlaying(false);
      setAt(n);
    },
    showAll() {
      setPlaying(false);
      setAt(null);
    },
  };
}

export function ReplayControls({ replay, events }: { replay: ReturnType<typeof useReplay>; events: Timed[] }) {
  if (events.length < 2) return null;
  const at = replay.at ?? events.length;
  const now = at > 0 ? formatTime(time(events[at - 1])) : "Start";
  return (
    <div className="flex items-center gap-3 border-b px-4 py-2">
      <Button variant="secondary" size="sm" className="w-22" onClick={replay.toggle}>
        {replay.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {replay.playing ? "Pause" : at < events.length ? "Resume" : "Replay"}
      </Button>
      <input
        type="range"
        min={0}
        max={events.length}
        value={at}
        onChange={(e) => replay.seek(Number(e.target.value))}
        aria-label="Position in the session"
        aria-valuetext={`${at} of ${events.length} events, ${now}`}
        className="h-6 min-w-0 flex-1 cursor-pointer accent-accent"
      />
      <span className="w-16 text-right font-mono text-xs text-ink-muted tabular-nums">{now}</span>
      {replay.at !== null && (
        <Button variant="ghost" size="icon-sm" aria-label="Stop the replay and show everything" onClick={replay.showAll}>
          <ArrowCounterClockwise />
        </Button>
      )}
    </div>
  );
}
