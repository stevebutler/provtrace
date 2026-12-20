import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RuleBuilderView } from "./RuleBuilderView";

describe("Visual 5-Block Rule Builder View (REQ-009, REQ-012)", () => {
  it("lists all six default rules in read-only mode and hides Admin persistence buttons", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    const catalog = screen.getByRole("complementary", { name: "Rule catalog" });
    for (const code of ["GOV-001", "GOV-002", "GOV-003", "GOV-004", "GOV-005", "GOV-006"]) {
      expect(within(catalog).getByText(code)).toBeInTheDocument();
    }

    expect(screen.getByText(/Read-only showcase mode/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create Rule" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Rule" })).not.toBeInTheDocument();
  });

  it("switches to GOV-004 and syncs followDelegation edits between sentence and JSON DSL", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    const catalog = screen.getByRole("complementary", { name: "Rule catalog" });
    fireEvent.click(within(catalog).getByRole("button", { name: /GOV-004/i }));

    expect(
      screen.getByText(/following actedOnBehalfOf delegations/i),
    ).toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox", { name: /actedOnBehalfOf/i });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(
      screen.getByText(/without following actedOnBehalfOf delegations/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "JSON DSL" }));
    const jsonPre = screen.getByLabelText("Rule JSON DSL");
    expect(jsonPre.textContent).toContain('"followDelegation": false');
  });

  it("creates a blank GOV-007 draft and supports adding/removing filters and checks", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    fireEvent.click(screen.getByRole("button", { name: "+ New Rule" }));
    expect(screen.getByDisplayValue("GOV-007")).toBeInTheDocument();
    expect(screen.getByText("Unsaved draft")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Filter/i }));
    expect(screen.getByLabelText("target filter 1 field")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove target filter 1" }));
    expect(screen.queryByLabelText("target filter 1 field")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Check Block/i }));
    expect(screen.getByLabelText("Check 2 kind")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove check 2" }));
    expect(screen.queryByLabelText("Check 2 kind")).not.toBeInTheDocument();
  });

  it("opens and closes the native Rule History dialog drawer", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Rule History" }));
    const heading = screen.getByRole("heading", { name: "Rule Revision History" });
    const dialog = heading.closest("dialog");
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText(/Static preview mode/i)).toBeInTheDocument();

    fireEvent.click(within(dialog!).getByRole("button", { name: "Close" }));
    expect(dialog).not.toHaveAttribute("open");
  });

  it("preserves commas and spaces while typing in filter values (in list & multi-word scalar)", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    fireEvent.click(screen.getByRole("button", { name: "+ New Rule" }));
    fireEvent.click(screen.getByRole("button", { name: /\+ Add Filter/i }));

    const valueInput = screen.getByLabelText("target filter 1 value");
    fireEvent.change(valueInput, { target: { value: "in progress" } });
    expect(valueInput).toHaveValue("in progress");

    const opSelect = screen.getByLabelText("target filter 1 operator");
    fireEvent.change(opSelect, { target: { value: "in" } });
    fireEvent.change(valueInput, { target: { value: "open, " } });
    expect(valueInput).toHaveValue("open, ");
    fireEvent.change(valueInput, { target: { value: "open, merged" } });
    expect(valueInput).toHaveValue("open, merged");

    fireEvent.click(screen.getByRole("button", { name: "JSON DSL" }));
    expect(screen.getByLabelText("Rule JSON DSL").textContent).toContain('"open"');
    expect(screen.getByLabelText("Rule JSON DSL").textContent).toContain('"merged"');
  });

  it("switches check kinds, matchMode, and shows inline validation error on invalid draft", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    fireEvent.change(screen.getByLabelText("Check match mode"), { target: { value: "any" } });
    fireEvent.change(screen.getByLabelText("Check 1 kind"), {
      target: { value: "temporal_order" },
    });
    expect(screen.getByText(/ended before the target started/i)).toBeInTheDocument();

    const nameInput = screen.getByLabelText("Rule Name");
    fireEvent.change(nameInput, { target: { value: "   " } });
    expect(screen.getByText("Needs Fix")).toBeInTheDocument();
    expect(screen.getByText("Rule name cannot be empty.")).toBeInTheDocument();
  });

  it("toggles Rule History drawer scope buttons with aria-pressed", () => {
    render(<RuleBuilderView convexConfigured={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Rule History" }));
    const heading = screen.getByRole("heading", { name: "Rule Revision History" });
    const dialog = heading.closest("dialog")!;
    const allBtn = within(dialog).getByRole("button", { name: "All Rules" });
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  });
});
