import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMail } from "../test/fakeMail";
import { personal, resetStore, thread, work } from "../test/fixtures";
import { loadSent, moveSentCursor, moveSentReading, openFromSent, openSent, readingSent, useSent, visibleSent } from "./sent";
import { useStore } from "./store";

const s = () => useStore.getState();
const t = () => useSent.getState();
const yours = () => [
  thread("x", { subject: "Proposal", doneAt: 5 }),
  thread("y", { subject: "Party", accountId: "personal" }),
  thread("z", { subject: "Budget" }),
];
const flush = () => act(async () => {});

beforeEach(() => {
  resetStore([thread("a"), thread("z", { subject: "Budget" })], [work, personal]);
  useSent.setState({ threads: yours(), cursorId: undefined });
});

describe("Sent", () => {
  it("opens on its first email and Esc goes back where you were", () => {
    openSent();
    expect(s().view).toBe("sent");
    expect(t().cursorId).toBe("x");
    act(() => s().leave());
    expect(s().view).toBe("inbox");
  });

  it("shows the account you are looking at", () => {
    act(() => s().setAccountFilter("personal"));
    openSent();
    expect(visibleSent(t().threads, s().accountFilter).map((x) => x.id)).toEqual(["y"]);
    expect(t().cursorId).toBe("y");
  });

  it("the cursor moves and stops at either end", () => {
    openSent();
    moveSentCursor(-1);
    expect(t().cursorId).toBe("x");
    moveSentCursor(1);
    moveSentCursor(1);
    moveSentCursor(1);
    expect(t().cursorId).toBe("z");
    useSent.setState({ threads: [] });
    moveSentCursor(1);
    expect(t().cursorId).toBeUndefined();
  });

  it("opens an email to read it, and Esc goes back to Sent", () => {
    openSent();
    openFromSent("x");
    expect(s()).toMatchObject({ view: "thread", openThreadId: "x" });
    expect(s().foundThreads.map((x) => x.id)).toEqual(["x"]);
    expect(readingSent()).toBe(true);
    act(() => s().back());
    expect(s().view).toBe("sent");
    expect(readingSent()).toBe(false);
    // One the inbox already holds isn't added again; nor is one found before.
    openFromSent("z");
    openFromSent("x");
    expect(s().foundThreads.map((x) => x.id)).toEqual(["x"]);
    openFromSent("nope");
    expect(s().openThreadId).toBe("x");
  });

  it("reading one from Sent, ↑/↓ open the next or previous email there", () => {
    openSent();
    openFromSent("x");
    moveSentReading(1);
    expect(s().openThreadId).toBe("y");
    moveSentReading(1);
    moveSentReading(1);
    expect(s().openThreadId).toBe("z");
    expect(t().cursorId).toBe("z");
    moveSentReading(-1);
    expect(s().openThreadId).toBe("y");
  });

  it("reading one the account you're looking at doesn't hold, ↑/↓ have nowhere to go", () => {
    useSent.setState({ threads: [thread("x")] });
    openSent();
    openFromSent("x");
    useStore.setState({ accountFilter: "personal" });
    moveSentReading(1);
    expect(s().openThreadId).toBe("x");
  });

  it("an email opened from anywhere else isn't read as Sent", () => {
    act(() => s().open("z"));
    expect(readingSent()).toBe(false);
  });

  describe("with real mail", () => {
    it("reads the list from the engine each time it opens, keeping the cursor where it can", async () => {
      const { backend } = fakeMail({ sentThreads: vi.fn(async () => yours().slice(1)) });
      useSent.setState({ threads: [], cursorId: undefined });
      openSent();
      await flush();
      expect(backend.sentThreads).toHaveBeenCalledTimes(1);
      expect(t()).toMatchObject({ cursorId: "y" });
      moveSentCursor(1);
      await act(() => loadSent());
      expect(t().cursorId).toBe("z");
      vi.mocked(backend.sentThreads).mockResolvedValueOnce(yours().slice(1, 2));
      await act(() => loadSent());
      expect(t().cursorId).toBe("y");
      openSent();
      await flush();
      expect(backend.sentThreads).toHaveBeenCalledTimes(4);
    });
  });
});
