import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { gmailDemoAccount } from "../../data/demo";
import { useSync } from "../../services/live";
import { useStore } from "../../state/store";
import { resetDemoStore, work } from "../../test/fixtures";
import { fakeMail } from "../../test/fakeMail";
import { AccountsSection } from "./AccountsSection";

const s = () => useStore.getState();
const ids = () => s().accounts.map((a) => a.id);
const editing = () => screen.getByRole("region", { name: /^Editing/ });

/** How far each element is moved down from its place, in px. */
const shifts = (els: HTMLElement[]) => els.map((el) => Number(/translateY\((.+)px\)/.exec(el.style.transform)?.[1] ?? 0));

/** The rows that were animated into place, and where each one started. */
const slides = (animate: MockInstance<Element["animate"]>) =>
  animate.mock.calls
    .map(([frames], i) => [animate.mock.contexts[i], (frames as Keyframe[])[0].transform] as const)
    .filter(([, from]) => from);

/** jsdom has no layout: stack the rows 70px apart, each 68px tall. Set `y` to scroll the page up by that much. */
function layOutRows() {
  const scroll = { y: 0 };
  const top = (el: Element) => (el.getAttribute("role") === "option" ? Array.from(el.parentElement!.children).indexOf(el) * 70 : 0);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) { return top(this); });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(68);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(0, top(this) + shifts([this as HTMLElement])[0] - scroll.y, 500, 68);
  });
  return scroll;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  resetDemoStore();
  s().addAccount(gmailDemoAccount);
  s().openSettings("accounts");
});

