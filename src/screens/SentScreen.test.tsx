import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { openSent, useSent } from "../state/sent";
import { useStore } from "../state/store";
import { personal, resetStore, thread, work } from "../test/fixtures";
import { changeWhatNoListShows, renderCounted } from "../test/renders";
import { SentScreen } from "./SentScreen";

const s = () => useStore.getState();
const now = Date.now();
const rows = () => screen.queryAllByRole("option");
const selected = () => rows().find((r) => r.getAttribute("aria-selected") === "true");

beforeEach(() => {
  resetStore([thread("a")], [work, personal]);
  useSent.setState({
    threads: [
      thread("x", { subject: "Proposal", lastMessageAt: now - 60_000 }),
      thread("y", { subject: "Party", accountId: "personal", lastMessageAt: now - 3 * 86_400_000 }),
      thread("z", { subject: "Budget", lastMessageAt: now - 30 * 86_400_000 }),
    ],
  });
  openSent();
});

describe("SentScreen", () => {
  it("lists the conversations you wrote in, newest first", () => {
    render(<SentScreen />);
    expect(screen.getByRole("heading", { name: "Sent" })).toBeInTheDocument();
    expect(screen.getByText(/Conversations you wrote in/)).toBeInTheDocument();
    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual(["Today", "Earlier this week", "Older"]);
    expect(selected()).toHaveTextContent("Proposal");
  });

  it("follows the account you are looking at", () => {
    act(() => s().setAccountFilter("personal"));
    act(() => openSent());
    render(<SentScreen />);
    expect(screen.getByRole("heading", { name: "Sent from Personal" })).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
  });

  it("the arrows move, ↵ and O open", async () => {
    const user = userEvent.setup();
    render(<SentScreen />);
    await user.keyboard("{ArrowDown}");
    expect(selected()).toHaveTextContent("Party");
    await user.keyboard("{ArrowUp}{Enter}");
    expect(s()).toMatchObject({ view: "thread", openThreadId: "x" });
    act(() => s().back());
    expect(s().view).toBe("sent");
    await user.keyboard("o");
    expect(s().openThreadId).toBe("x");
  });

  it("each row has Open; clicking a row opens it", async () => {
    const user = userEvent.setup();
    render(<SentScreen />);
    await user.click(within(selected()!).getByRole("button", { name: "↵Open" }));
    expect(s()).toMatchObject({ view: "thread", openThreadId: "x" });
    act(() => s().back());
    await user.click(rows()[1]);
    expect(s().openThreadId).toBe("y");
  });

  it("Esc and the top bar go back; / searches; C writes; ⌘ keys are left alone", async () => {
    const user = userEvent.setup();
    render(<SentScreen />);
    await user.keyboard("{Control>}o{/Control}q");
    expect(s().view).toBe("sent");
    await user.keyboard("{Escape}");
    expect(s().view).toBe("inbox");
    act(() => openSent());
    await user.click(screen.getByRole("button", { name: "EscBack" }));
    expect(s().view).toBe("inbox");
    act(() => openSent());
    await user.keyboard("/");
    expect(s().view).toBe("search");
    act(() => openSent());
    await user.keyboard("c");
    expect(s()).toMatchObject({ view: "compose", draft: { mode: "new" } });
  });

  it("says what belongs here when you haven't sent anything", async () => {
    useSent.setState({ threads: [], cursorId: undefined });
    const user = userEvent.setup();
    render(<SentScreen />);
    expect(screen.getByText("Nothing sent yet")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(s().view).toBe("sent");
    await user.click(within(screen.getByRole("status")).getByRole("button", { name: /Back/ }));
    expect(s().view).toBe("inbox");
  });

  it("says where older sent mail is when the list is full", () => {
    useSent.setState({ threads: Array.from({ length: 200 }, (_, i) => thread(`t${i}`)) });
    render(<SentScreen />);
    expect(screen.getByText(/Older sent emails are in your provider’s Sent folder/)).toBeInTheDocument();
  });
});

it("a store change it doesn't show doesn't redraw it", () => {
  const { renders } = renderCounted(<SentScreen />);
  changeWhatNoListShows();
  expect(renders).not.toHaveBeenCalled();
});
