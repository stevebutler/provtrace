import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
} from "@xyflow/react";
import { useState } from "react";
import type { ElkPoint, ProvFlowEdge } from "./elkLayout";
import { getRelationStyle } from "./provColors";

export { getRelationColor } from "./provColors";

/**
 * Builds a rounded right-angle SVG path from ELK waypoints and chooses the
 * midpoint of the longest horizontal segment for label placement (REQ-014).
 */
export function buildRoundedOrthogonalPath(
  points: ReadonlyArray<ElkPoint>,
  cornerRadius = 10,
): { path: string; labelX: number; labelY: number } {
  const cleaned: ElkPoint[] = [];
  for (const pt of points) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || prev.x !== pt.x || prev.y !== pt.y) {
      cleaned.push(pt);
    }
  }

  if (cleaned.length === 0) {
    return { path: "", labelX: 0, labelY: 0 };
  }
  if (cleaned.length === 1) {
    return { path: `M ${cleaned[0].x} ${cleaned[0].y}`, labelX: cleaned[0].x, labelY: cleaned[0].y };
  }

  let path = `M ${cleaned[0].x} ${cleaned[0].y}`;
  for (let i = 1; i < cleaned.length - 1; i++) {
    const prev = cleaned[i - 1];
    const curr = cleaned[i];
    const next = cleaned[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);

    if (len1 === 0 || len2 === 0) {
      path += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
    const startX = curr.x - (dx1 / len1) * r;
    const startY = curr.y - (dy1 / len1) * r;
    const endX = curr.x + (dx2 / len2) * r;
    const endY = curr.y + (dy2 / len2) * r;

    path += ` L ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${curr.x} ${curr.y} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
  }

  const last = cleaned[cleaned.length - 1];
  path += ` L ${last.x} ${last.y}`;

  // Place label on the longest horizontal run; fall back to longest segment overall.
  let bestHorizontal = -1;
  let bestHorizontalMid: ElkPoint | null = null;
  let bestAny = -1;
  let bestAnyMid: ElkPoint = {
    x: (cleaned[0].x + last.x) / 2,
    y: (cleaned[0].y + last.y) / 2,
  };

  for (let i = 0; i < cleaned.length - 1; i++) {
    const a = cleaned[i];
    const b = cleaned[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const length = Math.hypot(dx, dy);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    if (dy <= 1 && dx > bestHorizontal) {
      bestHorizontal = dx;
      bestHorizontalMid = mid;
    }
    if (length > bestAny) {
      bestAny = length;
      bestAnyMid = mid;
    }
  }

  const labelPos = bestHorizontalMid ?? bestAnyMid;
  return { path, labelX: labelPos.x, labelY: labelPos.y };
}

/** First-class interactive W3C PROV edge with obstacle-avoiding routing (REQ-006, REQ-014). */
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

  const hasWaypoints = Boolean(data?.waypoints && data.waypoints.length >= 2);
  const [edgePath, labelX, labelY] = hasWaypoints
    ? (() => {
        const built = buildRoundedOrthogonalPath(data!.waypoints!);
        return [built.path, built.labelX, built.labelY] as const;
      })()
    : getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 10,
      });

  if (!data) {
    return <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} />;
  }

  const { prov, isSelected, isHighlighted, isDimmed, showLabelByDefault, onSelectEdge } = data;
  const relStyle = getRelationStyle(prov.relationType);
  const active = isSelected || hovered || isHighlighted;
  const isDelegation = prov.relationType === "actedOnBehalfOf";
  const showLabel = active || ((isDelegation || showLabelByDefault) && !isDimmed);
  const labelZIndex = isSelected ? 20 : hovered ? 15 : isHighlighted ? 10 : 1;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={22}
        style={{
          stroke: relStyle.stroke,
          strokeWidth: isSelected ? 2.75 : hovered || isHighlighted ? 2.3 : 1.75,
          strokeDasharray: isDelegation ? "6 4" : undefined,
          opacity: isDimmed && !hovered ? 0.18 : 1,
          transition: "opacity 140ms ease, stroke-width 140ms ease",
        }}
      />

      {/* Transparent hit path to drive hover state across the entire curve */}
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
              zIndex: labelZIndex,
              backgroundColor: relStyle.surface,
              borderColor: relStyle.stroke,
              color: relStyle.stroke,
            }}
            className="nodrag nopan rounded-full border px-2.5 py-0.5 font-mono text-label font-medium shadow-xs hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <span>{prov.relationType}</span>
            {prov.role && <span className="opacity-80"> ({prov.role})</span>}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const PROV_EDGE_TYPES = {
  provEdge: ProvEdge,
};
