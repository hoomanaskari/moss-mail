import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RecipientChip } from "./RecipientChip";

describe("RecipientChip", () => {
  it("shows the person and a remove button named after them", async () => {
    const onRemove = vi.fn();
    render(<RecipientChip name="Lena Vogt" email="lena@northwind.co" initials="LV" onRemove={onRemove} />);
    expect(screen.getByText("Lena Vogt")).toBeInTheDocument();
    expect(screen.getByText("LV")).toBeInTheDocument();
    expect(screen.queryByText("· outside")).toBeNull();
    const remove = screen.getByRole("button", { name: "Remove Lena Vogt" });
    expect(remove.querySelector("svg")).toHaveAttribute("stroke", "var(--ink-3)");
    await userEvent.click(remove);
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("keeps the address selectable if copying fails and closes on focus leaving", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    render(<RecipientChip name="Ines" email="ines@example.org" initials="I" />);
    await user.tab();
    await user.keyboard("{Enter}{Tab}{Tab}{Enter}");
    expect(await screen.findByText("Select and copy manually")).toBeVisible();
    expect(screen.getByText("ines@example.org")).toBeVisible();
    await user.tab();
    await user.tab();
    expect(screen.queryByText("ines@example.org")).toBeNull();
    write.mockRestore();
  });

  it("marks someone outside your organisation", () => {
    render(<RecipientChip name="Ines" email="ines@example.org" initials="I" external />);
    expect(screen.getByText("· outside")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Ines" }).querySelector("svg")).toHaveAttribute(
      "stroke",
      "var(--due)",
    );
  });
});
