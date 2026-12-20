import type { GovernanceRuleSpec, RuleCheckSpec, RuleFilterSpec } from "./defaultRules";
import {
  ACTIVITY_TYPES,
  AGENT_TYPES,
  ENTITY_TYPES,
  PROV_RELATION_TYPES,
  RULE_CHECK_KINDS,
  RULE_SEVERITIES,
  RULE_STATUSES,
  type RuleCheckKind,
  type RuleRevisionAction,
  type RuleSeverity,
  type RuleStatus,
} from "./provTypes";

export const MAX_RULES_PER_WORKSPACE = 30;
export const MAX_WHERE_FILTERS = 8;
export const MAX_MUST_CHECKS = 8;
export const MAX_RULE_CODE_LENGTH = 24;
export const MAX_RULE_NAME_LENGTH = 100;
export const MAX_RULE_CATEGORY_LENGTH = 60;
export const MAX_RULE_DESCRIPTION_LENGTH = 500;
export const MAX_CHANGE_NOTE_LENGTH = 240;
export const MAX_FILTER_FIELD_LENGTH = 64;
export const MAX_FILTER_STRING_VALUE_LENGTH = 120;
export const MAX_FILTER_IN_ITEMS = 20;
export const MAX_ROLE_LENGTH = 48;
export const MAX_REVISION_SUMMARY_LENGTH = 300;
export const RULE_CODE_REGEX = /^[A-Z][A-Z0-9-]{1,23}$/;

export const VALID_RULE_TARGETS: readonly string[] = [...ENTITY_TYPES, ...ACTIVITY_TYPES];
export const VALID_NODE_TYPES: readonly string[] = [
  ...ENTITY_TYPES,
  ...ACTIVITY_TYPES,
  ...AGENT_TYPES,
];

const VALID_FILTER_OPS = new Set<string>(["eq", "neq", "includes", "in"]);
const VALID_RELATIONS = new Set<string>(PROV_RELATION_TYPES);
const VALID_ACTIVITY_TYPES = new Set<string>(ACTIVITY_TYPES);
const VALID_TARGET_TYPES = new Set<string>(VALID_RULE_TARGETS);
const VALID_ALL_NODE_TYPES = new Set<string>(VALID_NODE_TYPES);
const VALID_SEVERITIES = new Set<string>(RULE_SEVERITIES);
const VALID_STATUSES = new Set<string>(RULE_STATUSES);
const VALID_CHECK_KINDS = new Set<string>(RULE_CHECK_KINDS);

export interface RulePayloadInput {
  code: string;
  name: string;
  category: string;
  description: string;
  severity: RuleSeverity;
  status: RuleStatus;
  target: string;
  where: ReadonlyArray<RuleFilterSpec>;
  matchMode: "all" | "any";
  must: ReadonlyArray<RuleCheckSpec>;
  changeNote?: string;
}

export interface ValidatedRulePayload
  extends Omit<GovernanceRuleSpec, "version" | "where" | "must"> {
  where: RuleFilterSpec[];
  must: RuleCheckSpec[];
  changeNote?: string;
}

