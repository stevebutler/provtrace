import type {
  GovernanceRuleSpec,
  RuleCheckSpec,
  RuleFilterSpec,
} from "../../convex/lib/defaultRules";
import {
  evaluateGovernanceRules,
  type GovernanceFinding,
  type ProvGraphInput,
  type RuleEvaluationSummary,
} from "../../convex/lib/ruleEngine";
import {
  type RulePayloadInput,
  validateRulePayload,
} from "../../convex/lib/ruleValidation";
import type { EditableRuleDraft } from "./ruleSentence";

export interface WhatIfPreviewInput {
  graph: ProvGraphInput;
  persistedRules: ReadonlyArray<EditableRuleDraft | GovernanceRuleSpec>;
  draftRule: EditableRuleDraft | RulePayloadInput;
  /**
   * Persisted code of the rule being edited.
   * Pass `null` for an unsaved new rule; omit or leave blank to fall back to `draftRule.code`.
   */
  originalCode?: string | null;
}

export interface RuleWhatIfPreviewResult {
  isValid: boolean;
  validationErrors: string[];
  simulatedAsActive: boolean;
  ruleSummary: RuleEvaluationSummary | null;
  previewFindings: GovernanceFinding[];
  addedFindings: GovernanceFinding[];
  resolvedFindings: GovernanceFinding[];
  baselineFindingCount: number;
  previewFindingCount: number;
}

// Underscores are disallowed by RULE_CODE_REGEX, preventing collisions with real codes.
const EDITED_RULE_IDENTITY = "__EDITED_RULE__";

function cloneFilter(filter: RuleFilterSpec): RuleFilterSpec {
  return {
    field: filter.field,
    op: filter.op,
    value: Array.isArray(filter.value) ? [...filter.value] : filter.value,
  };
}

function cloneValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(cloneValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        cloneValue(entry),
      ]),
    );
  }
  return value;
}

function cloneCheck(check: RuleCheckSpec): RuleCheckSpec {
  return {
    kind: check.kind,
    params: Object.fromEntries(
      Object.entries(check.params).map(([key, value]) => [key, cloneValue(value)]),
    ),
  };
}

function toGovernanceRuleSpec(
  rule: EditableRuleDraft | GovernanceRuleSpec,
): GovernanceRuleSpec {
  return {
    code: rule.code.trim().toUpperCase(),
    name: rule.name,
    category: rule.category,
    description: rule.description,
    severity: rule.severity,
    status: rule.status,
    version: typeof rule.version === "number" ? rule.version : 1,
    target: rule.target,
    where: rule.where.map(cloneFilter),
    matchMode: rule.matchMode,
    must: rule.must.map(cloneCheck),
  };
}

function invalidPreviewResult(
  error: string,
  baselineFindingCount: number,
): RuleWhatIfPreviewResult {
  return {
    isValid: false,
    validationErrors: [error],
    simulatedAsActive: false,
    ruleSummary: null,
    previewFindings: [],
    addedFindings: [],
    resolvedFindings: [],
    baselineFindingCount,
    previewFindingCount: baselineFindingCount,
  };
}

/**
 * Evaluates a draft or edited governance rule against a W3C PROV graph in memory
 * and diffs its findings against currently active persisted rules (REQ-010).
 */
export function computeRuleWhatIfPreview(
  input: WhatIfPreviewInput,
): RuleWhatIfPreviewResult {
  const persistedSpecs = input.persistedRules.map(toGovernanceRuleSpec);
  const baseline = evaluateGovernanceRules(input.graph, persistedSpecs);

  const validation = validateRulePayload(input.draftRule);
  if (!validation.ok) {
    return invalidPreviewResult(validation.error, baseline.findings.length);
  }

  const normalizedDraftCode = validation.value.code;
  let matchedPersistedCode: string | null = null;

  if (input.originalCode === null) {
    if (persistedSpecs.some((rule) => rule.code === normalizedDraftCode)) {
      return invalidPreviewResult(
        `Rule code "${normalizedDraftCode}" already exists.`,
        baseline.findings.length,
      );
    }
  } else if (typeof input.originalCode === "string" && input.originalCode.trim().length > 0) {
    const normalizedOriginal = input.originalCode.trim().toUpperCase();
    matchedPersistedCode = persistedSpecs.some((rule) => rule.code === normalizedOriginal)
      ? normalizedOriginal
      : null;

    if (
      persistedSpecs.some(
        (rule) => rule.code === normalizedDraftCode && rule.code !== matchedPersistedCode,
      )
    ) {
      return invalidPreviewResult(
        `Rule code "${normalizedDraftCode}" already exists.`,
        baseline.findings.length,
      );
    }
  } else {
    matchedPersistedCode = persistedSpecs.some((rule) => rule.code === normalizedDraftCode)
      ? normalizedDraftCode
      : null;
  }

  // Promote only the edited draft rule so unrelated persisted drafts remain excluded.
  const simulatedAsActive = validation.value.status === "draft";
  const previewVersion =
    "version" in input.draftRule && typeof input.draftRule.version === "number"
      ? input.draftRule.version
      : 1;
  const previewDraftSpec: GovernanceRuleSpec = {
    code: validation.value.code,
    name: validation.value.name,
    category: validation.value.category,
    description: validation.value.description,
    severity: validation.value.severity,
    status: validation.value.status === "disabled" ? "disabled" : "active",
    version: previewVersion,
    target: validation.value.target,
    where: validation.value.where.map(cloneFilter),
    matchMode: validation.value.matchMode,
    must: validation.value.must.map(cloneCheck),
  };

  const previewSpecs =
    matchedPersistedCode !== null
      ? persistedSpecs.map((rule) =>
          rule.code === matchedPersistedCode ? previewDraftSpec : rule,
        )
      : [...persistedSpecs, previewDraftSpec];

  const preview = evaluateGovernanceRules(input.graph, previewSpecs);
  const rawSummary =
    preview.ruleSummaries.find((summary) => summary.code === normalizedDraftCode) ?? null;
  const ruleSummary: RuleEvaluationSummary | null = rawSummary
    ? { ...rawSummary, status: validation.value.status }
    : null;
  const previewFindings = preview.findings.filter(
    (finding) => finding.ruleCode === normalizedDraftCode,
  );

  // Use a sentinel identity for the edited rule so code renames do not look like delete+add.
  const baselineKey = (finding: GovernanceFinding): string =>
    `${matchedPersistedCode !== null && finding.ruleCode === matchedPersistedCode ? EDITED_RULE_IDENTITY : finding.ruleCode}::${finding.nodeId}`;
  const previewKey = (finding: GovernanceFinding): string =>
    `${matchedPersistedCode !== null && finding.ruleCode === normalizedDraftCode ? EDITED_RULE_IDENTITY : finding.ruleCode}::${finding.nodeId}`;

  const baselineKeySet = new Set(baseline.findings.map(baselineKey));
  const previewKeySet = new Set(preview.findings.map(previewKey));

  const addedFindings = preview.findings.filter(
    (finding) => !baselineKeySet.has(previewKey(finding)),
  );
  const resolvedFindings = baseline.findings.filter(
    (finding) => !previewKeySet.has(baselineKey(finding)),
  );

  return {
    isValid: true,
    validationErrors: [],
    simulatedAsActive,
    ruleSummary,
    previewFindings,
    addedFindings,
    resolvedFindings,
    baselineFindingCount: baseline.findings.length,
    previewFindingCount: preview.findings.length,
  };
}
