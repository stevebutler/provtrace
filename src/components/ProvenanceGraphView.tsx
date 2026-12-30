import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  type OnNodeDrag,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { useQuery } from "convex/react";
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { buildPyLedgerShowcaseSeed, PYLEDGER_SHOWCASE_SLUG } from "../../convex/lib/pyledgerSeed";
import {
  buildExportFilename,
  exportProvGraphAsJsonLd,
  exportProvGraphAsTurtle,
} from "../../convex/lib/rdfExport";
import { evaluateGovernanceRules, type GovernanceFinding } from "../../convex/lib/ruleEngine";
import {
  computeElkLayout,
  type ElkPoint,
  isForwardChronologicalRelation,
  type ProvFlowEdge,
  type ProvFlowNode,
} from "../graph/elkLayout";
import { getNodeKindStyle, getRelationColor } from "../graph/provColors";
import { PROV_EDGE_TYPES } from "../graph/ProvEdge";
import {
  computeGraphHighlight,
  GRAPH_MAX_ZOOM,
  GRAPH_MIN_ZOOM,
  type GraphFilterPreset,
  type GraphFocusMode,
  listGraphReleaseOptions,
  projectProvGraph,
  type RawProvGraphData,
  type UnifiedProvEdge,
  type UnifiedProvNode,
} from "../graph/provGraphModel";
import { ProvInspector } from "../graph/ProvInspector";
import { PinIcon, PROV_NODE_TYPES } from "../graph/ProvNodes";
import type { GraphInspectTarget } from "../lib/showcaseData";
import { ReleaseCombobox, type ReleaseComboboxOption } from "./ReleaseCombobox";

interface ContextMenuState {
  nodeId: string;
  label: string;
  x: number;
  y: number;
}

interface GraphCanvasProps {
  rawGraph: RawProvGraphData;
  findings: ReadonlyArray<GovernanceFinding>;
  dataSourceLabel: string;
  inspectTarget?: GraphInspectTarget | null;
}

function nodeTypeKey(kind: UnifiedProvNode["kind"]): "provEntity" | "provActivity" | "provAgent" {
  if (kind === "activity") return "provActivity";
  if (kind === "agent") return "provAgent";
  return "provEntity";
}

