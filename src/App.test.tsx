import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";

describe("ProvTrace App Shell (REQ-008)", () => {
  beforeEach(() => {
    window.location.hash = "";
  });

  it("renders header and defaults to the Provenance Graph tab", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "ProvTrace" })).toBeInTheDocument();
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
});
