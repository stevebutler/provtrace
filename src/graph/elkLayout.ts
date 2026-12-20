import type { Edge, Node } from "@xyflow/react";
import type { ELK as ElkInstance } from "elkjs/lib/elk.bundled.js";
import type { UnifiedProvEdge, UnifiedProvNode } from "./provGraphModel";

let elkPromise: Promise<ElkInstance> | null = null;

/** Lazily loads and caches the ELK layout engine so it stays out of the initial bundle. */
function getElkInstance(): Promise<ElkInstance> {
  if (!elkPromise) {
    elkPromise = import("elkjs/lib/elk.bundled.js")
      .then((mod) => new mod.default())
      .catch((err: unknown) => {
        elkPromise = null;
        throw err;
      });
  }
  return elkPromise;
}

export interface ProvNodeData extends Record<string, unknown> {
  prov: UnifiedProvNode;
  isSelected: boolean;
  isDimmed: boolean;
  isFocusRoot: boolean;
}

export interface ProvEdgeData extends Record<string, unknown> {
  prov: UnifiedProvEdge;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  onSelectEdge: (edgeId: string) => void;
}

export type ProvFlowNode = Node<ProvNodeData>;
export type ProvFlowEdge = Edge<ProvEdgeData>;

export function getNodeDimensions(node: UnifiedProvNode): { width: number; height: number } {
  if (node.kind === "agent") return { width: 196, height: 76 };
  if (node.kind === "activity") return { width: 236, height: 76 };
  return { width: 230, height: 72 };
}

/**
 * Computes a layered left-to-right orthogonal ELK layout for W3C PROV nodes so
 * edges route cleanly around nodes rather than behind them (REQ-006).
 */
export async function computeElkPositions(
  nodes: ReadonlyArray<UnifiedProvNode>,
  edges: ReadonlyArray<UnifiedProvEdge>,
): Promise<Map<string, { x: number; y: number }>> {
  const positions = new Map<string, { x: number; y: number }>();
  if (nodes.length === 0) return positions;

  // Invert direction for layout so upstream inputs (Requirements/Issues) sit on the left
  // and downstream outputs (Releases/Deployments) flow naturally left-to-right.
  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.spacing.nodeNode": "44",
      "elk.layered.spacing.nodeNodeBetweenLayers": "96",
      "elk.layered.spacing.edgeNodeBetweenLayers": "36",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "20",
      "elk.padding": "[top=24,left=24,bottom=24,right=24]",
    },
    children: nodes.map((n) => {
      const dims = getNodeDimensions(n);
      return {
        id: n.nodeId,
        width: dims.width,
        height: dims.height,
      };
    }),
    edges: edges.map((e) => ({
      id: e.edgeId,
      sources: [e.objectId],
      targets: [e.subjectId],
    })),
  };

  const elk = await getElkInstance();
  const laidOut = await elk.layout(graph);
  for (const child of laidOut.children ?? []) {
    positions.set(child.id, {
      x: Math.round(child.x ?? 0),
      y: Math.round(child.y ?? 0),
    });
  }

  return positions;
}
