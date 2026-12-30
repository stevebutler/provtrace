import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReleaseCombobox, type ReleaseComboboxOption } from "./ReleaseCombobox";

function buildLargeCatalog(): ReleaseComboboxOption[] {
  return [
    {
      value: "all",
      label: "All Releases",
      badge: "50 releases",
      badgeTone: "neutral",
      meta: "3 findings",
    },
    ...Array.from({ length: 50 }, (_, index) => ({
      value: `v1.${index}.0`,
      label: `v1.${index}.0`,
      badge: index % 10 === 0 ? "FAIL · 1" : "GATE PASS",
      badgeTone: index % 10 === 0 ? ("fail" as const) : ("pass" as const),
      meta: index % 5 === 0 ? "rc" : "stable",
    })),
  ];
}

describe("ReleaseCombobox (Issue #52)", () => {
  const options = buildLargeCatalog();

  it("displays the selected label, opens all 51 options on focus, and exposes WAI-ARIA states", () => {
    render(<ReleaseCombobox label="Release" options={options} value="all" onChange={vi.fn()} />);

    const combobox = screen.getByRole("combobox", { name: "Release" });
    expect(combobox).toHaveValue("All Releases");
    expect(combobox).toHaveAttribute("aria-autocomplete", "list");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).not.toHaveAttribute("aria-controls");

    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", { name: "Release" });
    expect(combobox).toHaveAttribute("aria-controls", listbox.id);
    expect(within(listbox).getAllByRole("option")).toHaveLength(51);
    expect(within(listbox).getByRole("option", { name: /All Releases/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("filters across a large catalog by partial text and selects on Enter (respecting IME)", () => {
    const onChange = vi.fn();
    render(<ReleaseCombobox label="Release" options={options} value="all" onChange={onChange} />);

    const combobox = screen.getByRole("combobox", { name: "Release" });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "v1.42" } });

    const matches = screen.getAllByRole("option");
    expect(matches).toHaveLength(1);
    expect(matches[0]).toHaveTextContent("v1.42.0");

    // Do not select prematurely during IME composition.
    fireEvent.keyDown(combobox, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("v1.42.0");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });

  it("supports ArrowDown, ArrowUp, Home, End, and Escape without changing selection", () => {
    const onChange = vi.fn();
    render(
      <ReleaseCombobox label="Release" options={options} value="v1.2.0" onChange={onChange} />,
    );

    const combobox = screen.getByRole("combobox", { name: "Release" });
    fireEvent.focus(combobox);
    const opts = screen.getAllByRole("option");

    fireEvent.keyDown(combobox, { key: "Home" });
    expect(combobox).toHaveAttribute("aria-activedescendant", opts[0].id);

    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    expect(combobox).toHaveAttribute("aria-activedescendant", opts[1].id);

    fireEvent.keyDown(combobox, { key: "ArrowUp" });
    expect(combobox).toHaveAttribute("aria-activedescendant", opts[0].id);

    fireEvent.keyDown(combobox, { key: "End" });
    expect(combobox).toHaveAttribute("aria-activedescendant", opts[50].id);

    // Filter then press Escape to cancel and restore the active selection label.
    fireEvent.change(combobox, { target: { value: "does-not-exist" } });
    expect(screen.getByRole("status")).toHaveTextContent(/No releases match .*does-not-exist/i);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(combobox).not.toHaveAttribute("aria-controls");

    fireEvent.keyDown(combobox, { key: "Escape" });
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveValue("v1.2.0");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("selects an option via click (with blur-safe mouseDown) and dismisses on outside press", () => {
    const onChange = vi.fn();
    render(
      <div>
        <ReleaseCombobox label="Release" options={options} value="all" onChange={onChange} />
        <button type="button">Outside</button>
      </div>,
    );

    const combobox = screen.getByRole("combobox", { name: "Release" });
    const toggle = screen.getByRole("button", { name: "Toggle release options" });
    fireEvent.click(toggle);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    fireEvent.change(combobox, { target: { value: "v1.10 fail" } });
    const option = screen.getByRole("option", { name: /v1\.10\.0/i });
    const downEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    option.dispatchEvent(downEvent);
    expect(downEvent.defaultPrevented).toBe(true);
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith("v1.10.0");
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    // Reopen via keyboard ArrowDown and dismiss on outside pointerdown.
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    expect(combobox).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });
});
