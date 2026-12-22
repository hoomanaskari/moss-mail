import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { reducedMotion } from "../../lib/reducedMotion";

interface Drag {
  id: string;
  from: number;
  /** Where the row lands if it's let go now. */
  target: number;
  /** Each row's place in the list, and the height they share. */
  tops: number[];
  height: number;
  /** How wide the lifted card is: just the row's grip, badge and text. */
  card: number;
  /** The pointer's distance from the top of the list when the drag began. */
  start: number;
  /** False until the pointer has moved enough to mean a drag and not a click. */
  lifted: boolean;
}

/** How far the pointer moves, in px, before the row lifts. */
const SLOP = 4;

/** Quick away from the hand, then a slow landing with a hint of give. */
const SETTLE: KeyframeAnimationOptions = { duration: 320, easing: "cubic-bezier(0.22, 1.12, 0.36, 1)" };

/**
 * Reordering a list of rows by dragging a grip, or a step at a time from the keyboard.
 * The dragged row follows the pointer, the others slide apart to make room, and every row
 * glides from wherever it was to its new place. Nothing is saved until the row is let go.
 *
 * `ref` goes on a positioned box around the rows (each `role="option"`, in the order of `ids`).
 * Inside a row, `[data-card]` is what the lifted card keeps and `[data-details]` is what it leaves out.
 */
export function useRowReorder(ids: string[], move: (id: string, step: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  // Pointer events can arrive faster than renders, so they read the drag from here.
  const live = useRef<Drag>(undefined);
  const [drag, setDrag] = useState<Drag>();
  const before = useRef<{ tops: number[]; ids: string[]; dropped?: Drag }>(undefined);

  const rows = () => Array.from(ref.current!.querySelectorAll<HTMLElement>('[role="option"]'));
  const listTop = () => ref.current!.getBoundingClientRect().top;
  /** Notes where the rows are on screen, mid-slide or not, for them to glide from after the next render. */
  const remember = (dropped?: Drag) => {
    const top = listTop();
    before.current = { tops: rows().map((row) => row.getBoundingClientRect().top - top), ids, dropped };
  };

  useLayoutEffect(() => {
    const was = before.current;
    before.current = undefined;
    if (!was || reducedMotion()) return;
    rows().forEach((row, i) => {
      const dy = was.tops[was.ids.indexOf(ids[i])] - row.offsetTop;
      const dropped = was.dropped?.id === ids[i] ? was.dropped : undefined;
      // The dropped row stays above the others until it lands.
      const zIndex = dropped ? 2 : 0;
      if (Math.abs(dy) >= 1) row.animate([{ transform: `translateY(${dy}px)`, zIndex }, { transform: "none", zIndex }], SETTLE);
      if (!dropped) return;
      row.animate([{ width: `${dropped.card}px` }, { width: "100%" }], { ...SETTLE, pseudoElement: "::before" });
      row.querySelector("[data-details]")!.animate([{ opacity: 0 }, { opacity: 1 }], SETTLE);
    });
  });

  const finish = (save: boolean) => {
    const d = live.current;
    live.current = undefined;
    if (!d?.lifted) return;
    remember(d);
    rows()[d.from].style.transform = "";
    if (save && d.target !== d.from) move(d.id, d.target - d.from);
    setDrag(undefined);
  };

  const grip = (id: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const all = rows();
      const from = ids.indexOf(id);
      const row = all[from];
      live.current = {
        id,
        from,
        target: from,
        tops: all.map((r) => r.offsetTop),
        height: row.offsetHeight,
        card: row.querySelector("[data-card]")!.getBoundingClientRect().right - row.getBoundingClientRect().left + 20,
        start: event.clientY - listTop(),
        lifted: false,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const d = live.current;
      if (!d) return;
      const { from, tops, height } = d;
      const y = event.clientY - listTop();
      if (!d.lifted && Math.abs(y - d.start) < SLOP) return;
      const by = Math.min(Math.max(y - d.start, tops[0] - tops[from]), tops[tops.length - 1] - tops[from]);
      // Straight to the element: the row keeps up with the pointer without a render per move.
      rows()[from].style.transform = `translateY(${by}px)`;
      // It has passed every row whose middle is now between it and where it came from.
      const passed = tops.filter((top, i) => (i < from ? y < top + height / 2 : i > from && y > top + height / 2)).length;
      const target = y < tops[from] ? from - passed : from + passed;
      if (d.lifted && target === d.target) return;
      live.current = { ...d, target, lifted: true };
      setDrag(live.current);
    },
    onPointerUp: () => finish(true),
    onPointerCancel: () => finish(false),
    onLostPointerCapture: () => finish(false),
  });

  /** Keeps the row at `i` out of the way of the dragged one, which gets its card's width. */
  const rowStyle = (i: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.from) return { "--card": `${drag.card}px` } as CSSProperties;
    const { from, target, tops } = drag;
    const to = i > from && i <= target ? i - 1 : i < from && i >= target ? i + 1 : i;
    return { transform: `translateY(${tops[to] - tops[i]}px)` };
  };

  return {
    ref,
    dragging: drag?.id,
    /** The middle of the gap the row will land in, from the top of the list. */
    landing: drag && drag.tops[drag.target] + drag.height / 2,
    grip,
    rowStyle,
    cancel: () => finish(false),
    /** Moves a row one place up or down, unless it's already at the end or a row is being dragged. */
    step: (id: string, by: 1 | -1) => {
      if (live.current || !ids[ids.indexOf(id) + by]) return;
      remember();
      move(id, by);
    },
  };
}
