import type { ProvRelationType, SeedActivity, SeedAgent, SeedEntity, SeedRelation } from "../../convex/lib/provTypes";
import type { GovernanceFinding } from "../../convex/lib/ruleEngine";

export type GraphFilterPreset = "all" | "findings" | (string & {});
export type GraphFocusMode = "all" | "1hop" | "lineage";

export interface GraphReleaseSummary {
  version: string;
  label: string;
  channel?: string;
  findingCount: number;
  createdAt?: string;
}

/** Extracts all ReleaseCandidate releases with finding counts for scalable selection (Issue #52). */
export function listGraphReleaseOptions(
  raw: RawProvGraphData,
  findings: ReadonlyArray<GovernanceFinding>,
): GraphReleaseSummary[] {
  const findingsByRelease = new Map<string, number>();
  for (const finding of findings) {
    if (!finding.release) continue;
    findingsByRelease.set(finding.release, (findingsByRelease.get(finding.release) ?? 0) + 1);
  }

  const seen = new Set<string>();
  const releases: Array<GraphReleaseSummary & { order: number }> = [];
  raw.entities.forEach((entity, order) => {
    if (entity.entityType !== "ReleaseCandidate") return;
    const version =
      typeof entity.attributes.version === "string"
        ? entity.attributes.version
        : entity.nodeId.replace(/^entity:release:/, "");
    if (!version || seen.has(version)) return;
    seen.add(version);
    releases.push({
      version,
      label: entity.label,
      channel: typeof entity.attributes.channel === "string" ? entity.attributes.channel : undefined,
      findingCount: findingsByRelease.get(version) ?? 0,
      createdAt: entity.createdAt,
      order,
    });
  });

  releases.sort((a, b) => {
    if (a.createdAt && b.createdAt) {
      if (a.createdAt < b.createdAt) return -1;
      if (a.createdAt > b.createdAt) return 1;
    } else if (a.createdAt && !b.createdAt) {
      return -1;
    } else if (!a.createdAt && b.createdAt) {
      return 1;
    }
    return a.order - b.order;
  });

  return releases.map(({ order: _order, ...summary }) => summary);
}

/** Zoom bounds fitting a full release preset without clipping while capping max zoom near 1.0rem node text. */
export const GRAPH_MIN_ZOOM = 0.35;
export const GRAPH_MAX_ZOOM = 1.1;

export interface UnifiedProvNode {
  nodeId: string;
  kind: "entity" | "activity" | "agent";
  subType: string;
  label: string;
  source?: string;
  startedAt?: string;
  endedAt?: string;
  createdAt?: string;
  attributes: Record<string, unknown>;
  findings: GovernanceFinding[];
}

export interface UnifiedProvEdge {
  edgeId: string;
  relationType: ProvRelationType;
  subjectId: string;
  objectId: string;
  role?: string;
  attributes: Record<string, unknown>;
}

export interface RawProvGraphData {
  entities: ReadonlyArray<SeedEntity>;
  activities: ReadonlyArray<SeedActivity>;
  agents: ReadonlyArray<SeedAgent>;
  relations: ReadonlyArray<SeedRelation>;
}

export interface ProjectedProvGraph {
  nodes: UnifiedProvNode[];
  edges: UnifiedProvEdge[];
  totalNodes: number;
  totalEdges: number;
}

export function makeEdgeId(rel: SeedRelation, index: number): string {
  return `edge:${index}:${rel.relationType}:${rel.subjectId}->${rel.objectId}`;
}