describe("Accounts settings", () => {
  it("drags across several rows in either direction, saving only on release", () => {
    const { backend } = fakeMail();
    layOutRows();
    render(<AccountsSection />);
    const [a, b, c, d] = ids();
    const last = screen.getAllByRole("option")[3];
    const grip = within(last).getByTitle("Drag to reorder");
    fireEvent.pointerDown(grip, { button: 0, clientY: 244 });
    fireEvent.pointerMove(grip, { clientY: 20 });
    expect(backend.reorderAccounts).not.toHaveBeenCalled();
    fireEvent.pointerUp(grip, { clientY: 20 });
    expect(ids()).toEqual([d, a, b, c]);
    expect(editing()).toHaveAccessibleName("Editing Gmail");
    expect(last).toHaveTextContent("Ctrl+1");
    expect(backend.reorderAccounts).toHaveBeenCalledWith(ids());
    fireEvent.pointerDown(grip, { button: 0, clientY: 34 });
    fireEvent.pointerMove(grip, { clientY: 300 });
    fireEvent.pointerUp(grip, { clientY: 300 });
    expect(ids()).toEqual([a, b, c, d]);
    expect(backend.reorderAccounts).toHaveBeenCalledTimes(2);
  });

  it("carries the row with the pointer, makes room for it and marks the landing place with one line", () => {
    layOutRows();
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    const grip = within(rows[1]).getByTitle("Drag to reorder");
    expect(screen.queryByTestId("landing-line")).not.toBeInTheDocument();
    fireEvent.pointerDown(grip, { button: 0, clientY: 104 });
    expect(shifts(rows)).toEqual([0, 0, 0, 0]);
    // Down past the third row: it slides up into the space the second one left.
    fireEvent.pointerMove(grip, { clientY: 180 });
    expect(shifts(rows)).toEqual([0, 76, -70, 0]);
    expect(shifts(screen.getAllByTestId("landing-line"))).toEqual([140 + 34]);
    // Back up past the first: the third returns and the first slides down.
    fireEvent.pointerMove(grip, { clientY: 30 });
    expect(shifts(rows)).toEqual([70, -70, 0, 0]);
    expect(shifts(screen.getAllByTestId("landing-line"))).toEqual([34]);
    // It never leaves the list.
    fireEvent.pointerMove(grip, { clientY: 900 });
    expect(shifts(rows)).toEqual([0, 140, -70, -70]);
    fireEvent.pointerUp(grip);
    expect(screen.queryByTestId("landing-line")).not.toBeInTheDocument();
    expect(shifts(screen.getAllByRole("option"))).toEqual([0, 0, 0, 0]);
  });

  it("a click on the grip only selects the row: it lifts once the pointer has moved a little", () => {
    layOutRows();
    const animate = vi.spyOn(Element.prototype, "animate");
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    const grip = within(rows[1]).getByTitle("Drag to reorder");
    fireEvent.pointerDown(grip, { button: 0, clientY: 104 });
    fireEvent.pointerMove(grip, { clientY: 106 });
    expect(shifts(rows)).toEqual([0, 0, 0, 0]);
    expect(screen.queryByTestId("landing-line")).not.toBeInTheDocument();
    fireEvent.pointerUp(grip);
    expect(animate).not.toHaveBeenCalled();
    expect(editing()).toHaveAccessibleName("Editing Personal");
    // Once lifted it follows closely, even back to where it began, with the line in its own place.
    fireEvent.pointerDown(grip, { button: 0, clientY: 104 });
    fireEvent.pointerMove(grip, { clientY: 110 });
    fireEvent.pointerMove(grip, { clientY: 105 });
    expect(shifts(rows)).toEqual([0, 1, 0, 0]);
    expect(shifts(screen.getAllByTestId("landing-line"))).toEqual([70 + 34]);
  });

  it("keeps the row under the pointer when the page scrolls during a drag", () => {
    const scroll = layOutRows();
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    const grip = within(rows[0]).getByTitle("Drag to reorder");
    fireEvent.pointerDown(grip, { button: 0, clientY: 34 });
    scroll.y = 100;
    fireEvent.pointerMove(grip, { clientY: 34 });
    expect(shifts(rows)).toEqual([100, -70, 0, 0]);
  });

  it("settles the dropped row from where it was let go, and slides rows moved with the keyboard", async () => {
    layOutRows();
    const animate = vi.spyOn(Element.prototype, "animate");
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    const grip = within(rows[0]).getByTitle("Drag to reorder");
    fireEvent.pointerDown(grip, { button: 0, clientY: 34 });
    fireEvent.pointerMove(grip, { clientY: 114 });
    fireEvent.pointerUp(grip);
    // Let go 80px down; its new place is 70px down. The others already made room, so they stay still.
    expect(slides(animate)).toEqual([[rows[0], "translateY(10px)"]]);
    animate.mockClear();
    await userEvent.setup().keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(ids()[0]).toBe("work");
    expect(slides(animate)).toEqual([[rows[0], "translateY(70px)"], [rows[1], "translateY(-70px)"]]);
    animate.mockClear();
    // Already first: nothing moves.
    await userEvent.setup().keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(animate).not.toHaveBeenCalled();
  });

  it("puts rows straight in place when the Mac asks for less motion", async () => {
    layOutRows();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const animate = vi.spyOn(Element.prototype, "animate");
    render(<AccountsSection />);
    await userEvent.setup().keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(ids()[1]).toBe("work");
    expect(animate).not.toHaveBeenCalled();
  });

  it("Esc drops the row back where it was, and stays in Settings", async () => {
    const { backend } = fakeMail();
    layOutRows();
    render(<AccountsSection />);
    const user = userEvent.setup();
    const before = ids();
    const rows = screen.getAllByRole("option");
    const grip = within(rows[0]).getByTitle("Drag to reorder");
    fireEvent.pointerDown(grip, { button: 0, clientY: 34 });
    fireEvent.pointerMove(grip, { clientY: 200 });
    // The order can't change under a row being dragged.
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await user.keyboard("{Escape}");
    expect(shifts(rows)).toEqual([0, 0, 0, 0]);
    expect(screen.queryByTestId("landing-line")).not.toBeInTheDocument();
    fireEvent.pointerMove(grip, { clientY: 200 });
    fireEvent.pointerUp(grip);
    expect(ids()).toEqual(before);
    expect(s().view).toBe("settings");
    expect(backend.reorderAccounts).not.toHaveBeenCalled();
  });

  it("ignores secondary clicks, cancelled drags and drops in place", () => {
    const { backend } = fakeMail();
    render(<AccountsSection />);
    const grip = screen.getAllByTitle("Drag to reorder")[0];
    fireEvent.pointerDown(grip, { button: 2 });
    fireEvent.pointerMove(grip, { clientY: 100 });
    fireEvent.pointerUp(grip);
    fireEvent.pointerDown(grip, { button: 0 });
    fireEvent.pointerMove(grip, { clientY: 100 });
    fireEvent.pointerCancel(grip);
    fireEvent.pointerUp(grip);
    fireEvent.pointerDown(grip, { button: 0 });
    fireEvent.pointerMove(grip, { clientY: 100 });
    fireEvent.lostPointerCapture(grip);
    fireEvent.pointerUp(grip);
    fireEvent.pointerDown(grip, { button: 0 });
    fireEvent.pointerUp(grip);
    expect(backend.reorderAccounts).not.toHaveBeenCalled();
  });

  it("lists the accounts in order with their key, how they connect and whether they are signed in", () => {
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    expect(rows.map((r) => within(r).getByText(/^(Work|Personal|Studio|Gmail)$/).textContent)).toEqual([
      "Work",
      "Personal",
      "Studio",
      "Gmail",
    ]);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(rows[0]).toHaveTextContent("Microsoft 365");
    expect(rows[0]).toHaveTextContent("Up to date");
    expect(rows[0]).toHaveTextContent("Ctrl+1");
    expect(rows[3]).toHaveTextContent("Signed out");
  });

  it("shows a name or address in full on hover, for when a narrow window cuts it short", () => {
    render(<AccountsSection />);
    const row = screen.getAllByRole("option")[1];
    expect(within(row).getByText("Personal")).toHaveAttribute("title", "Personal");
    expect(within(row).getByText("maya.ross@fastmail.com")).toHaveAttribute("title", "maya.ross@fastmail.com");
  });

  it("an account that can't sync says so instead of “Up to date”", () => {
    useSync.setState({ problems: { work: { problem: "offline", message: "no network" }, personal: { problem: "server", message: "refused" } } });
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    expect(rows[0]).toHaveTextContent("Offline");
    expect(rows[1]).toHaveTextContent("Not syncing");
    expect(rows[2]).toHaveTextContent("Up to date");
  });

  it("“Sign in again”, ⌘N and the Add account button open Add account", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(s().view).toBe("add-account");
    s().leave();
    await user.keyboard("{Meta>}n{/Meta}");
    expect(s().view).toBe("add-account");
    s().leave();
    await user.click(screen.getByRole("button", { name: /Add account/ }));
    expect(s().view).toBe("add-account");
  });

  it("↓ and ↑ move between accounts (J and K do nothing), and clicking one edits it", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.keyboard("jJkK");
    expect(editing()).toHaveAccessibleName("Editing Work");
    await user.keyboard("{ArrowDown}");
    expect(editing()).toHaveAccessibleName("Editing Personal");
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(editing()).toHaveAccessibleName("Editing Work");
    await user.click(screen.getByText("Studio"));
    expect(editing()).toHaveAccessibleName("Editing Studio");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(editing()).toHaveAccessibleName("Editing Gmail");
  });

  it("renames an account, and its letter follows the new name", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    const name = screen.getByLabelText("Name");
    await user.clear(name);
    expect(s().accounts[0]).toMatchObject({ name: "", letter: "W" });
    await user.type(name, "job");
    expect(s().accounts[0]).toMatchObject({ name: "job", letter: "J" });
    // Typing in the field doesn't move between accounts.
    expect(editing()).toHaveAccessibleName("Editing job");
  });

  it("changes the colour with ← →, the Change key or a swatch", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.keyboard("{ArrowRight}");
    expect(s().accounts[0].color).toBe("personal");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(s().accounts[0].color).toBe("olive");
    await user.click(screen.getByRole("button", { name: /Change/ }));
    expect(s().accounts[0].color).toBe("work");
    await user.click(screen.getByRole("radio", { name: "Violet" }));
    expect(s().accounts[0].color).toBe("violet");
  });

  it("reorders with ⌥↑ ⌥↓ or the Move buttons", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(ids()).toEqual(["personal", "work", "studio", "gmail"]);
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(ids()).toEqual(["work", "personal", "studio", "gmail"]);
    await user.click(screen.getByRole("button", { name: /Move down/ }));
    await user.click(screen.getByRole("button", { name: /Move down/ }));
    expect(ids()).toEqual(["personal", "studio", "work", "gmail"]);
    await user.click(screen.getByRole("button", { name: /Move up/ }));
    expect(ids()).toEqual(["personal", "work", "studio", "gmail"]);
    // Other ⌥ keys do nothing.
    await user.keyboard("{Alt>}j{/Alt}");
    expect(editing()).toHaveAccessibleName("Editing Work");
  });

  it("asks once before removing, and Esc changes its mind without closing Settings", async () => {
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.keyboard("{Meta>}{Backspace}{/Meta}");
    expect(screen.getByRole("button", { name: /Yes, remove Work/ })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(s().view).toBe("settings");
    expect(screen.getByRole("button", { name: /Remove account…/ })).toBeInTheDocument();
    expect(screen.getByText("Local draft recovery copies remain on this Mac. Review or discard them in Drafts.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Remove account…/ }));
    await user.click(screen.getByRole("button", { name: /Yes, remove Work/ }));
    expect(ids()).toEqual(["personal", "studio", "gmail"]);
    expect(editing()).toHaveAccessibleName("Editing Personal");
  });

  it("warns that removing a Resend account deletes the only copy of its mail", async () => {
    const resend = { ...work, id: "re", name: "Studio mail", connection: { provider: "resend" as const, summary: "Resend · 2 domains" } };
    useStore.setState({ accounts: [work, resend] });
    const user = userEvent.setup();
    render(<AccountsSection />);
    expect(screen.getByText(/Nothing changes on the server/)).toBeInTheDocument();
    await user.click(screen.getByText("Studio mail"));
    expect(
      screen.getByText(
        "Deletes this account’s mail from this Mac, then removes its API key from the Keychain. Moss will show a reminder if credential cleanup has to wait. Resend deletes received mail after 30 days, so older mail is only here: it’s gone for good.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Remove account…/ }));
    await user.click(screen.getByRole("button", { name: /Yes, delete Studio mail for good/ }));
    expect(ids()).toEqual(["work"]);
  });

  it("after removing the last one, edits the one above; with none left there is nothing to edit", async () => {
    useStore.setState({ accounts: [work, gmailDemoAccount] });
    const user = userEvent.setup();
    render(<AccountsSection />);
    await user.keyboard("{ArrowDown}{Meta>}{Backspace}{Backspace}{/Meta}");
    expect(editing()).toHaveAccessibleName("Editing Work");
    await user.keyboard("{Meta>}{Backspace}{Backspace}{/Meta}");
    expect(ids()).toEqual([]);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    // With no account left, Moss goes back to Add account. Keys with nothing to act on are ignored.
    expect(s().view).toBe("add-account");
    await user.keyboard("{ArrowDown}{ArrowRight}{Meta>}{Backspace}{/Meta}");
    expect(s().view).toBe("add-account");
  });

  it("names an account without connection details plainly, and numbers only the first nine", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...work, id: `a${i}`, name: `A${i}`, connection: undefined }));
    useStore.setState({ accounts: many });
    render(<AccountsSection />);
    const rows = screen.getAllByRole("option");
    expect(rows[0]).toHaveTextContent("Email account");
    expect(rows[9].querySelector("kbd")).toBeNull();
  });
});

