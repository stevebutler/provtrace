import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
} from "@xyflow/react";
import { useState } from "react";
import type { ProvRelationType } from "../../convex/lib/provTypes";
import type { ProvFlowEdge } from "./elkLayout";

export function getRelationColor(relationType: ProvRelationType): string {
  switch (relationType) {
    case "wasDerivedFrom":
    case "wasRevisionOf":
      return "#f59e0b"; // amber
    case "wasInvalidatedBy":
      return "#fb7185"; // rose
    case "wasAssociatedWith":
    case "wasAttributedTo":
    case "actedOnBehalfOf":
      return "#a78bfa"; // violet
    default:
      return "#38bdf8"; // sky
  }
}

/** First-class interactive W3C PROV edge with hover pill and click inspection (REQ-006). */
export function ProvEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<ProvFlowEdge>) {
  const [hovered, setHovered] = useState(false);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  if (!data) {
    return <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} />;
  }

  const { prov, isSelected, isHighlighted, isDimmed, onSelectEdge } = data;
  const color = getRelationColor(prov.relationType);
  const active = isSelected || hovered || isHighlighted;
  const isDelegation = prov.relationType === "actedOnBehalfOf";
  const showLabel = isSelected || hovered || isHighlighted || isDelegation;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={22}
        style={{
          stroke: active ? color : "#64748b",
          strokeWidth: isSelected ? 3 : hovered || isHighlighted ? 2.4 : 1.5,
          strokeDasharray: isDelegation ? "6 4" : undefined,
          opacity: isDimmed && !hovered ? 0.16 : active ? 1 : 0.72,
          transition: "opacity 140ms ease, stroke-width 140ms ease",
        }}
      />

      {/* Transparent hit path to drive hover state cleanly across the entire curve */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        className="cursor-pointer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => {
          e.stopPropagation();
          onSelectEdge(prov.edgeId);
        }}
      />

      {showLabel && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEdge(prov.edgeId);
            }}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
              borderColor: active ? color : "rgba(100,116,139,0.5)",
            }}
            className="nodrag nopan rounded-full border bg-slate-950/95 px-2 py-0.5 text-[10px] font-mono text-slate-100 shadow-md hover:bg-slate-900 cursor-pointer"
          >
            <span>{prov.relationType}</span>
            {prov.role && <span className="text-slate-400"> ({prov.role})</span>}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const PROV_EDGE_TYPES = {
  provEdge: ProvEdge,
};