type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function validateNonEmptyString(
  raw: unknown,
  label: string,
  maxLength: number,
): ValidationResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, error: `${label} must be a string.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: `${label} cannot be empty.` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${label} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

function validateTargetTypes(
  raw: unknown,
  label: string,
  required: boolean,
): ValidationResult<string[] | undefined> {
  if (raw === undefined) {
    return required
      ? { ok: false, error: `${label} is required.` }
      : { ok: true, value: undefined };
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, error: `${label} must be a non-empty array.` };
  }
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !VALID_ALL_NODE_TYPES.has(item)) {
      return { ok: false, error: `${label} contains unknown node type: ${String(item)}.` };
    }
    cleaned.push(item);
  }
  return { ok: true, value: cleaned };
}

function validateCountBounds(
  params: Record<string, unknown>,
  label: string,
): ValidationResult<{ minCount?: number; maxCount?: number }> {
  const { minCount, maxCount } = params;
  if (minCount !== undefined && !isNonNegativeInt(minCount)) {
    return { ok: false, error: `${label}.minCount must be a non-negative integer.` };
  }
  if (maxCount !== undefined && !isNonNegativeInt(maxCount)) {
    return { ok: false, error: `${label}.maxCount must be a non-negative integer.` };
  }
  if (
    typeof minCount === "number" &&
    typeof maxCount === "number" &&
    minCount > maxCount
  ) {
    return { ok: false, error: `${label}.minCount cannot exceed maxCount.` };
  }
  return { ok: true, value: { minCount, maxCount } };
}

function validateFilterPrimitive(
  raw: unknown,
  label: string,
): ValidationResult<string | number | boolean | null> {
  if (raw === null || typeof raw === "boolean") {
    return { ok: true, value: raw };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      return { ok: false, error: `${label} must be a finite number.` };
    }
    return { ok: true, value: raw };
  }
  if (typeof raw === "string") {
    if (raw.length > MAX_FILTER_STRING_VALUE_LENGTH) {
      return {
        ok: false,
        error: `${label} must be at most ${MAX_FILTER_STRING_VALUE_LENGTH} characters.`,
      };
    }
    return { ok: true, value: raw };
  }
  return {
    ok: false,
    error: `${label} must be a string, finite number, boolean, or null.`,
  };
}

function validateFilterValue(
  op: RuleFilterSpec["op"],
  raw: unknown,
  label: string,
): ValidationResult<unknown> {
  if (op === "in") {
    if (!Array.isArray(raw)) {
      return { ok: false, error: `${label} must be an array for op "in".` };
    }
    if (raw.length > MAX_FILTER_IN_ITEMS) {
      return { ok: false, error: `${label} supports at most ${MAX_FILTER_IN_ITEMS} items.` };
    }
    const items: Array<string | number | boolean | null> = [];
    for (let i = 0; i < raw.length; i++) {
      const itemRes = validateFilterPrimitive(raw[i], `${label}[${i}]`);
      if (!itemRes.ok) return itemRes;
      items.push(itemRes.value);
    }
    return { ok: true, value: items };
  }
  return validateFilterPrimitive(raw, label);
}

function validateFilterList(
  raw: unknown,
  label: string,
): ValidationResult<RuleFilterSpec[]> {
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${label} must be an array.` };
  }
  if (raw.length > MAX_WHERE_FILTERS) {
    return { ok: false, error: `${label} supports at most ${MAX_WHERE_FILTERS} clauses.` };
  }
  const filters: RuleFilterSpec[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: `${label}[${i}] must be an object.` };
    }
    const candidate = entry as Record<string, unknown>;
    const fieldRes = validateNonEmptyString(
      candidate.field,
      `${label}[${i}].field`,
      MAX_FILTER_FIELD_LENGTH,
    );
    if (!fieldRes.ok) return fieldRes;
    if (typeof candidate.op !== "string" || !VALID_FILTER_OPS.has(candidate.op)) {
      return { ok: false, error: `${label}[${i}].op is invalid: ${String(candidate.op)}.` };
    }
    if (candidate.value === undefined) {
      return { ok: false, error: `${label}[${i}].value is required.` };
    }
    const op = candidate.op as RuleFilterSpec["op"];
    const valueRes = validateFilterValue(op, candidate.value, `${label}[${i}].value`);
    if (!valueRes.ok) return valueRes;
    filters.push({
      field: fieldRes.value,
      op,
      value: valueRes.value,
    });
  }
  return { ok: true, value: filters };
}