it("keeps the selected account while removal is pending or refused, then retries", async () => {
  let reject!: (error: Error) => void;
  const { backend } = fakeMail({ removeAccount: vi.fn().mockImplementationOnce(() => new Promise<void>((_, fail) => { reject = fail; })).mockResolvedValue({ pending: false }) });
  const user = userEvent.setup();
  render(<AccountsSection />);
  await user.click(screen.getByRole("button", { name: /Remove account/ }));
  await user.click(screen.getByRole("button", { name: /Yes, remove Work/ }));
  expect(editing()).toHaveAccessibleName("Editing Work");
  expect(screen.getByRole("button", { name: /Removing/ })).toBeDisabled();
  await user.keyboard("{Meta>}{Backspace}{/Meta}");
  expect(backend.removeAccount).toHaveBeenCalledOnce();
  await act(async () => reject(new Error("Resolve pending server changes first.")));
  expect(screen.getByRole("alert")).toHaveTextContent("Resolve pending server changes first.");
  expect(editing()).toHaveAccessibleName("Editing Work");
  await user.click(screen.getByRole("button", { name: /Yes, remove Work/ }));
  expect(ids()).not.toContain("work");
  expect(editing()).toHaveAccessibleName("Editing Personal");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("a completed removal does not change another account's selection or confirmation", async () => {
  let finish!: () => void;
  fakeMail({ removeAccount: vi.fn(() => new Promise<{ pending: boolean }>(resolve => { finish = () => resolve({ pending: false }); })) });
  const user = userEvent.setup();
  render(<AccountsSection />);
  await user.click(screen.getByRole("button", { name: /Remove account/ }));
  await user.click(screen.getByRole("button", { name: /Yes, remove Work/ }));
  await user.click(screen.getByText("Studio"));
  await user.click(screen.getByRole("button", { name: /Remove account/ }));
  await act(async () => finish());
  expect(editing()).toHaveAccessibleName("Editing Studio");
  expect(screen.getByRole("button", { name: /Yes,.*Studio/ })).toBeEnabled();
});

it("asks again before losing server changes, then removes the account with them", async () => {
  const lost = { kind: "unsentServerChanges", count: 2, message: "2 changes haven't reached the server and will be lost." };
  const { backend } = fakeMail({ removeAccount: vi.fn().mockRejectedValueOnce(lost).mockResolvedValue({ pending: false }) });
  const user = userEvent.setup();
  render(<AccountsSection />);
  await user.click(screen.getByRole("button", { name: /Remove account/ }));
  await user.click(screen.getByRole("button", { name: /Yes, remove Work/ }));
  expect(screen.getByRole("alert")).toHaveTextContent("2 changes haven't reached the server and will be lost.");
  expect(screen.getByRole("alert")).toHaveTextContent("Your mail server keeps your mail as it was.");
  await user.click(screen.getByRole("button", { name: /Remove Work and lose them/ }));
  expect(backend.removeAccount).toHaveBeenLastCalledWith("work", 2);
  expect(ids()).not.toContain("work");
});
