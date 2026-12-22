import type { ProvRelationType } from "../../convex/lib/provTypes";
import type { UnifiedProvNode } from "./provGraphModel";

export interface ProvNodeStyle {
  stroke: string;
  text: string;
  surface: string;
  accent: string;
  label: string;
}

export interface ProvRelationStyle {
  stroke: string;
  surface: string;
}

/** Shared W3C PROV node colors matching docs/design_system.md (REQ-014). */
export const PROV_NODE_COLORS: Record<UnifiedProvNode["kind"], ProvNodeStyle> = {
  entity: {
    stroke: "#7DD3FC",
    text: "#0369A1",
    surface: "#F0F9FF",
    accent: "#0369A1",
    label: "Entity",
  },
  activity: {
    stroke: "#5EEAD4",
    text: "#0F766E",
    surface: "#F0FDFA",
    accent: "#0F766E",
    label: "Activity",
  },
  agent: {
    stroke: "#C4B5FD",
    text: "#6D28D9",
    surface: "#F5F3FF",
    accent: "#6D28D9",
    label: "Agent",
  },
};

/** Unified 1:1 relation color map covering all 10 REQ-001 relation types (REQ-014). */
export const PROV_RELATION_COLORS: Record<ProvRelationType, ProvRelationStyle> = {
  used: { stroke: "#0F766E", surface: "#F0FDFA" },
  wasGeneratedBy: { stroke: "#0369A1", surface: "#F0F9FF" },
  wasDerivedFrom: { stroke: "#1D4ED8", surface: "#EFF6FF" },
  wasRevisionOf: { stroke: "#B45309", surface: "#FFFBEB" },
  wasInvalidatedBy: { stroke: "#B91C1C", surface: "#FEF2F2" },
  wasAssociatedWith: { stroke: "#0F766E", surface: "#F0FDFA" },
  wasAttributedTo: { stroke: "#0369A1", surface: "#F0F9FF" },
  wasInformedBy: { stroke: "#4338CA", surface: "#EEF2FF" },
  actedOnBehalfOf: { stroke: "#A21CAF", surface: "#FDF4FF" },
  hadMember: { stroke: "#334155", surface: "#F1F5F9" },
};

export function getNodeKindStyle(kind: UnifiedProvNode["kind"]): ProvNodeStyle {
  return PROV_NODE_COLORS[kind];
}

export function getRelationStyle(relationType: ProvRelationType): ProvRelationStyle {
  return PROV_RELATION_COLORS[relationType];
}

export function getRelationColor(relationType: ProvRelationType): string {
  return PROV_RELATION_COLORS[relationType].stroke;
}
