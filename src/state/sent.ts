/**
 * Sent: the conversations you wrote in, newest first, done or not. Reached from ⌘K. Opening
 * one reads it as any email; ↑/↓ there go through Sent.
 */
import { create } from "zustand";
import { sentThreads as demoSent } from "../data/demo";
import type { Thread } from "../data/types";
import { isTauri } from "../lib/platform";
import { mail, quietly } from "../services/mail";
import { currentMail, goTo, useStore } from "./store";

interface SentState {
  threads: Thread[];
  cursorId?: string;
}

/** The desktop app reads the real list each time Sent opens; the browser shows the demo's. */
export const useSent = create<SentState>()(() => ({ threads: isTauri ? [] : demoSent }));

/** Sent for the account you are looking at. */
export function visibleSent(threads: Thread[], accountFilter: string) {
  return threads.filter((t) => accountFilter === "all" || t.accountId === accountFilter);
}

const visible = () => visibleSent(useSent.getState().threads, useStore.getState().accountFilter);

/** Reading an email you opened from Sent, so ↑/↓ go through Sent. */
export function readingSent() {
  const s = useStore.getState();
  return s.view === "thread" && s.history.at(-1) === "sent" && useSent.getState().threads.some((t) => t.id === s.openThreadId);
}

/** From ⌘K: what you sent. */
export function openSent() {
  useStore.setState(goTo(useStore.getState(), "sent"));
  useSent.setState({ cursorId: visible()[0]?.id });
  if (mail().live) quietly(loadSent());
}

/** Real mail: reads Sent from the engine, keeping the cursor where it can. */
export async function loadSent() {
  return currentMail("sent", () => mail().sentThreads(), (threads) => {
    useSent.setState((t) => {
      const list = visibleSent(threads, useStore.getState().accountFilter);
      return { threads, cursorId: list.some((x) => x.id === t.cursorId) ? t.cursorId : list[0]?.id };
    });
  });
}

export function moveSentCursor(step: 1 | -1) {
  const list = visible();
  const i = Math.max(0, list.findIndex((t) => t.id === useSent.getState().cursorId));
  useSent.setState({ cursorId: list[Math.min(list.length - 1, Math.max(0, i + step))]?.id });
}

/** Opens an email you wrote in to read it; Esc goes back to Sent. */
export function openFromSent(id: string) {
  const thread = useSent.getState().threads.find((t) => t.id === id);
  if (!thread) return;
  // Mail no list holds (only you wrote, or it's done) opens like a search result.
  useStore.setState((s) => (s.threads.some((t) => t.id === id) || s.foundThreads.some((t) => t.id === id) ? {} : { foundThreads: [...s.foundThreads, thread] }));
  useSent.setState({ cursorId: id });
  useStore.getState().open(id);
}

/** Reading an email from Sent, ↑/↓ open the next or previous one there. */
export function moveSentReading(step: 1 | -1) {
  const list = visible();
  const i = list.findIndex((t) => t.id === useStore.getState().openThreadId);
  const next = list[Math.min(list.length - 1, Math.max(0, i + step))];
  if (next) openFromSent(next.id);
}
