import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import {
  evaluateGovernanceRules,
  type GovernanceEvaluationResult,
} from "../../convex/lib/ruleEngine";
import type { GraphFilterPreset, GraphFocusMode } from "../graph/provGraphModel";

export interface GraphInspectTarget {
  nodeId: string;
  focusMode: GraphFocusMode;
  preset?: GraphFilterPreset;
  nonce: number;
}

/** Deterministic offline showcase evaluation used when Convex is not configured or not yet seeded. */
export function buildStaticShowcaseEvaluation(): GovernanceEvaluationResult {
  const seed = buildPyLedgerShowcaseSeed();
  return evaluateGovernanceRules(seed, buildDefaultGovernanceRules());
}
