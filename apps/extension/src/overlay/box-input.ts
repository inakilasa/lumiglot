// Mouse, touch and keyboard for the box: move, resize, back to the usual place. Everything the
// box handles stops there, so the player behind never sees those clicks; everything else is left alone.
import type { BoxView } from "./box";
import { movedBox, type Rect, resizedBox } from "./placement";

export interface InputHost {
  /** The box now, in window pixels, and the area it may use. null = nothing to move. */
  current(): { box: Rect; bounds: Rect; video: Rect } | null;
  /** Show the box at `rect` right away (during a drag). */
  preview(rect: Rect): void;
  /** The user let go or pressed a key: remember this place. */
  commit(rect: Rect): void;
  reset(): void;
}

const DRAG_THRESHOLD_PX = 4;
const STEP_FRACTION = 0.01;
const BIG_STEP_FRACTION = 0.05;

const stopPlayerSeeing = (event: Event) => event.stopPropagation();

function arrowDelta(key: string): { x: number; y: number } | null {
  if (key === "ArrowLeft") return { x: -1, y: 0 };
  if (key === "ArrowRight") return { x: 1, y: 0 };
  if (key === "ArrowUp") return { x: 0, y: -1 };
  if (key === "ArrowDown") return { x: 0, y: 1 };
  return null;
}

type Bind = <E extends Event>(
  target: EventTarget,
  type: string,
  handler: (event: E) => void,
) => void;

/** Pointer drag on the box body (edge = null: move) or on an edge handle (resize). */
function bindDrag(
  bind: Bind,
  view: BoxView,
  host: InputHost,
  target: HTMLElement,
  edge: "left" | "right" | null,
) {
  bind<PointerEvent>(target, "pointerdown", (event) => {
    if (!event.isTrusted || event.button !== 0) return;
    event.stopPropagation();
    const start = host.current();
    if (!start || event.target instanceof HTMLButtonElement) return;
    target.setPointerCapture(event.pointerId);
    const origin = { x: event.clientX, y: event.clientY };
    let latest = start.box;
    let moving = edge !== null;
    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - origin.x;
      const dy = move.clientY - origin.y;
      if (!moving && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      moving = true;
      view.setDragging(true);
      latest = edge
        ? resizedBox(start.box, edge, dx, start.bounds)
        : movedBox(start.box, dx, dy, start.bounds);
      host.preview(latest);
    };
    const onUp = () => {
      for (const type of ["pointermove", "pointerup", "pointercancel"]) {
        target.removeEventListener(type, type === "pointermove" ? (onMove as EventListener) : onUp);
      }
      view.setDragging(false);
      if (moving) host.commit(latest);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  });
}

export function bindBoxInput(view: BoxView, host: InputHost): () => void {
  const disposers: Array<() => void> = [];
  const bind: Bind = (target, type, handler) => {
    const listener = (event: Event) => handler(event as never);
    target.addEventListener(type, listener);
    disposers.push(() => target.removeEventListener(type, listener));
  };
  // Pointer, mouse, click and context events on the box are the box's, not the player's.
  for (const type of [
    "pointerdown",
    "pointerup",
    "click",
    "dblclick",
    "mousedown",
    "mouseup",
    "contextmenu",
    "wheel",
    "touchstart",
    "touchend",
  ]) {
    bind(view.element, type, stopPlayerSeeing);
  }
  bindDrag(bind, view, host, view.element, null);
  bindDrag(bind, view, host, view.leftEdge, "left");
  bindDrag(bind, view, host, view.rightEdge, "right");
  bind(view.resetButton, "click", (event: Event) => {
    if (event.isTrusted) host.reset();
  });
  bind<KeyboardEvent>(view.element, "keydown", (event) => keyboard(event, host));
  bind(view.element, "keydown", stopPlayerSeeingIfOurs);
  bind(view.element, "keyup", stopPlayerSeeingIfOurs);
  return () => {
    for (const dispose of disposers) dispose();
  };
}

const OURS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "Shift", "Alt"]);
function stopPlayerSeeingIfOurs(event: Event): void {
  if (event instanceof KeyboardEvent && OURS.has(event.key)) event.stopPropagation();
}

function keyboard(event: KeyboardEvent, host: InputHost): void {
  if (!event.isTrusted) return;
  if (event.target instanceof HTMLButtonElement && event.key !== "Home") return;
  if (event.ctrlKey || event.metaKey) return;
  if (event.key === "Home") {
    event.preventDefault();
    event.stopPropagation();
    host.reset();
    return;
  }
  const delta = arrowDelta(event.key);
  const state = host.current();
  if (!delta || !state) return;
  event.preventDefault();
  event.stopPropagation();
  const step = state.video.width * (event.shiftKey ? BIG_STEP_FRACTION : STEP_FRACTION);
  if (event.altKey && delta.x !== 0) {
    // Alt + Right makes the box wider, Alt + Left narrower, from the right edge.
    host.commit(resizedBox(state.box, "right", delta.x * step, state.bounds));
    return;
  }
  host.commit(movedBox(state.box, delta.x * step, delta.y * step, state.bounds));
}
