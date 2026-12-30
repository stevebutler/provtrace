import type { Edge, Node } from "@xyflow/react";
import type { ELK as ElkInstance } from "elkjs/lib/elk.bundled.js";
import type { ProvRelationType } from "../../convex/lib/provTypes";
import type { GraphFocusMode, UnifiedProvEdge, UnifiedProvNode } from "./provGraphModel";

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

export interface ElkPoint {
  x: number;
  y: number;
}

export interface ElkLayoutResult {
  positions: Map<string, ElkPoint>;
  edgeRoutes: Map<string, ElkPoint[]>;
}

export interface ProvNodeData extends Record<string, unknown> {
  prov: UnifiedProvNode;
  isSelected: boolean;
  isDimmed: boolean;
  isFocusRoot: boolean;
  focusRootMode: Exclude<GraphFocusMode, "all"> | null;
}

export interface ProvEdgeData extends Record<string, unknown> {
  prov: UnifiedProvEdge;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  waypoints?: ReadonlyArray<ElkPoint>;
  showLabelByDefault: boolean;
  onSelectEdge: (edgeId: string) => void;
}

export type ProvFlowNode = Node<ProvNodeData>;
export type ProvFlowEdge = Edge<ProvEdgeData>;

export function getNodeDimensions(node: UnifiedProvNode): { width: number; height: number } {
  const extraFindingHeight = node.findings.length > 0 ? 32 : 0;
  if (node.kind === "agent") return { width: 208, height: 84 + extraFindingHeight };
  if (node.kind === "activity") return { width: 244, height: 84 + extraFindingHeight };
  return { width: 236, height: 84 + extraFindingHeight };
}

/** Keeps invalidating activities (e.g., PullRequestReview) to the right of the entity they close. */
export function isForwardChronologicalRelation(relationType: ProvRelationType): boolean {
  return relationType === "wasInvalidatedBy";
}

/**
 * Computes a chronological left-to-right orthogonal ELK layout along with
 * obstacle-avoiding edge waypoints oriented from subjectId to objectId (REQ-014).
 */
export async function computeElkLayout(
  nodes: ReadonlyArray<UnifiedProvNode>,
  edges: ReadonlyArray<UnifiedProvEdge>,
): Promise<ElkLayoutResult> {
  const positions = new Map<string, ElkPoint>();
  const edgeRoutes = new Map<string, ElkPoint[]>();
  if (nodes.length === 0) return { positions, edgeRoutes };

  const edgeById = new Map<string, UnifiedProvEdge>(edges.map((e) => [e.edgeId, e]));

  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.spacing.nodeNode": "68",
      "elk.layered.spacing.nodeNodeBetweenLayers": "148",
      "elk.layered.spacing.edgeNodeBetweenLayers": "44",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "28",
      "elk.spacing.edgeNode": "36",
      "elk.spacing.edgeEdge": "24",
      "elk.padding": "[top=32,left=32,bottom=32,right=32]",
    },
    children: nodes.map((n) => {
      const dims = getNodeDimensions(n);
      return {
        id: n.nodeId,
        width: dims.width,
        height: dims.height,
      };
    }),
    edges: edges.map((e) => {
      const forward = isForwardChronologicalRelation(e.relationType);
      return {
        id: e.edgeId,
        sources: [forward ? e.subjectId : e.objectId],
        targets: [forward ? e.objectId : e.subjectId],
      };
    }),
  };

  const elk = await getElkInstance();
  const laidOut = await elk.layout(graph);

  for (const child of laidOut.children ?? []) {
    positions.set(child.id, {
      x: Math.round(child.x ?? 0),
      y: Math.round(child.y ?? 0),
    });
  }

  const laidOutEdges = (laidOut.edges ?? []) as ReadonlyArray<{
    id: string;
    sections?: ReadonlyArray<{
      startPoint: ElkPoint;
      bendPoints?: ReadonlyArray<ElkPoint>;
      endPoint: ElkPoint;
    }>;
  }>;

  for (const laidEdge of laidOutEdges) {
    const section = laidEdge.sections?.[0];
    if (!section) continue;
    const rawPoints: ElkPoint[] = [
      section.startPoint,
      ...(section.bendPoints ?? []),
      section.endPoint,
    ].map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));

    if (rawPoints.length < 2) continue;

    const orig = edgeById.get(laidEdge.id);
    const ordered =
      orig && isForwardChronologicalRelation(orig.relationType)
        ? rawPoints
        : [...rawPoints].reverse();
    edgeRoutes.set(laidEdge.id, ordered);
  }

  return { positions, edgeRoutes };
}

/** Returns ELK node positions for callers that only need coordinates (REQ-006). */
export async function computeElkPositions(
  nodes: ReadonlyArray<UnifiedProvNode>,
  edges: ReadonlyArray<UnifiedProvEdge>,
): Promise<Map<string, ElkPoint>> {
  const { positions } = await computeElkLayout(nodes, edges);
  return positions;
}