/** Projects a raw W3C PROV graph through release/finding presets and 1-Hop or Full Lineage focus (REQ-006). */
export function projectProvGraph(
  raw: RawProvGraphData,
  findings: ReadonlyArray<GovernanceFinding>,
  options: {
    preset: GraphFilterPreset;
    focusNodeId: string | null;
    focusMode: GraphFocusMode;
  },
): ProjectedProvGraph {
  const findingsByNode = new Map<string, GovernanceFinding[]>();
  for (const f of findings) {
    const existing = findingsByNode.get(f.nodeId);
    if (existing) existing.push(f);
    else findingsByNode.set(f.nodeId, [f]);
  }

  const allNodes = new Map<string, UnifiedProvNode>();
  for (const e of raw.entities) {
    allNodes.set(e.nodeId, {
      nodeId: e.nodeId,
      kind: "entity",
      subType: e.entityType,
      label: e.label,
      source: e.source,
      createdAt: e.createdAt,
      attributes: e.attributes,
      findings: findingsByNode.get(e.nodeId) ?? [],
    });
  }
  for (const a of raw.activities) {
    allNodes.set(a.nodeId, {
      nodeId: a.nodeId,
      kind: "activity",
      subType: a.activityType,
      label: a.label,
      source: a.source,
      startedAt: a.startedAt,
      endedAt: a.endedAt,
      attributes: a.attributes,
      findings: findingsByNode.get(a.nodeId) ?? [],
    });
  }
  for (const ag of raw.agents) {
    allNodes.set(ag.nodeId, {
      nodeId: ag.nodeId,
      kind: "agent",
      subType: ag.agentType,
      label: ag.label,
      attributes: ag.attributes,
      findings: findingsByNode.get(ag.nodeId) ?? [],
    });
  }

  const allEdges: UnifiedProvEdge[] = raw.relations
    .filter((r) => allNodes.has(r.subjectId) && allNodes.has(r.objectId))
    .map((r, i) => ({
      edgeId: makeEdgeId(r, i),
      relationType: r.relationType,
      subjectId: r.subjectId,
      objectId: r.objectId,
      role: r.role,
      attributes: r.attributes,
    }));

  // Step 1: Apply preset filter
  let allowedIds = new Set<string>(allNodes.keys());

  if (options.preset === "findings") {
    const seeded = new Set<string>(findings.map((f) => f.nodeId));
    // Include 1-hop context around each finding node so reviewers see why it failed
    const expanded = new Set<string>(seeded);
    for (const edge of allEdges) {
      if (seeded.has(edge.subjectId)) expanded.add(edge.objectId);
      if (seeded.has(edge.objectId)) expanded.add(edge.subjectId);
    }
    allowedIds = expanded;
  } else if (options.preset !== "all") {
    const version = options.preset;
    const releaseId = `entity:release:${version}`;
    const keep = new Set<string>();
    if (allNodes.has(releaseId)) keep.add(releaseId);

    // Seed with nodes explicitly tagged with this release version or findings for this release
    for (const node of allNodes.values()) {
      if (node.attributes.release === version) {
        keep.add(node.nodeId);
      }
    }
    for (const f of findings) {
      if (f.release === version) keep.add(f.nodeId);
    }

    // Expand upstream/supporting context without jumping across wasRevisionOf into other releases
    const queue = [...keep];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const curNode = allNodes.get(current);
      for (const edge of allEdges) {
        if (edge.relationType === "wasRevisionOf") continue;

        if (edge.subjectId === current && !keep.has(edge.objectId)) {
          const target = allNodes.get(edge.objectId);
          if (target?.subType === "ReleaseCandidate" && target.nodeId !== releaseId) continue;
          keep.add(edge.objectId);
          queue.push(edge.objectId);
        } else if (edge.objectId === current && !keep.has(edge.subjectId)) {
          const source = allNodes.get(edge.subjectId);
          if (!source) continue;
          // Follow incoming edges attached to the release itself or its PRs/commits/issues
          const curIsSharedRoot =
            curNode?.subType === "Requirement" ||
            curNode?.subType === "Environment" ||
            curNode?.kind === "agent";
          if (curIsSharedRoot) continue;
          if (source.subType === "ReleaseCandidate" && source.nodeId !== releaseId) continue;
          keep.add(edge.subjectId);
          queue.push(edge.subjectId);
        }
      }
    }
    allowedIds = keep;
  }

  let edges = allEdges.filter((e) => allowedIds.has(e.subjectId) && allowedIds.has(e.objectId));

  // Step 2: Apply 1-Hop or Full Lineage focus when a node is focused
  if (options.focusNodeId && allowedIds.has(options.focusNodeId) && options.focusMode !== "all") {
    const focusId = options.focusNodeId;

    if (options.focusMode === "1hop") {
      const oneHopIds = new Set<string>([focusId]);
      const oneHopEdges = edges.filter(
        (e) => e.subjectId === focusId || e.objectId === focusId,
      );
      for (const e of oneHopEdges) {
        oneHopIds.add(e.subjectId);
        oneHopIds.add(e.objectId);
      }
      allowedIds = oneHopIds;
      edges = oneHopEdges;
    } else if (options.focusMode === "lineage") {
      // Trace directional upstream (following outgoing arrows) AND downstream (following incoming arrows)
      // separately so sibling fan-out isn't pulled in
      const lineageIds = new Set<string>([focusId]);

      const upQueue = [focusId];
      const upVisited = new Set<string>([focusId]);
      while (upQueue.length > 0) {
        const curr = upQueue.shift()!;
        for (const e of edges) {
          if (e.subjectId === curr && !upVisited.has(e.objectId)) {
            upVisited.add(e.objectId);
            lineageIds.add(e.objectId);
            upQueue.push(e.objectId);
          }
        }
      }

      const downQueue = [focusId];
      const downVisited = new Set<string>([focusId]);
      while (downQueue.length > 0) {
        const curr = downQueue.shift()!;
        for (const e of edges) {
          if (e.objectId === curr && !downVisited.has(e.subjectId)) {
            downVisited.add(e.subjectId);
            lineageIds.add(e.subjectId);
            downQueue.push(e.subjectId);
          }
        }
      }

      allowedIds = lineageIds;
      edges = edges.filter((e) => allowedIds.has(e.subjectId) && allowedIds.has(e.objectId));
    }
  }

  const nodes = [...allNodes.values()].filter((n) => allowedIds.has(n.nodeId));

  return {
    nodes,
    edges,
    totalNodes: allNodes.size,
    totalEdges: allEdges.length,
  };
}

