import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProvenanceGraphView } from "../components/ProvenanceGraphView";
import type { UnifiedProvEdge, UnifiedProvNode } from "./provGraphModel";
import { ProvInspector } from "./ProvInspector";

const COMMIT_NODE: UnifiedProvNode = {
  nodeId: "activity:commit:c2b3c41",
  kind: "activity",
  subType: "CommitActivity",
  label: "c2b3c41: Implement core Ledger & category tests",
  source: "git-repo",
  attributes: { shortSha: "c2b3c41" },
  findings: [],
};

const REQ_NODE: UnifiedProvNode = {
  nodeId: "entity:req:REQ-001",
  kind: "entity",
  subType: "Requirement",
  label: "REQ-001: Exact Decimal Ledger Transactions",
  source: "asciidoc",
  attributes: { code: "REQ-001", documentPath: "docs/requirements.adoc" },
  findings: [],
};

const PR_NODE: UnifiedProvNode = {
  nodeId: "entity:pr:10",
  kind: "entity",
  subType: "PullRequest",
  label: "PR #10: Core ledger",
  source: "github-issues",
  attributes: { number: 10 },
  findings: [],
};

const DEPLOY_NODE: UnifiedProvNode = {
  nodeId: "activity:deploy:DEP-100",
  kind: "activity",
  subType: "DeploymentActivity",
  label: "DEP-100: Deploy v1.0.0 -> staging",
  source: "cloud-ops",
  attributes: {},
  findings: [],
};

const ENV_NODE: UnifiedProvNode = {
  nodeId: "entity:env:staging",
  kind: "entity",
  subType: "Environment",
  label: "staging",
  source: "cloud-ops",
  attributes: { tier: "staging" },
  findings: [],
};

function makeNodeMap(nodes: UnifiedProvNode[]): Map<string, UnifiedProvNode> {
  return new Map(nodes.map((n) => [n.nodeId, n]));
}