function buildProjectedRawGraph(
  rawGraph: RawProvGraphData,
  visibleNodeIds: ReadonlySet<string>,
): RawProvGraphData {
  return {
    entities: rawGraph.entities.filter((e) => visibleNodeIds.has(e.nodeId)),
    activities: rawGraph.activities.filter((a) => visibleNodeIds.has(a.nodeId)),
    agents: rawGraph.agents.filter((ag) => visibleNodeIds.has(ag.nodeId)),
    relations: rawGraph.relations.filter(
      (r) => visibleNodeIds.has(r.subjectId) && visibleNodeIds.has(r.objectId),
    ),
  };
}

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ProvenanceGraphCanvas({
  rawGraph,
  findings,
  dataSourceLabel,
  inspectTarget = null,
}: GraphCanvasProps) {
  const [preset, setPreset] = useState<GraphFilterPreset>(inspectTarget?.preset ?? "v1.0.1");
  const [focusMode, setFocusMode] = useState<GraphFocusMode>(inspectTarget?.focusMode ?? "all");
  const [focusNodeId, setFocusNodeId] = useState<string | null>(
    inspectTarget && inspectTarget.focusMode !== "all" ? inspectTarget.nodeId : null,
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    inspectTarget?.nodeId ?? null,
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [positions, setPositions] = useState<Map<string, ElkPoint>>(() => new Map());
  const [edgeRoutes, setEdgeRoutes] = useState<Map<string, ElkPoint[]>>(() => new Map());
  const [draggedNodeIds, setDraggedNodeIds] = useState<Set<string>>(() => new Set());
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const [layoutRetryToken, setLayoutRetryToken] = useState(0);
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [appliedLayoutRevision, setAppliedLayoutRevision] = useState(0);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Sync external jump-to-graph requests (e.g., from Release Gate findings or Traceability Matrix)
  useEffect(() => {
    if (!inspectTarget) return;
    setPreset(inspectTarget.preset ?? "all");
    setSelectedNodeId(inspectTarget.nodeId);
    setSelectedEdgeId(null);
    setFocusNodeId(inspectTarget.focusMode === "all" ? null : inspectTarget.nodeId);
    setFocusMode(inspectTarget.focusMode);
    setContextMenu(null);
  }, [inspectTarget]);

  const containerRef = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();
  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<ProvFlowNode>([]);
  const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState<ProvFlowEdge>([]);

  const projected = useMemo(
    () =>
      projectProvGraph(rawGraph, findings, {
        preset,
        focusNodeId,
        focusMode,
      }),
    [rawGraph, findings, preset, focusNodeId, focusMode],
  );

  const fullGraph = useMemo(
    () =>
      projectProvGraph(rawGraph, findings, {
        preset: "all",
        focusNodeId: null,
        focusMode: "all",
      }),
    [rawGraph, findings],
  );

  const allNodesMap = useMemo(
    () => new Map<string, UnifiedProvNode>(fullGraph.nodes.map((n) => [n.nodeId, n])),
    [fullGraph.nodes],
  );

  const layoutKey = useMemo(
    () =>
      `${projected.nodes.map((n) => n.nodeId).sort().join("|")}::${projected.edges
        .map((e) => e.edgeId)
        .sort()
        .join("|")}`,
    [projected.nodes, projected.edges],
  );

  // Recompute ELK layout whenever the visible topology changes
  useEffect(() => {
    let cancelled = false;
    setLayoutError(null);
    setDraggedNodeIds(new Set());
    void computeElkLayout(projected.nodes, projected.edges)
      .then(({ positions: nextPositions, edgeRoutes: nextRoutes }) => {
        if (cancelled) return;
        setPositions(nextPositions);
        setEdgeRoutes(nextRoutes);
        setLayoutRevision((n) => n + 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLayoutError(
          err instanceof Error ? err.message : "Failed to load the ELK layout engine.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [layoutKey, layoutRetryToken, projected.nodes, projected.edges]);

  const handleSelectEdge = useCallback((edgeId: string) => {
    setSelectedEdgeId(edgeId);
    setSelectedNodeId(null);
    setContextMenu(null);
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setContextMenu(null);
  }, []);

  const handleSetFocus = useCallback((nodeId: string, mode: GraphFocusMode) => {
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setFocusNodeId(mode === "all" ? null : nodeId);
    setFocusMode(mode);
    setContextMenu(null);
  }, []);

  // Build React Flow nodes & edges whenever layout or selection/dimming state changes
  useEffect(() => {
    const { hasHighlight, highlightedNodeIds, highlightedEdgeIds } = computeGraphHighlight(
      projected,
      { focusMode, selectedNodeId, selectedEdgeId },
    );

    setFlowNodes((prev) => {
      const prevPos = new Map(prev.map((n) => [n.id, n.position]));
      return projected.nodes.map((node, index) => {
        const keepDraggedPos = draggedNodeIds.has(node.nodeId) && prevPos.has(node.nodeId);
        const position = keepDraggedPos
          ? prevPos.get(node.nodeId)!
          : (positions.get(node.nodeId) ??
            prevPos.get(node.nodeId) ?? {
              x: (index % 4) * 280,
              y: Math.floor(index / 4) * 120,
            });
        return {
          id: node.nodeId,
          type: nodeTypeKey(node.kind),
          position,
          zIndex:
            selectedNodeId === node.nodeId || (focusNodeId === node.nodeId && focusMode !== "all")
              ? 6
              : 5,
          data: {
            prov: node,
            isSelected: selectedNodeId === node.nodeId,
            isDimmed: hasHighlight && !highlightedNodeIds.has(node.nodeId),
            isFocusRoot: focusNodeId === node.nodeId && focusMode !== "all",
            focusRootMode: focusNodeId === node.nodeId && focusMode !== "all" ? focusMode : null,
          },
        };
      });
    });

    const showLabelByDefault = projected.edges.length <= 28;

    setFlowEdges(
      projected.edges.map((edge) => {
        const isSelected = selectedEdgeId === edge.edgeId;
        const isHighlighted = highlightedEdgeIds.has(edge.edgeId);
        const color = getRelationColor(edge.relationType);
        const forward = isForwardChronologicalRelation(edge.relationType);
        const edgeDragged =
          draggedNodeIds.has(edge.subjectId) || draggedNodeIds.has(edge.objectId);
        return {
          id: edge.edgeId,
          source: edge.subjectId,
          target: edge.objectId,
          sourceHandle: forward ? "right-out" : "left-out",
          targetHandle: forward ? "left-in" : "right-in",
          type: "provEdge",
          zIndex: isSelected ? 2 : isHighlighted ? 1 : 0,
          animated: isSelected || (isHighlighted && edge.relationType === "actedOnBehalfOf"),
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color,
          },
          data: {
            prov: edge,
            isSelected,
            isHighlighted,
            isDimmed: hasHighlight && !isHighlighted,
            waypoints: edgeDragged ? undefined : edgeRoutes.get(edge.edgeId),
            showLabelByDefault,
            onSelectEdge: handleSelectEdge,
          },
        };
      }),
    );
    if (layoutRevision > 0) {
      setAppliedLayoutRevision(layoutRevision);
    }
  }, [
    projected.nodes,
    projected.edges,
    positions,
    edgeRoutes,
    layoutRevision,
    draggedNodeIds,
    selectedNodeId,
    selectedEdgeId,
    focusNodeId,
    focusMode,
    handleSelectEdge,
    setFlowNodes,
    setFlowEdges,
  ]);

  // Fit the viewport only after React Flow commits the updated ELK node positions.
  useEffect(() => {
    if (appliedLayoutRevision === 0) return;
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.14, duration: 250 });
    });
    return () => cancelAnimationFrame(frame);
  }, [appliedLayoutRevision, fitView]);

  // Dismiss context menu on Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contextMenu]);

  const handleNodeContextMenu = useCallback(
    (event: MouseEvent, node: ProvFlowNode) => {
      event.preventDefault();
      const bounds = containerRef.current?.getBoundingClientRect();
      const relX = bounds ? event.clientX - bounds.left : 16;
      const relY = bounds ? event.clientY - bounds.top : 16;
      const maxX = bounds ? Math.max(12, bounds.width - 210) : relX;
      const maxY = bounds ? Math.max(12, bounds.height - 170) : relY;

      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      setContextMenu({
        nodeId: node.id,
        label: node.data.prov.label,
        x: Math.min(Math.max(12, relX), maxX),
        y: Math.min(Math.max(12, relY), maxY),
      });
    },
    [],
  );

  // Mark a node dragged only after meaningful displacement so click jitter preserves ELK routes.
  const handleNodeDrag: OnNodeDrag<ProvFlowNode> = useCallback(
    (_event, node) => {
      const origin = positions.get(node.id);
      if (origin && Math.hypot(node.position.x - origin.x, node.position.y - origin.y) <= 4) {
        return;
      }
      setDraggedNodeIds((prev) => {
        if (prev.has(node.id)) return prev;
        const next = new Set(prev);
        next.add(node.id);
        return next;
      });
    },
    [positions],
  );

  const handleExport = useCallback(
    (format: "jsonld" | "ttl") => {
      const visibleNodeIds = new Set(projected.nodes.map((n) => n.nodeId));
      const exportGraph = buildProjectedRawGraph(rawGraph, visibleNodeIds);
      const scopeLabel =
        focusMode !== "all" && focusNodeId ? `${preset}-${focusMode}` : preset;
      const content =
        format === "jsonld"
          ? exportProvGraphAsJsonLd({
              workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
              scopeLabel,
              graph: exportGraph,
            })
          : exportProvGraphAsTurtle({
              workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
              scopeLabel,
              graph: exportGraph,
            });
      const filename = buildExportFilename(PYLEDGER_SHOWCASE_SLUG, scopeLabel, format);
      const mimeType =
        format === "jsonld"
          ? "application/ld+json;charset=utf-8"
          : "text/turtle;charset=utf-8";
      triggerFileDownload(content, filename, mimeType);
      setExportNotice(`Exported ${filename} (${projected.nodes.length} nodes)`);
    },
    [rawGraph, projected.nodes, preset, focusMode, focusNodeId],
  );

  const releaseSummaries = useMemo(
    () => listGraphReleaseOptions(rawGraph, findings),
    [rawGraph, findings],
  );

  const releaseOptions = useMemo<ReleaseComboboxOption[]>(
    () => [
      {
        value: "all",
        label: "All Releases",
        badge: `${releaseSummaries.length} releases`,
        badgeTone: "neutral",
        meta: `${findings.length} findings`,
      },
      ...releaseSummaries.map((release) => ({
        value: release.version,
        label: release.version,
        badge:
          release.findingCount === 0
            ? "Pass"
            : `${release.findingCount} finding${release.findingCount === 1 ? "" : "s"}`,
        badgeTone: release.findingCount === 0 ? ("pass" as const) : ("fail" as const),
        meta: release.channel,
      })),
    ],
    [releaseSummaries, findings.length],
  );

  const handleSelectPreset = useCallback((nextPreset: GraphFilterPreset) => {
    setPreset(nextPreset);
    setFocusMode("all");
    setFocusNodeId(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setContextMenu(null);
  }, []);

  const focusNode: UnifiedProvNode | null =
    focusNodeId && focusMode !== "all" ? allNodesMap.get(focusNodeId) ?? null : null;
  const selectedNode: UnifiedProvNode | null = selectedNodeId
    ? allNodesMap.get(selectedNodeId) ?? null
    : null;
  const selectedEdge: UnifiedProvEdge | null = selectedEdgeId
    ? fullGraph.edges.find((e) => e.edgeId === selectedEdgeId) ?? null
    : null;

  return (
    <div className="space-y-4">
      {/* Guided Onboarding Strip + W3C PROV Legend + Release Filters */}
      <section
        aria-label="Graph guide and release filters"
        className="rounded-[8px] border border-outline-subtle bg-surface-low px-4 py-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-body text-ink">
              Trace how <strong className="font-semibold">PyLedger</strong> changes flow
              left-to-right from requirement to release.
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pl-3 border-l border-outline-subtle text-label font-medium">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-prov-entity-surface border border-prov-entity-border text-prov-entity">
                <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true">
                  <ellipse cx="7" cy="5" rx="6" ry="4" fill={getNodeKindStyle("entity").accent} />
                </svg>
                Entity
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-prov-activity-surface border border-prov-activity-border text-prov-activity">
                <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
                  <rect x="1" y="1" width="10" height="8" rx="1.5" fill={getNodeKindStyle("activity").accent} />
                </svg>
                Activity
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-prov-agent-surface border border-prov-agent-border text-prov-agent">
                <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
                  <polygon points="1,3.5 6,0.5 11,3.5 11,9.5 1,9.5" fill={getNodeKindStyle("agent").accent} />
                </svg>
                Agent
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-finding-high-surface border border-finding-high text-finding-high">
                Finding
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-label text-ink-muted">
            <span className="font-mono tabular-nums">
              {projected.nodes.length}/{projected.totalNodes} nodes · {projected.edges.length} edges
            </span>
            <span className="px-2 py-0.5 rounded-[6px] border border-outline-subtle bg-surface-card text-ink">
              {dataSourceLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-subtle">
          <div className="flex flex-wrap items-center gap-2">
            <ReleaseCombobox
              label="Release"
              options={releaseOptions}
              value={preset === "findings" ? "" : preset}
              placeholder="Findings Only — pick release…"
              onChange={handleSelectPreset}
            />
            <button
              type="button"
              aria-pressed={preset === "findings"}
              onClick={() => handleSelectPreset(preset === "findings" ? "all" : "findings")}
              className={`px-3 py-1.5 rounded-[6px] text-label font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                preset === "findings"
                  ? "bg-primary border-primary text-on-primary"
                  : "bg-surface-card text-ink border-outline hover:bg-surface-container"
              }`}
            >
              Findings Only
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {focusMode !== "all" && focusNode && (
              <>
                <button
                  type="button"
                  title={focusNode.label}
                  onClick={() => handleSelectNode(focusNode.nodeId)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-secondary bg-secondary-container text-label font-medium text-on-secondary-container hover:opacity-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <PinIcon size={13} />
                  <span className="max-w-[260px] truncate">Focus: {focusNode.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFocusMode("all");
                    setFocusNodeId(null);
                  }}
                  className="px-2.5 py-1 rounded-[6px] border border-primary bg-primary-container text-label font-medium text-on-primary-container hover:opacity-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Clear {focusMode === "1hop" ? "1-Hop" : "Lineage"} Focus ×
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => handleExport("jsonld")}
              className="px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Export JSON-LD
            </button>
            <button
              type="button"
              onClick={() => handleExport("ttl")}
              className="px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Export Turtle
            </button>
          </div>
        </div>
        {exportNotice && (
          <p role="status" className="text-label text-status-pass">
            {exportNotice}
          </p>
        )}
      </section>

      {layoutError && (
        <div
          role="alert"
          className="rounded-[8px] border border-finding-high bg-finding-high-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-label text-finding-high"
        >
          <span>Using fallback grid layout: {layoutError}</span>
          <button
            type="button"
            onClick={() => setLayoutRetryToken((n) => n + 1)}
            className="px-3 py-1 rounded-[6px] border border-finding-high bg-surface-card text-finding-high hover:bg-surface-low font-medium cursor-pointer"
          >
            Retry Layout
          </button>
        </div>
      )}

      {/* Full-width light dot-grid React Flow canvas */}
      <div
        ref={containerRef}
        className="relative h-[520px] lg:h-[580px] rounded-[8px] border border-outline-subtle bg-surface-card schematic-grid overflow-hidden"
      >
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDrag={handleNodeDrag}
          nodeDragThreshold={8}
          elevateEdgesOnSelect={false}
          elevateNodesOnSelect={false}
          nodesConnectable={false}
          nodeTypes={PROV_NODE_TYPES}
          edgeTypes={PROV_EDGE_TYPES}
          onNodeClick={(_evt, node) => handleSelectNode(node.id)}
          onEdgeClick={(_evt, edge) => handleSelectEdge(edge.id)}
          onNodeContextMenu={handleNodeContextMenu}
          onPaneClick={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setContextMenu(null);
          }}
          fitView
          zoomOnScroll={false}
          preventScrolling={false}
          zoomOnPinch={true}
          minZoom={GRAPH_MIN_ZOOM}
          maxZoom={GRAPH_MAX_ZOOM}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#D5CBC0" gap={20} size={1.2} />
          <Controls className="!bg-surface-card !border !border-outline !rounded-[6px] !shadow-xs [&>button]:!bg-surface-card [&>button]:!border-b [&>button]:!border-outline-subtle [&>button:last-child]:!border-b-0 [&>button]:!fill-[#383226] [&>button]:!text-[#383226] hover:[&>button]:!bg-surface-low" />
          <MiniMap
            pannable
            zoomable
            className="!bg-surface-card/95 !border !border-outline !rounded-[6px]"
            maskColor="rgba(255, 248, 242, 0.72)"
            nodeColor={(n) => {
              const prov = (n.data as ProvFlowNode["data"] | undefined)?.prov;
              if (!prov) return "#83796B";
              if (prov.findings.length > 0) return "#B91C1C";
              return getNodeKindStyle(prov.kind).accent;
            }}
          />
        </ReactFlow>

        {contextMenu && (
          <div
            role="menu"
            aria-label={`Actions for ${contextMenu.label}`}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="absolute z-30 w-56 rounded-[8px] border border-outline bg-surface-card p-1.5 shadow-md text-label space-y-0.5"
          >
            <div className="px-2.5 py-1 font-mono text-ink-muted truncate border-b border-outline-subtle mb-1">
              {contextMenu.nodeId}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSetFocus(contextMenu.nodeId, "1hop")}
              className="w-full text-left px-2.5 py-1.5 rounded-[6px] hover:bg-surface-low text-ink cursor-pointer"
            >
              Focus 1-Hop Neighborhood
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSetFocus(contextMenu.nodeId, "lineage")}
              className="w-full text-left px-2.5 py-1.5 rounded-[6px] hover:bg-surface-low text-ink cursor-pointer"
            >
              Trace Full Lineage
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSetFocus(contextMenu.nodeId, "all")}
              className="w-full text-left px-2.5 py-1.5 rounded-[6px] hover:bg-surface-low text-ink-muted cursor-pointer"
            >
              Reset Focus (Show All)
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void navigator.clipboard?.writeText(contextMenu.nodeId);
                setContextMenu(null);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[6px] hover:bg-surface-low text-ink-muted cursor-pointer"
            >
              Copy Node ID
            </button>
          </div>
        )}
      </div>

      {/* Horizontal multi-column Inspector directly underneath the graph */}
      <ProvInspector
        selectedNode={selectedNode}
        selectedEdge={selectedEdge}
        allNodes={allNodesMap}
        allEdges={fullGraph.edges}
        focusMode={focusMode}
        focusNode={focusNode}
        onSelectNode={handleSelectNode}
        onSelectEdge={handleSelectEdge}
        onSetFocus={handleSetFocus}
        onClearSelection={() => {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
        }}
      />
    </div>
  );
}

function ConvexProvenanceGraph({
  inspectTarget,
}: {
  inspectTarget?: GraphInspectTarget | null;
}) {
  const graph = useQuery(api.showcase.getShowcaseGraph);
  const evaluation = useQuery(api.governance.evaluateShowcase);

  if (graph === undefined || evaluation === undefined) {
    return (
      <div className="rounded-[8px] border border-outline-subtle bg-surface-card p-8 text-body text-ink-muted">
        Loading live W3C PROV showcase from Convex…
      </div>
    );
  }

  if (graph === null) {
    const fallbackSeed = buildPyLedgerShowcaseSeed();
    const fallbackEval = evaluateGovernanceRules(fallbackSeed, buildDefaultGovernanceRules());
    return (
      <ReactFlowProvider>
        <ProvenanceGraphCanvas
          rawGraph={fallbackSeed}
          findings={fallbackEval.findings}
          dataSourceLabel="Local Seed (Run seedPyLedgerShowcase in Convex)"
          inspectTarget={inspectTarget}
        />
      </ReactFlowProvider>
    );
  }

  return (
    <ReactFlowProvider>
      <ProvenanceGraphCanvas
        rawGraph={graph}
        findings={evaluation?.findings ?? []}
        dataSourceLabel="Live Convex"
        inspectTarget={inspectTarget}
      />
    </ReactFlowProvider>
  );
}

function StaticProvenanceGraph({
  inspectTarget,
}: {
  inspectTarget?: GraphInspectTarget | null;
}) {
  const { seed, findings } = useMemo(() => {
    const built = buildPyLedgerShowcaseSeed();
    const evaluated = evaluateGovernanceRules(built, buildDefaultGovernanceRules());
    return { seed: built, findings: evaluated.findings };
  }, []);

  return (
    <ReactFlowProvider>
      <ProvenanceGraphCanvas
        rawGraph={seed}
        findings={findings}
        dataSourceLabel="Static Demo Data"
        inspectTarget={inspectTarget}
      />
    </ReactFlowProvider>
  );
}

export interface ProvenanceGraphViewProps {
  convexConfigured: boolean;
  inspectTarget?: GraphInspectTarget | null;
}

export function ProvenanceGraphView({
  convexConfigured,
  inspectTarget = null,
}: ProvenanceGraphViewProps) {
  return convexConfigured ? (
    <ConvexProvenanceGraph inspectTarget={inspectTarget} />
  ) : (
    <StaticProvenanceGraph inspectTarget={inspectTarget} />
  );
}