function validateCheckParams(
  kind: RuleCheckKind,
  rawParams: unknown,
  label: string,
): ValidationResult<Record<string, unknown>> {
  if (!rawParams || typeof rawParams !== "object" || Array.isArray(rawParams)) {
    return { ok: false, error: `${label}.params must be an object.` };
  }
  const params = rawParams as Record<string, unknown>;

  switch (kind) {
    case "direct_relation": {
      if (typeof params.relation !== "string" || !VALID_RELATIONS.has(params.relation)) {
        return {
          ok: false,
          error: `${label}.relation is invalid: ${String(params.relation)}.`,
        };
      }
      if (
        params.direction !== undefined &&
        params.direction !== "outgoing" &&
        params.direction !== "incoming"
      ) {
        return { ok: false, error: `${label}.direction must be "outgoing" or "incoming".` };
      }
      const targets = validateTargetTypes(params.targetTypes, `${label}.targetTypes`, false);
      if (!targets.ok) return targets;
      let role: string | undefined;
      if (params.role !== undefined) {
        const roleRes = validateNonEmptyString(params.role, `${label}.role`, MAX_ROLE_LENGTH);
        if (!roleRes.ok) return roleRes;
        role = roleRes.value;
      }
      const bounds = validateCountBounds(params, label);
      if (!bounds.ok) return bounds;
      return {
        ok: true,
        value: {
          relation: params.relation,
          ...(params.direction !== undefined ? { direction: params.direction } : {}),
          ...(targets.value !== undefined ? { targetTypes: targets.value } : {}),
          ...(role !== undefined ? { role } : {}),
          ...(bounds.value.minCount !== undefined ? { minCount: bounds.value.minCount } : {}),
          ...(bounds.value.maxCount !== undefined ? { maxCount: bounds.value.maxCount } : {}),
        },
      };
    }

    case "lineage_reaches": {
      if (params.direction !== "upstream" && params.direction !== "downstream") {
        return { ok: false, error: `${label}.direction must be "upstream" or "downstream".` };
      }
      const targets = validateTargetTypes(params.targetTypes, `${label}.targetTypes`, true);
      if (!targets.ok) return targets;
      let where: RuleFilterSpec[] | undefined;
      if (params.where !== undefined) {
        const whereRes = validateFilterList(params.where, `${label}.where`);
        if (!whereRes.ok) return whereRes;
        where = whereRes.value;
      }
      const bounds = validateCountBounds(params, label);
      if (!bounds.ok) return bounds;
      return {
        ok: true,
        value: {
          direction: params.direction,
          targetTypes: targets.value,
          ...(where !== undefined ? { where } : {}),
          ...(bounds.value.minCount !== undefined ? { minCount: bounds.value.minCount } : {}),
          ...(bounds.value.maxCount !== undefined ? { maxCount: bounds.value.maxCount } : {}),
        },
      };
    }

    case "segregation_of_duties": {
      const roleA = validateNonEmptyString(params.roleA, `${label}.roleA`, MAX_ROLE_LENGTH);
      if (!roleA.ok) return roleA;
      const excludeRole = validateNonEmptyString(
        params.excludeRole,
        `${label}.excludeRole`,
        MAX_ROLE_LENGTH,
      );
      if (!excludeRole.ok) return excludeRole;
      if (
        params.followDelegation !== undefined &&
        typeof params.followDelegation !== "boolean"
      ) {
        return { ok: false, error: `${label}.followDelegation must be a boolean.` };
      }
      if (
        params.minDistinct !== undefined &&
        (!isNonNegativeInt(params.minDistinct) || params.minDistinct < 1)
      ) {
        return { ok: false, error: `${label}.minDistinct must be an integer >= 1.` };
      }
      return {
        ok: true,
        value: {
          roleA: roleA.value,
          excludeRole: excludeRole.value,
          ...(params.followDelegation !== undefined
            ? { followDelegation: params.followDelegation }
            : {}),
          ...(params.minDistinct !== undefined ? { minDistinct: params.minDistinct } : {}),
        },
      };
    }

    case "actor_role_required": {
      if (
        typeof params.activityType !== "string" ||
        !VALID_ACTIVITY_TYPES.has(params.activityType)
      ) {
        return {
          ok: false,
          error: `${label}.activityType is invalid: ${String(params.activityType)}.`,
        };
      }
      const role = validateNonEmptyString(
        params.requiredRole,
        `${label}.requiredRole`,
        MAX_ROLE_LENGTH,
      );
      if (!role.ok) return role;
      if (
        params.mustPrecedeTarget !== undefined &&
        typeof params.mustPrecedeTarget !== "boolean"
      ) {
        return { ok: false, error: `${label}.mustPrecedeTarget must be a boolean.` };
      }
      return {
        ok: true,
        value: {
          activityType: params.activityType,
          requiredRole: role.value,
          ...(params.mustPrecedeTarget !== undefined
            ? { mustPrecedeTarget: params.mustPrecedeTarget }
            : {}),
        },
      };
    }

    case "temporal_order": {
      if (
        typeof params.upstreamType !== "string" ||
        !VALID_ACTIVITY_TYPES.has(params.upstreamType)
      ) {
        return {
          ok: false,
          error: `${label}.upstreamType is invalid: ${String(params.upstreamType)}.`,
        };
      }
      let where: RuleFilterSpec[] | undefined;
      if (params.where !== undefined) {
        const whereRes = validateFilterList(params.where, `${label}.where`);
        if (!whereRes.ok) return whereRes;
        where = whereRes.value;
      }
      if (
        params.relation !== undefined &&
        params.relation !== "ended_before_target_started"
      ) {
        return {
          ok: false,
          error: `${label}.relation must be "ended_before_target_started".`,
        };
      }
      return {
        ok: true,
        value: {
          upstreamType: params.upstreamType,
          ...(where !== undefined ? { where } : {}),
          ...(params.relation !== undefined ? { relation: params.relation } : {}),
        },
      };
    }

    default:
      return { ok: false, error: `Unsupported check kind: ${String(kind)}.` };
  }
}

export function validateChangeNote(
  raw: unknown,
): ValidationResult<string | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  if (typeof raw !== "string") {
    return { ok: false, error: "Change note must be a string." };
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_CHANGE_NOTE_LENGTH) {
    return {
      ok: false,
      error: `Change note must be at most ${MAX_CHANGE_NOTE_LENGTH} characters.`,
    };
  }
  return { ok: true, value: trimmed.length > 0 ? trimmed : undefined };
}