export interface GraphHighlightState {
  hasHighlight: boolean;
  highlightedNodeIds: Set<string>;
  highlightedEdgeIds: Set<string>;
}

/** Computes 1-hop spotlight dimming only for visible selections in unfocused graphs. */
export function computeGraphHighlight(
  projected: Pick<ProjectedProvGraph, "nodes" | "edges">,
  options: {
    focusMode: GraphFocusMode;
    selectedNodeId: string | null;
    selectedEdgeId: string | null;
  },
): GraphHighlightState {
  const highlightedNodeIds = new Set<string>();
  const highlightedEdgeIds = new Set<string>();

  if (options.focusMode !== "all") {
    return { hasHighlight: false, highlightedNodeIds, highlightedEdgeIds };
  }

  const visibleNodeIds = new Set(projected.nodes.map((n) => n.nodeId));
  if (options.selectedNodeId && visibleNodeIds.has(options.selectedNodeId)) {
    highlightedNodeIds.add(options.selectedNodeId);
    for (const e of projected.edges) {
      if (e.subjectId === options.selectedNodeId || e.objectId === options.selectedNodeId) {
        highlightedEdgeIds.add(e.edgeId);
        highlightedNodeIds.add(e.subjectId);
        highlightedNodeIds.add(e.objectId);
      }
    }
  } else if (options.selectedEdgeId) {
    const selectedEdge = projected.edges.find((e) => e.edgeId === options.selectedEdgeId);
    if (selectedEdge) {
      highlightedEdgeIds.add(selectedEdge.edgeId);
      highlightedNodeIds.add(selectedEdge.subjectId);
      highlightedNodeIds.add(selectedEdge.objectId);
    }
  }

  return {
    hasHighlight: highlightedNodeIds.size > 0,
    highlightedNodeIds,
    highlightedEdgeIds,
  };
}
