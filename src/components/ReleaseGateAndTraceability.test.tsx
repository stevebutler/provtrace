import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App, GITHUB_NEW_ISSUE_URL } from "../App";
import { ReleaseGateView } from "./ReleaseGateView";
import { TraceabilityMatrixView } from "./TraceabilityMatrixView";

describe("Release Gate & Traceability Matrix Views (REQ-007)", () => {
  it("renders per-release gate status cards, filters findings, and jumps to the graph", () => {
    const onInspect = vi.fn();
    render(<ReleaseGateView convexConfigured={false} onInspectNode={onInspect} />);

    expect(screen.getByText("GATE PASS")).toBeInTheDocument();
    expect(screen.getByText("FAIL · 4")).toBeInTheDocument();
    expect(screen.getByText("FAIL · 2")).toBeInTheDocument();
    expect(screen.getByText("Active Findings (6)")).toBeInTheDocument();

    // Filter to clean release v1.0.0
    fireEvent.click(screen.getByRole("button", { name: /v1\.0\.0/i }));
    expect(screen.getByText(/Zero governance findings for v1\.0\.0/i)).toBeInTheDocument();

    // Filter to v1.0.1 and inspect first finding
    fireEvent.click(screen.getByRole("button", { name: /v1\.0\.1/i }));
    expect(screen.getByText("Active Findings (4)")).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole("button", { name: /Inspect in Graph/i });
    fireEvent.click(inspectButtons[0]);
    expect(onInspect).toHaveBeenCalledWith(expect.any(String), "1hop");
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

    const allBtn = screen.getByRole("button", { name: /ALL RELEASES/i });
    const v1Btn = screen.getByRole("button", { name: /v1\.0\.0/i });
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(v1Btn).toHaveAttribute("aria-pressed", "false");

    const findingsRegion = screen.getByRole("region", { name: /Active Findings/i });
    expect(findingsRegion).toHaveAttribute("tabindex", "0");
    expect(
      within(findingsRegion)
        .getAllByRole("columnheader")
        .every((th) => th.getAttribute("scope") === "col"),
    ).toBe(true);

    fireEvent.click(v1Btn);
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(v1Btn).toHaveAttribute("aria-pressed", "true");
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
