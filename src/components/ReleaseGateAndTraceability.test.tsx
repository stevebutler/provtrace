import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App, GITHUB_NEW_ISSUE_URL } from "../App";
import { ReleaseGateView } from "./ReleaseGateView";
import { TraceabilityMatrixView } from "./TraceabilityMatrixView";

describe("Release Gate & Traceability Matrix Views (REQ-007)", () => {
  it("filters findings via the searchable Release combobox and jumps to the graph", () => {
    const onInspect = vi.fn();
    render(<ReleaseGateView convexConfigured={false} onInspectNode={onInspect} />);

    expect(screen.getByText("3 Releases Audited")).toBeInTheDocument();
    expect(screen.getByText("1 passing")).toBeInTheDocument();
    expect(screen.getByText("2 failing")).toBeInTheDocument();
    expect(screen.getByText("Active Findings (6)")).toBeInTheDocument();

    const combobox = screen.getByRole("combobox", { name: "Release" });
    expect(combobox).toHaveValue("All Releases");

    // Filter to clean release v1.0.0 via click
    fireEvent.focus(combobox);
    fireEvent.click(screen.getByRole("option", { name: /v1\.0\.0/i }));
    expect(combobox).toHaveValue("v1.0.0");
    expect(screen.getByText("GATE PASS")).toBeInTheDocument();
    expect(screen.getByText(/Zero governance findings for v1\.0\.0/i)).toBeInTheDocument();

    // Filter to v1.0.1 via autocomplete typing + Enter
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "1.0.1" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(combobox).toHaveValue("v1.0.1");
    expect(screen.getByText("FAIL · 4")).toBeInTheDocument();
    expect(screen.getByText("Active Findings (4)")).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole("button", { name: /Inspect in Graph/i });
    fireEvent.click(inspectButtons[0]);
    expect(onInspect).toHaveBeenCalledWith(expect.any(String), "1hop");

    // Reset back to All Releases
    fireEvent.click(screen.getByRole("button", { name: "Show all releases" }));
    expect(combobox).toHaveValue("All Releases");
    expect(screen.getByText("Active Findings (6)")).toBeInTheDocument();
  });

  it("renders Requirements Traceability Matrix with compliance badges and Full Lineage jump", () => {
    const onInspect = vi.fn();
    render(<TraceabilityMatrixView convexConfigured={false} onInspectNode={onInspect} />);

    expect(screen.getByText("1 / 4 compliant")).toBeInTheDocument();
    expect(screen.getByText("Compliant")).toBeInTheDocument();

    const rows = screen.getAllByRole("row");
    const req4Row = rows.find((r) => r.textContent?.includes("REQ-004"));
    expect(req4Row).toBeDefined();
    expect(within(req4Row!).getByText("GOV-002")).toBeInTheDocument();

    fireEvent.click(within(req4Row!).getByRole("button", { name: /Trace in Graph/i }));
    expect(onInspect).toHaveBeenCalledWith("entity:req:REQ-004", "lineage");
  });

  it("navigates from Release Gate finding straight into the Provenance Graph tab", () => {
    window.location.hash = "#/gate";
    render(<App convexConfigured={false} />);

    const inspectButtons = screen.getAllByRole("button", { name: /Inspect in Graph/i });
    fireEvent.click(inspectButtons[0]);

    expect(window.location.hash).toBe("#/graph");
    expect(screen.getByRole("tab", { name: "Provenance Graph" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("exposes accessible release filter states, keyboard-scrollable tables, and GitHub issue link (REQ-005, REQ-015)", () => {
    const onInspect = vi.fn();
    const { unmount } = render(
      <ReleaseGateView convexConfigured={false} onInspectNode={onInspect} />,
    );

    const combobox = screen.getByRole("combobox", { name: "Release" });
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveValue("All Releases");

    const findingsRegion = screen.getByRole("region", { name: /Active Findings/i });
    expect(findingsRegion).toHaveAttribute("tabindex", "0");
    expect(
      within(findingsRegion)
        .getAllByRole("columnheader")
        .every((th) => th.getAttribute("scope") === "col"),
    ).toBe(true);

    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("option", { name: /v1\.0\.0/i }));
    expect(combobox).toHaveValue("v1.0.0");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    unmount();

    const { unmount: unmountMatrix } = render(
      <TraceabilityMatrixView convexConfigured={false} onInspectNode={onInspect} />,
    );
    const matrixRegion = screen.getByRole("region", { name: /Requirements Traceability Matrix/i });
    expect(matrixRegion).toHaveAttribute("tabindex", "0");
    expect(
      within(matrixRegion)
        .getAllByRole("columnheader")
        .every((th) => th.getAttribute("scope") === "col"),
    ).toBe(true);
    unmountMatrix();

    window.location.hash = "#/gate";
    const { unmount: unmountGateApp } = render(<App convexConfigured={false} />);
    expect(screen.getByRole("link", { name: /Feedback \(GitHub Issue\)/i })).toHaveAttribute(
      "href",
      GITHUB_NEW_ISSUE_URL,
    );
    unmountGateApp();

    window.location.hash = "#/traceability";
    render(<App convexConfigured={false} />);
    expect(screen.getByRole("link", { name: /Feedback \(GitHub Issue\)/i })).toHaveAttribute(
      "href",
      GITHUB_NEW_ISSUE_URL,
    );
  });
});
