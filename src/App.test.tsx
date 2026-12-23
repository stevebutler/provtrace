import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App, GITHUB_NEW_ISSUE_URL } from "./App";

describe("ProvTrace App Shell (REQ-008)", () => {
  beforeEach(() => {
    window.location.hash = "";
  });

  it("renders header and defaults to the Provenance Graph tab", () => {
    render(<App />);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("heading", { name: "ProvTrace" })).toBeInTheDocument();
    expect(
      within(header).getByText("W3C PROV Provenance & Risk-Based Governance"),
    ).toBeInTheDocument();
    expect(within(header).getByText("Public Showcase · Read-Only")).toBeInTheDocument();
    expect(header.querySelector("svg")).not.toBeNull();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Provenance Graph",
      "Release Gate",
      "Rules",
      "Traceability Matrix",
    ]);
    const feedbackLink = within(header).getByRole("link", { name: /Feedback \(GitHub Issue\)/i });
    expect(feedbackLink).toHaveAttribute("href", GITHUB_NEW_ISSUE_URL);
    expect(feedbackLink).toHaveAttribute("target", "_blank");
    expect(feedbackLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("tab", { name: "Provenance Graph" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel", { name: "Provenance Graph" })).toBeInTheDocument();
  });

  it("switches views via tab click and updates hash navigation for GitHub Pages", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("tab", { name: "Release Gate" }));
    expect(window.location.hash).toBe("#/gate");
    expect(screen.getByRole("tabpanel", { name: "Release Gate" })).toBeInTheDocument();
  });

  it("initializes the active tab from the URL hash", () => {
    window.location.hash = "#/traceability";
    render(<App />);
    expect(screen.getByRole("tab", { name: "Traceability Matrix" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("navigates to the Rules tab on click", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("tab", { name: "Rules" }));
    expect(window.location.hash).toBe("#/rules");
    expect(screen.getByRole("tabpanel", { name: "Rules" })).toBeInTheDocument();
    expect(screen.getByText("Governance Rules Studio")).toBeInTheDocument();
  });

  it("initializes on the Rules tab from #/rules", () => {
    window.location.hash = "#/rules";
    render(<App />);
    expect(screen.getByRole("tab", { name: "Rules" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Governance Rules Studio")).toBeInTheDocument();
  });

  it("jumps from What-If preview Inspect in Graph button on #/rules to #/graph", () => {
    window.location.hash = "#/rules";
    render(<App />);

    const preview = screen.getByRole("region", { name: "Live What-If Impact Preview" });
    const inspectBtn = within(preview).getByRole("button", { name: "Inspect in Graph →" });
    fireEvent.click(inspectBtn);

    expect(window.location.hash).toBe("#/graph");
    expect(screen.getByRole("tabpanel", { name: "Provenance Graph" })).toBeInTheDocument();
  });

  it("falls back to Provenance Graph for legacy #/feedback hash and keeps GitHub issue link visible", () => {
    window.location.hash = "#/feedback";
    render(<App />);
    expect(screen.getByRole("tab", { name: "Provenance Graph" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("link", { name: /Feedback \(GitHub Issue\)/i })).toHaveAttribute(
      "href",
      GITHUB_NEW_ISSUE_URL,
    );
  });
});