/** Validates and normalizes a declarative 5-block governance rule payload (REQ-011). */
export function validateRulePayload(
  input: RulePayloadInput,
): ValidationResult<ValidatedRulePayload> {
  if (typeof input.code !== "string") {
    return { ok: false, error: "Rule code must be a string." };
  }
  const code = input.code.trim().toUpperCase();
  if (code.length > MAX_RULE_CODE_LENGTH || !RULE_CODE_REGEX.test(code)) {
    return {
      ok: false,
      error: `Rule code must match ${RULE_CODE_REGEX.source} (e.g. GOV-007).`,
    };
  }

  const name = validateNonEmptyString(input.name, "Rule name", MAX_RULE_NAME_LENGTH);
  if (!name.ok) return name;

  const category = validateNonEmptyString(
    input.category,
    "Category",
    MAX_RULE_CATEGORY_LENGTH,
  );
  if (!category.ok) return category;

  const description = validateNonEmptyString(
    input.description,
    "Description",
    MAX_RULE_DESCRIPTION_LENGTH,
  );
  if (!description.ok) return description;

  if (!VALID_SEVERITIES.has(input.severity)) {
    return { ok: false, error: `Invalid severity: ${String(input.severity)}.` };
  }
  if (!VALID_STATUSES.has(input.status)) {
    return { ok: false, error: `Invalid status: ${String(input.status)}.` };
  }
  if (input.matchMode !== "all" && input.matchMode !== "any") {
    return { ok: false, error: `matchMode must be "all" or "any".` };
  }
  if (!VALID_TARGET_TYPES.has(input.target)) {
    return { ok: false, error: `Invalid rule target type: ${String(input.target)}.` };
  }

  const where = validateFilterList(input.where, "where");
  if (!where.ok) return where;

  if (!Array.isArray(input.must) || input.must.length === 0) {
    return { ok: false, error: "Rule must include at least one check clause." };
  }
  if (input.must.length > MAX_MUST_CHECKS) {
    return { ok: false, error: `must supports at most ${MAX_MUST_CHECKS} clauses.` };
  }

  const must: RuleCheckSpec[] = [];
  for (let i = 0; i < input.must.length; i++) {
    const check = input.must[i];
    if (!check || typeof check !== "object") {
      return { ok: false, error: `must[${i}] must be an object.` };
    }
    if (!VALID_CHECK_KINDS.has(check.kind)) {
      return { ok: false, error: `must[${i}].kind is invalid: ${String(check.kind)}.` };
    }
    const paramsRes = validateCheckParams(check.kind, check.params, `must[${i}]`);
    if (!paramsRes.ok) return paramsRes;
    must.push({ kind: check.kind, params: paramsRes.value });
  }

  const changeNoteRes = validateChangeNote(input.changeNote);
  if (!changeNoteRes.ok) return changeNoteRes;
  const changeNote = changeNoteRes.value;

  return {
    ok: true,
    value: {
      code,
      name: name.value,
      category: category.value,
      description: description.value,
      severity: input.severity,
      status: input.status,
      target: input.target,
      where: where.value,
      matchMode: input.matchMode,
      must,
      ...(changeNote !== undefined ? { changeNote } : {}),
    },
  };
}

/** Rejects creating a new rule once a workspace reaches MAX_RULES_PER_WORKSPACE. */
export function validateWorkspaceRuleCount(
  existingCount: number,
): { ok: true } | { ok: false; error: string } {
  if (existingCount >= MAX_RULES_PER_WORKSPACE) {
    return {
      ok: false,
      error: `Workspace already has the maximum of ${MAX_RULES_PER_WORKSPACE} rules.`,
    };
  }
  return { ok: true };
}

/** Formats a bounded, present-tense audit summary for a RuleRevision record (REQ-012). */
export function formatRevisionSummary(input: {
  action: RuleRevisionAction;
  ruleCode: string;
  version: number;
  changeNote?: string;
  detail?: string;
}): string {
  const actionVerb =
    input.action === "created"
      ? "Created"
      : input.action === "updated"
        ? "Updated"
        : input.action === "status_changed"
          ? "Changed status for"
          : "Deleted";

  const base = `${actionVerb} ${input.ruleCode} (v${input.version})`;
  const suffix = input.detail?.trim() ? `: ${input.detail.trim()}` : "";
  const note = input.changeNote?.trim() ? ` — ${input.changeNote.trim()}` : "";
  const combined = `${base}${suffix}${note}`;

  return combined.length > MAX_REVISION_SUMMARY_LENGTH
    ? `${combined.slice(0, MAX_REVISION_SUMMARY_LENGTH - 3)}...`
    : combined;
}
