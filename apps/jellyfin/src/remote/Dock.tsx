import { useEffect, useState } from "react";
import { t } from "../shared/i18n";
import { nextStart, previousStart } from "../shared/lines";
import type { Line } from "../shared/schemas";
import type { Server } from "../shared/server";
import { playPause, seek, volume } from "./commands";
import { Icon } from "./Icon";
import type { Playing } from "./useScreens";

interface Props {
  server: Server;
  playing: Playing;
  lines: readonly Line[];
  order: (work: Promise<unknown>) => void;
}

const JUMP_MS = 10_000;

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const rest = `${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${rest}` : rest;
};

function useNow(now: () => number): number {
  const [ms, setMs] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setMs(now()), 500);
    return () => window.clearInterval(timer);
  }, [now]);
  return ms;
}

export function Dock({ server, playing, lines, order }: Props) {
  const { screen, paused, now, expect } = playing;
  const ms = useNow(now);
  const [dragged, setDragged] = useState<number | null>(null);
  const goTo = (positionMs: number) => {
    const target = Math.max(0, Math.min(positionMs, screen.durationMs));
    expect({ positionMs: target });
    order(seek(server, screen, target));
  };
  const toggle = () => {
    expect({ paused: !paused });
    order(playPause(server, screen, paused));
  };
  const shown = dragged ?? Math.min(ms, screen.durationMs);
  const drop = () => {
    if (dragged !== null) goTo(dragged);
    setDragged(null);
  };
  const back = () => goTo(lines.length ? previousStart(lines, now()) : now() - JUMP_MS);
  const next = () => goTo(nextStart(lines, now()) ?? now() + JUMP_MS);
  return (
    <fieldset className="dock" disabled={!screen.canControl}>
      <legend className="hidden">{t.remote}</legend>
      <input
        type="range"
        aria-label={t.position}
        aria-valuetext={clock(shown)}
        min={0}
        max={Math.max(1, screen.durationMs)}
        step={1000}
        value={shown}
        disabled={!screen.canSeek}
        onChange={(event) => setDragged(Number(event.target.value))}
        onPointerUp={drop}
        onKeyUp={drop}
        onBlur={drop}
      />
      <p className="times">
        <span>{clock(shown)}</span>
        <span>{clock(screen.durationMs)}</span>
      </p>
      <div className="transport">
        <button
          type="button"
          className="volume"
          aria-label={t.quieter}
          onClick={() => order(volume(server, screen, "VolumeDown"))}
        >
          <Icon name="quieter" />
        </button>
        <button type="button" aria-label={t.back} disabled={!screen.canSeek} onClick={back}>
          <Icon name="back" />
        </button>
        <button
          type="button"
          className="play"
          aria-label={paused ? t.play : t.pause}
          onClick={toggle}
        >
          <Icon name={paused ? "play" : "pause"} />
        </button>
        <button type="button" aria-label={t.next} disabled={!screen.canSeek} onClick={next}>
          <Icon name="next" />
        </button>
        <button
          type="button"
          className="volume"
          aria-label={t.louder}
          onClick={() => order(volume(server, screen, "VolumeUp"))}
        >
          <Icon name="louder" />
        </button>
      </div>
    </fieldset>
  );
}
