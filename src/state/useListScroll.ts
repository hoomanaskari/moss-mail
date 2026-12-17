import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { useStore, type View } from "./store";

/** Kept above the keyed screens, private to this window. */
export const ListPositions = createContext<Map<View, number> | null>(null);

export function useListPosition(view: View) {
  const positions = useContext(ListPositions);
  const listRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (!positions) return;
    const list = listRef.current!;
    const top = positions.get(view);
    restored.current = top !== undefined;
    if (top !== undefined) list.scrollTop = top;
    positions.delete(view);
    return () => {
      // Layout cleanup runs before React detaches the old scroll container.
      const next = useStore.getState();
      if (view === "inbox" || next.history.includes(view) || (next.view === "compose" && next.composedFrom?.view === view)) {
        positions.set(view, list.scrollTop);
      }
    };
  }, [positions, view]);
  return { listRef, restored };
}

export function useListScroll(view: View, cursorId?: string) {
  const { listRef, restored } = useListPosition(view);
  const selectedRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!restored.current) selectedRef.current?.scrollIntoView({ block: "nearest" });
    restored.current = false;
  }, [cursorId, restored]);
  return { listRef, selectedRef };
}
