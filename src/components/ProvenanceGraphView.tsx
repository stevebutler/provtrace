import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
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
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import { evaluateGovernanceRules, type GovernanceFinding } from "../../convex/lib/ruleEngine";
import {
  computeElkPositions,
  type ProvFlowEdge,
  type ProvFlowNode,
} from "../graph/elkLayout";
import { getRelationColor, PROV_EDGE_TYPES } from "../graph/ProvEdge";
import {
  type GraphFilterPreset,
  type GraphFocusMode,
  projectProvGraph,
  type RawProvGraphData,
  type UnifiedProvEdge,
  type UnifiedProvNode,
} from "../graph/provGraphModel";
import { ProvInspector } from "../graph/ProvInspector";
import { PROV_NODE_TYPES } from "../graph/ProvNodes";
import type { GraphInspectTarget } from "../lib/showcaseData";

const PRESETS: ReadonlyArray<{ id: GraphFilterPreset; label: string }> = [
  { id: "all", label: "All Releases" },
  { id: "v1.0.0", label: "v1.0.0 (Clean)" },
  { id: "v1.0.1", label: "v1.0.1 (Hotfix)" },
  { id: "v1.1.0-rc1", label: "v1.1.0-rc1 (AI)" },
  { id: "findings", label: "Findings Only" },
];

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
  const [positions, setPositions] = useState<Map<string, { x: number; y: number }>>(
    () => new Map(),
  );
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const [layoutRetryToken, setLayoutRetryToken] = useState(0);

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
    void computeElkPositions(projected.nodes, projected.edges)
      .then((nextPositions) => {
        if (cancelled) return;
        setPositions(nextPositions);
        requestAnimationFrame(() => {
          if (cancelled) return;
          void fitView({ padding: 0.14, duration: 250 });
        });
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
  }, [layoutKey, layoutRetryToken, projected.nodes, projected.edges, fitView]);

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
    const selectedEdgeObj =
      selectedEdgeId !== null
        ? projected.edges.find((e) => e.edgeId === selectedEdgeId) ?? null
        : null;

    const highlightedNodeIds = new Set<string>();
    const highlightedEdgeIds = new Set<string>();

    if (selectedNodeId) {
      highlightedNodeIds.add(selectedNodeId);
      for (const e of projected.edges) {
        if (e.subjectId === selectedNodeId || e.objectId === selectedNodeId) {
          highlightedEdgeIds.add(e.edgeId);
          highlightedNodeIds.add(e.subjectId);
          highlightedNodeIds.add(e.objectId);
        }
      }
    } else if (selectedEdgeObj) {
      highlightedEdgeIds.add(selectedEdgeObj.edgeId);
      highlightedNodeIds.add(selectedEdgeObj.subjectId);
      highlightedNodeIds.add(selectedEdgeObj.objectId);
    }

    const hasHighlight = highlightedNodeIds.size > 0;

    setFlowNodes((prev) => {
      const prevPos = new Map(prev.map((n) => [n.id, n.position]));
      return projected.nodes.map((node, index) => ({
        id: node.nodeId,
        type: nodeTypeKey(node.kind),
        position: positions.get(node.nodeId) ?? prevPos.get(node.nodeId) ?? {
          x: (index % 4) * 280,
          y: Math.floor(index / 4) * 120,
        },
        data: {
          prov: node,
          isSelected: selectedNodeId === node.nodeId,
          isDimmed: hasHighlight && !highlightedNodeIds.has(node.nodeId),
          isFocusRoot: focusNodeId === node.nodeId && focusMode !== "all",
        },
      }));
    });

    setFlowEdges(
      projected.edges.map((edge) => {
        const isSelected = selectedEdgeId === edge.edgeId;
        const isHighlighted = highlightedEdgeIds.has(edge.edgeId);
        const color = getRelationColor(edge.relationType);
        return {
          id: edge.edgeId,
          source: edge.subjectId,
          target: edge.objectId,
          sourceHandle: "left-out",
          targetHandle: "right-in",
          type: "provEdge",
          animated: isSelected || (isHighlighted && edge.relationType === "actedOnBehalfOf"),
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 16,
            height: 16,
            color: isSelected || isHighlighted ? color : "#64748b",
          },
          data: {
            prov: edge,
            isSelected,
            isHighlighted,
            isDimmed: hasHighlight && !isHighlighted,
            onSelectEdge: handleSelectEdge,
          },
        };
      }),
    );
  }, [
    projected.nodes,
    projected.edges,
    positions,
    selectedNodeId,
    selectedEdgeId,
    focusNodeId,
    focusMode,
    handleSelectEdge,
    setFlowNodes,
    setFlowEdges,
  ]);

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

  const selectedNode: UnifiedProvNode | null = selectedNodeId
    ? allNodesMap.get(selectedNodeId) ?? null
    : null;
  const selectedEdge: UnifiedProvEdge | null = selectedEdgeId
    ? fullGraph.edges.find((e) => e.edgeId === selectedEdgeId) ?? null
    : null;

  return (
    <div className="space-y-3">
      {/* Toolbar: Presets, focus mode & live counts */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Release filter">
          {PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPreset(p.id);
                  setFocusMode("all");
                  setFocusNodeId(null);
                  setContextMenu(null);
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-sky-500 text-slate-950"
                    : "bg-slate-950/70 text-slate-300 border border-slate-800 hover:border-slate-600"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-slate-400">
          {focusMode !== "all" && focusNodeId && (
            <button
              type="button"
              onClick={() => {
                setFocusMode("all");
                setFocusNodeId(null);
              }}
              className="px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 cursor-pointer"
            >
              Clear {focusMode === "1hop" ? "1-Hop" : "Lineage"} Focus ×
            </button>
          )}
          <span className="font-mono">
            {projected.nodes.length}/{projected.totalNodes} nodes · {projected.edges.length} edges
          </span>
          <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-950 text-slate-300">
            {dataSourceLabel}
          </span>
        </div>
      </div>

      {layoutError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200"
        >
          <span>Using fallback grid layout: {layoutError}</span>
          <button
            type="button"
            onClick={() => setLayoutRetryToken((n) => n + 1)}
            className="px-2.5 py-1 rounded border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 font-medium cursor-pointer"
          >
            Retry Layout
          </button>
        </div>
      )}

      {/* Main workspace: React Flow canvas + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        <div
          ref={containerRef}
          className="relative h-[560px] lg:h-[640px] rounded-xl border border-slate-800 bg-slate-950 overflow-hidden"
        >
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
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
            minZoom={0.2}
            maxZoom={1.8}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#1e293b" gap={20} size={1} />
            <Controls className="!bg-slate-900 !border-slate-700 [&>button]:!bg-slate-900 [&>button]:!border-slate-700 [&>button]:!fill-slate-200 hover:[&>button]:!bg-slate-800" />
            <MiniMap
              pannable
              zoomable
              className="!bg-slate-900/90 !border !border-slate-700"
              maskColor="rgba(2, 6, 23, 0.72)"
              nodeColor={(n) => {
                const prov = (n.data as ProvFlowNode["data"] | undefined)?.prov;
                if (!prov) return "#64748b";
                if (prov.findings.length > 0) return "#fb7185";
                if (prov.kind === "entity") return "#f59e0b";
                if (prov.kind === "activity") return "#38bdf8";
                return "#a78bfa";
              }}
            />
          </ReactFlow>

          {contextMenu && (
            <div
              role="menu"
              aria-label={`Actions for ${contextMenu.label}`}
              style={{ left: contextMenu.x, top: contextMenu.y }}
              className="absolute z-30 w-52 rounded-lg border border-slate-700 bg-slate-900/95 p-1.5 shadow-xl text-xs space-y-0.5 backdrop-blur"
            >
              <div className="px-2 py-1 text-[10px] font-mono text-slate-400 truncate border-b border-slate-800 mb-1">
                {contextMenu.nodeId}
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSetFocus(contextMenu.nodeId, "1hop")}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 text-slate-100 cursor-pointer"
              >
                Focus 1-Hop Neighborhood
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSetFocus(contextMenu.nodeId, "lineage")}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 text-slate-100 cursor-pointer"
              >
                Trace Full Lineage
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSetFocus(contextMenu.nodeId, "all")}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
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
                className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                Copy Node ID
              </button>
            </div>
          )}
        </div>

        <ProvInspector
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          allNodes={allNodesMap}
          allEdges={fullGraph.edges}
          focusMode={focusMode}
          onSelectNode={handleSelectNode}
          onSelectEdge={handleSelectEdge}
          onSetFocus={handleSetFocus}
          onClearSelection={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }}
        />
      </div>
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
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-sm text-slate-400">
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