describe("ProvInspector Ontology Compact URIs (REQ-016)", () => {
  it("shows mapped compact URIs with full-IRI titles for CommitActivity and Requirement", () => {
    const allNodes = makeNodeMap([COMMIT_NODE, REQ_NODE]);
    const { rerender } = render(
      <ProvInspector
        selectedNode={COMMIT_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[]}
        focusMode="all"
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Node inspector" });
    expect(within(inspector).getByText("Ontology Types")).toBeInTheDocument();
    expect(within(inspector).getByText("pt:CommitActivity")).toHaveAttribute(
      "title",
      "https://stevebutler.github.io/provtrace/ns#CommitActivity",
    );
    expect(within(inspector).getByText("prov:Activity")).toHaveAttribute(
      "title",
      "http://www.w3.org/ns/prov#Activity",
    );
    expect(within(inspector).getByText("sdio:Commit")).toHaveAttribute(
      "title",
      "https://doi.org/10.5281/zenodo.21776319#Commit",
    );

    rerender(
      <ProvInspector
        selectedNode={REQ_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[]}
        focusMode="all"
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(within(inspector).getByText("pt:Requirement")).toBeInTheDocument();
    expect(within(inspector).getByText("prov:Entity")).toBeInTheDocument();
    expect(within(inspector).queryByText(/^sdio:/)).not.toBeInTheDocument();
  });

  it("shows derived domain properties in the Edge Inspector", () => {
    const allNodes = makeNodeMap([PR_NODE, COMMIT_NODE, DEPLOY_NODE, ENV_NODE]);
    const prCommitEdge: UnifiedProvEdge = {
      edgeId: "edge:1",
      relationType: "hadMember",
      subjectId: PR_NODE.nodeId,
      objectId: COMMIT_NODE.nodeId,
      attributes: {},
    };
    const deployEnvEdge: UnifiedProvEdge = {
      edgeId: "edge:2",
      relationType: "used",
      subjectId: DEPLOY_NODE.nodeId,
      objectId: ENV_NODE.nodeId,
      attributes: {},
    };

    const { rerender } = render(
      <ProvInspector
        selectedNode={null}
        selectedEdge={prCommitEdge}
        allNodes={allNodes}
        allEdges={[prCommitEdge, deployEnvEdge]}
        focusMode="all"
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Edge inspector" });
    expect(within(inspector).getByText("Mapped Terms")).toBeInTheDocument();
    expect(within(inspector).getByText("sdio:involvesCommit")).toHaveAttribute(
      "title",
      "https://doi.org/10.5281/zenodo.21776319#involvesCommit",
    );

    rerender(
      <ProvInspector
        selectedNode={null}
        selectedEdge={deployEnvEdge}
        allNodes={allNodes}
        allEdges={[prCommitEdge, deployEnvEdge]}
        focusMode="all"
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(within(inspector).getByText("sdio:deploysToEnvironment")).toBeInTheDocument();
  });
});

describe("ProvenanceGraphView RDF Export Controls (REQ-017)", () => {
  it("triggers in-browser JSON-LD and Turtle downloads and announces status", () => {
    const createObjectURL = vi.fn(() => "blob:mock-url");
    const revokeObjectURL = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      render(<ProvenanceGraphView convexConfigured={false} />);

      fireEvent.click(screen.getByRole("button", { name: "Export JSON-LD" }));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("status")).toHaveTextContent("pyledger-showcase-v1.0.1.jsonld");

      fireEvent.click(screen.getByRole("button", { name: "Export Turtle" }));
      expect(createObjectURL).toHaveBeenCalledTimes(2);
      expect(clickSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("status")).toHaveTextContent("pyledger-showcase-v1.0.1.ttl");
      expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });
});

describe("ProvInspector Lineage Focus Distinction (Issue #39)", () => {
  const allNodes = makeNodeMap([DEPLOY_NODE, REQ_NODE, ENV_NODE]);
  const deployEnvEdge: UnifiedProvEdge = {
    edgeId: "edge:deploy-env",
    relationType: "used",
    subjectId: DEPLOY_NODE.nodeId,
    objectId: ENV_NODE.nodeId,
    attributes: {},
  };

  it("marks Full Lineage pressed only when the focus root itself is selected", () => {
    render(
      <ProvInspector
        selectedNode={DEPLOY_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[deployEnvEdge]}
        focusMode="lineage"
        focusNode={DEPLOY_NODE}
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Node inspector" });
    expect(within(inspector).getByText("Full Lineage Focus")).toBeInTheDocument();
    expect(within(inspector).getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(inspector).getByRole("button", { name: "1-Hop" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("clears pressed state on non-root nodes and links back to the active focus root", () => {
    const onSelectNode = vi.fn();
    render(
      <ProvInspector
        selectedNode={REQ_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[deployEnvEdge]}
        focusMode="lineage"
        focusNode={DEPLOY_NODE}
        onSelectNode={onSelectNode}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Node inspector" });
    expect(within(inspector).getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(within(inspector).getByRole("button", { name: "1-Hop" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(within(inspector).getByText("Full Lineage focus:")).toBeInTheDocument();

    fireEvent.click(within(inspector).getByRole("button", { name: DEPLOY_NODE.label }));
    expect(onSelectNode).toHaveBeenCalledWith(DEPLOY_NODE.nodeId);
  });

  it("shows the active focus root link inside the Edge inspector", () => {
    const onSelectNode = vi.fn();
    render(
      <ProvInspector
        selectedNode={null}
        selectedEdge={deployEnvEdge}
        allNodes={allNodes}
        allEdges={[deployEnvEdge]}
        focusMode="lineage"
        focusNode={DEPLOY_NODE}
        onSelectNode={onSelectNode}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Edge inspector" });
    expect(within(inspector).getByText("Full Lineage focus:")).toBeInTheDocument();
    fireEvent.click(within(inspector).getByRole("button", { name: DEPLOY_NODE.label }));
    expect(onSelectNode).toHaveBeenCalledWith(DEPLOY_NODE.nodeId);
  });

  it("handles 1-Hop focus labels and missing focusNode safely", () => {
    const { rerender } = render(
      <ProvInspector
        selectedNode={DEPLOY_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[deployEnvEdge]}
        focusMode="1hop"
        focusNode={DEPLOY_NODE}
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    const inspector = screen.getByRole("complementary", { name: "Node inspector" });
    expect(within(inspector).getByText("1-Hop Focus")).toBeInTheDocument();
    expect(within(inspector).getByRole("button", { name: "1-Hop" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(inspector).getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    rerender(
      <ProvInspector
        selectedNode={REQ_NODE}
        selectedEdge={null}
        allNodes={allNodes}
        allEdges={[deployEnvEdge]}
        focusMode="1hop"
        focusNode={null}
        onSelectNode={vi.fn()}
        onSelectEdge={vi.fn()}
        onSetFocus={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(within(inspector).getByRole("button", { name: "1-Hop" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(within(inspector).queryByText("1-Hop focus:")).not.toBeInTheDocument();
  });
});
