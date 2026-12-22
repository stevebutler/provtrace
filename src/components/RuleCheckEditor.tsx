import { useState } from "react";
import type { RuleCheckSpec, RuleFilterSpec } from "../../convex/lib/defaultRules";
import {
  ACTIVITY_TYPES,
  PROV_RELATION_TYPES,
  RULE_CHECK_KINDS,
  type RuleCheckKind,
} from "../../convex/lib/provTypes";
import {
  MAX_FILTER_FIELD_LENGTH,
  MAX_MUST_CHECKS,
  MAX_ROLE_LENGTH,
  MAX_WHERE_FILTERS,
  VALID_NODE_TYPES,
  VALID_RULE_TARGETS,
} from "../../convex/lib/ruleValidation";
import { PROV_RELATION_COLORS } from "../graph/provColors";
import {
  createDefaultCheck,
  formatFilterValueInput,
  parseFilterValueInput,
} from "../lib/ruleSentence";

const CHECK_KIND_LABELS: Record<RuleCheckKind, string> = {
  direct_relation: "Direct Relation (prov:*)",
  lineage_reaches: "Transitive Lineage Path",
  segregation_of_duties: "Segregation of Duties (4-Eyes)",
  actor_role_required: "Actor Role Required",
  temporal_order: "Temporal Order (Before Start)",
};

const FILTER_OPS: ReadonlyArray<{ value: RuleFilterSpec["op"]; label: string }> = [
  { value: "eq", label: "equals" },
  { value: "neq", label: "not equal" },
  { value: "includes", label: "includes" },
  { value: "in", label: "in list" },
];

const CONTROL_CLASSES =
  "rounded-[6px] border border-outline bg-surface-card px-2.5 py-1.5 text-label text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const CONTROL_MONO_CLASSES =
  "rounded-[6px] border border-outline bg-surface-card px-2.5 py-1.5 font-mono text-label text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const SECONDARY_BUTTON_CLASSES =
  "rounded-[6px] border border-outline bg-surface-card px-2.5 py-1 text-label font-medium text-ink hover:bg-surface-low disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function FilterValueInput({
  value,
  op,
  ariaLabel,
  onValueChange,
}: {
  value: unknown;
  op: RuleFilterSpec["op"];
  ariaLabel: string;
  onValueChange: (next: unknown) => void;
}) {
  const formatted = formatFilterValueInput(value, op);
  const [rawText, setRawText] = useState(formatted);
  const [lastSyncedOp, setLastSyncedOp] = useState(op);
  const [lastEmittedJson, setLastEmittedJson] = useState(() => JSON.stringify(value));

  const currentJson = JSON.stringify(value);
  if (op !== lastSyncedOp || currentJson !== lastEmittedJson) {
    setLastSyncedOp(op);
    setLastEmittedJson(currentJson);
    setRawText(formatted);
  }

  return (
    <input
      type="text"
      aria-label={ariaLabel}
      value={rawText}
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      placeholder={op === "in" ? "open, merged" : "value"}
      onChange={(e) => {
        const nextRaw = e.target.value;
        const parsed = parseFilterValueInput(nextRaw, op);
        setRawText(nextRaw);
        setLastEmittedJson(JSON.stringify(parsed));
        onValueChange(parsed);
      }}
      className={`flex-1 min-w-[120px] ${CONTROL_MONO_CLASSES}`}
    />
  );
}

interface FilterListEditorProps {
  filters: ReadonlyArray<RuleFilterSpec>;
  label: string;
  addLabel: string;
  showWherePrefix?: boolean;
  onChange: (next: RuleFilterSpec[]) => void;
}

function FilterListEditor({
  filters,
  label,
  addLabel,
  showWherePrefix = false,
  onChange,
}: FilterListEditorProps) {
  const updateFilter = (index: number, patch: Partial<RuleFilterSpec>) => {
    const next = filters.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const removeFilter = (index: number) => {
    onChange(filters.filter((_, idx) => idx !== index));
  };

  const addFilter = () => {
    if (filters.length >= MAX_WHERE_FILTERS) return;
    onChange([...filters, { field: "state", op: "eq", value: "merged" }]);
  };

  return (
    <div className="space-y-2">
      {filters.map((filter, idx) => (
        <div
          key={idx}
          className="flex flex-wrap items-center gap-2 rounded-[6px] border border-outline-subtle bg-surface-low p-2.5"
        >
          {showWherePrefix && (
            <span className="rounded-[6px] bg-surface-container px-2 py-1 font-mono text-label font-medium text-primary">
              WHERE
            </span>
          )}
          <input
            type="text"
            aria-label={`${label} ${idx + 1} field`}
            value={filter.field}
            maxLength={MAX_FILTER_FIELD_LENGTH}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="field"
            onChange={(e) => updateFilter(idx, { field: e.target.value })}
            className={`w-36 ${CONTROL_MONO_CLASSES}`}
          />
          <select
            aria-label={`${label} ${idx + 1} operator`}
            value={filter.op}
            onChange={(e) => {
              const nextOp = e.target.value as RuleFilterSpec["op"];
              const rawText = formatFilterValueInput(filter.value, filter.op);
              updateFilter(idx, {
                op: nextOp,
                value: parseFilterValueInput(rawText, nextOp),
              });
            }}
            className={CONTROL_CLASSES}
          >
            {FILTER_OPS.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </select>
          <FilterValueInput
            value={filter.value}
            op={filter.op}
            ariaLabel={`${label} ${idx + 1} value`}
            onValueChange={(next) => updateFilter(idx, { value: next })}
          />
          <button
            type="button"
            onClick={() => removeFilter(idx)}
            aria-label={`Remove ${label} ${idx + 1}`}
            className="rounded-[6px] border border-outline bg-surface-card px-2.5 py-1 text-label text-ink-muted hover:text-finding-high hover:border-finding-high cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Remove
          </button>
        </div>
      ))}

      <button
        type="button"
        disabled={filters.length >= MAX_WHERE_FILTERS}
        onClick={addFilter}
        className={SECONDARY_BUTTON_CLASSES}
      >
        + {addLabel} ({filters.length}/{MAX_WHERE_FILTERS})
      </button>
    </div>
  );
}

interface TargetTypePillsProps {
  selected: ReadonlyArray<string>;
  requireNonEmpty: boolean;
  label: string;
  onChange: (next: string[]) => void;
}

function TargetTypePills({
  selected,
  requireNonEmpty,
  label,
  onChange,
}: TargetTypePillsProps) {
  const toggleType = (typeName: string) => {
    const isSelected = selected.includes(typeName);
    if (isSelected) {
      if (requireNonEmpty && selected.length <= 1) return;
      onChange(selected.filter((t) => t !== typeName));
    } else {
      onChange([...selected, typeName]);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="text-label font-medium text-ink-muted">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {VALID_NODE_TYPES.map((typeName) => {
          const active = selected.includes(typeName);
          const lockedLast = active && requireNonEmpty && selected.length <= 1;
          return (
            <button
              key={typeName}
              type="button"
              aria-pressed={active}
              disabled={lockedLast}
              onClick={() => toggleType(typeName)}
              className={`px-2.5 py-1 rounded-full text-label font-mono border transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "border-prov-entity bg-prov-entity-surface text-prov-entity"
                  : "border-outline bg-surface-low text-ink-muted hover:text-ink hover:bg-surface-container"
              }`}
            >
              {typeName}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function parseOptionalInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 0) return undefined;
  return num;
}

export interface RuleCheckEditorProps {
  target: string;
  where: ReadonlyArray<RuleFilterSpec>;
  matchMode: "all" | "any";
  must: ReadonlyArray<RuleCheckSpec>;
  onChangeTarget: (target: string) => void;
  onChangeWhere: (where: RuleFilterSpec[]) => void;
  onChangeMatchMode: (matchMode: "all" | "any") => void;
  onChangeMust: (must: RuleCheckSpec[]) => void;
}

/** Flat sentence-block editor for Target Scope and Governance Checks (REQ-009, REQ-015). */
export function RuleCheckEditor({
  target,
  where,
  matchMode,
  must,
  onChangeTarget,
  onChangeWhere,
  onChangeMatchMode,
  onChangeMust,
}: RuleCheckEditorProps) {
  const updateCheck = (index: number, nextCheck: RuleCheckSpec) => {
    onChangeMust(must.map((c, idx) => (idx === index ? nextCheck : c)));
  };

  const updateCheckParam = (index: number, patch: Record<string, unknown>) => {
    const current = must[index];
    const nextParams = { ...current.params, ...patch };
    for (const [k, v] of Object.entries(nextParams)) {
      if (v === undefined) delete nextParams[k];
    }
    updateCheck(index, { kind: current.kind, params: nextParams });
  };

  const addCheck = () => {
    if (must.length >= MAX_MUST_CHECKS) return;
    onChangeMust([...must, createDefaultCheck("direct_relation")]);
  };

  const removeCheck = (index: number) => {
    if (must.length <= 1) return;
    onChangeMust(must.filter((_, idx) => idx !== index));
  };

  return (
    <>
      {/* Target Scope: FOR EVERY target + where filters */}
      <section
        aria-labelledby="target-scope-heading"
        className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 space-y-3"
      >
        <h3 id="target-scope-heading" className="font-headline text-title font-semibold text-ink">
          Target Scope
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-[6px] bg-surface-container font-mono text-label font-medium text-primary">
            FOR EVERY
          </span>
          <select
            aria-label="Target node type"
            value={target}
            onChange={(e) => onChangeTarget(e.target.value)}
            className="rounded-[6px] border border-prov-entity bg-prov-entity-surface px-2.5 py-1.5 font-mono text-label font-medium text-prov-entity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {VALID_RULE_TARGETS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <span className="text-body text-ink-muted">where all of the following match:</span>
        </div>

        <FilterListEditor
          filters={where}
          label="target filter"
          addLabel="Add Filter"
          showWherePrefix
          onChange={onChangeWhere}
        />
      </section>

      {/* Governance Checks: MUST SATISFY flat blocks */}
      <section
        aria-labelledby="governance-checks-heading"
        className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="governance-checks-heading"
              className="font-headline text-title font-semibold text-ink"
            >
              Governance Checks
            </h3>
            <span className="px-2.5 py-1 rounded-[6px] bg-surface-container font-mono text-label font-medium text-primary">
              MUST SATISFY
            </span>
            <select
              aria-label="Check match mode"
              value={matchMode}
              onChange={(e) => onChangeMatchMode(e.target.value as "all" | "any")}
              className={`${CONTROL_CLASSES} font-medium`}
            >
              <option value="all">ALL checks (AND)</option>
              <option value="any">ANY check (OR)</option>
            </select>
          </div>
          <span className="text-label text-ink-muted font-mono tabular-nums">
            {must.length}/{MAX_MUST_CHECKS} check(s)
          </span>
        </div>

        <div className="divide-y divide-outline-subtle">
          {must.map((check, idx) => {
            const p = check.params;
            return (
              <div key={idx} className="pt-4 first:pt-1 pb-4 last:pb-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-label text-ink-muted font-mono tabular-nums">
                      #{idx + 1}
                    </span>
                    <select
                      aria-label={`Check ${idx + 1} kind`}
                      value={check.kind}
                      onChange={(e) =>
                        updateCheck(idx, createDefaultCheck(e.target.value as RuleCheckKind))
                      }
                      className={`${CONTROL_CLASSES} font-medium`}
                    >
                      {RULE_CHECK_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {CHECK_KIND_LABELS[kind]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={must.length <= 1}
                    onClick={() => removeCheck(idx)}
                    aria-label={`Remove check ${idx + 1}`}
                    className="rounded-[6px] border border-outline bg-surface-card px-2.5 py-1 text-label text-ink-muted hover:text-finding-high hover:border-finding-high disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    Remove
                  </button>
                </div>

                {check.kind === "direct_relation" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Direction</span>
                        <select
                          value={String(p.direction ?? "outgoing")}
                          onChange={(e) => updateCheckParam(idx, { direction: e.target.value })}
                          className={CONTROL_MONO_CLASSES}
                        >
                          <option value="outgoing">outgoing</option>
                          <option value="incoming">incoming</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Relation</span>
                        <select
                          value={String(p.relation ?? "used")}
                          onChange={(e) => updateCheckParam(idx, { relation: e.target.value })}
                          className={CONTROL_MONO_CLASSES}
                        >
                          {PROV_RELATION_TYPES.map((rel) => (
                            <option key={rel} value={rel}>
                              prov:{rel}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Role (opt)</span>
                        <input
                          type="text"
                          value={typeof p.role === "string" ? p.role : ""}
                          maxLength={MAX_ROLE_LENGTH}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="any"
                          onChange={(e) =>
                            updateCheckParam(idx, {
                              role: e.target.value.trim() === "" ? undefined : e.target.value,
                            })
                          }
                          className={`w-32 ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Min</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.minCount === "number" ? p.minCount : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, { minCount: parseOptionalInt(e.target.value) ?? 0 })
                          }
                          className={`w-20 tabular-nums ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Max (opt)</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.maxCount === "number" ? p.maxCount : ""}
                          placeholder="∞"
                          onChange={(e) =>
                            updateCheckParam(idx, { maxCount: parseOptionalInt(e.target.value) })
                          }
                          className={`w-20 tabular-nums ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                    </div>
                    <TargetTypePills
                      label="Target Node Types (leave empty for any)"
                      selected={Array.isArray(p.targetTypes) ? (p.targetTypes as string[]) : []}
                      requireNonEmpty={false}
                      onChange={(next) =>
                        updateCheckParam(idx, {
                          targetTypes: next.length > 0 ? next : undefined,
                        })
                      }
                    />
                  </div>
                )}

                {check.kind === "lineage_reaches" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Direction</span>
                        <select
                          value={String(p.direction ?? "downstream")}
                          onChange={(e) => updateCheckParam(idx, { direction: e.target.value })}
                          className={CONTROL_MONO_CLASSES}
                        >
                          <option value="upstream">upstream</option>
                          <option value="downstream">downstream</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Min</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.minCount === "number" ? p.minCount : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, { minCount: parseOptionalInt(e.target.value) ?? 0 })
                          }
                          className={`w-20 tabular-nums ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Max (opt)</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.maxCount === "number" ? p.maxCount : ""}
                          placeholder="∞"
                          onChange={(e) =>
                            updateCheckParam(idx, { maxCount: parseOptionalInt(e.target.value) })
                          }
                          className={`w-20 tabular-nums ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                    </div>
                    <TargetTypePills
                      label="Reached Node Types (at least one required)"
                      selected={
                        Array.isArray(p.targetTypes) ? (p.targetTypes as string[]) : ["CommitActivity"]
                      }
                      requireNonEmpty
                      onChange={(next) => updateCheckParam(idx, { targetTypes: next })}
                    />
                    <div className="space-y-1.5">
                      <div className="text-label font-medium text-ink-muted">
                        Reached Node Filters (optional)
                      </div>
                      <FilterListEditor
                        filters={Array.isArray(p.where) ? (p.where as RuleFilterSpec[]) : []}
                        label={`check ${idx + 1} filter`}
                        addLabel="Add Reached Filter"
                        onChange={(next) => updateCheckParam(idx, { where: next })}
                      />
                    </div>
                  </div>
                )}

                {check.kind === "segregation_of_duties" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Role A</span>
                        <input
                          type="text"
                          value={String(p.roleA ?? "reviewer")}
                          maxLength={MAX_ROLE_LENGTH}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          onChange={(e) => updateCheckParam(idx, { roleA: e.target.value })}
                          className={`w-32 ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Exclude Role</span>
                        <input
                          type="text"
                          value={String(p.excludeRole ?? "author")}
                          maxLength={MAX_ROLE_LENGTH}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          onChange={(e) => updateCheckParam(idx, { excludeRole: e.target.value })}
                          className={`w-32 ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Min Distinct</span>
                        <input
                          type="number"
                          min={1}
                          value={typeof p.minDistinct === "number" ? p.minDistinct : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, {
                              minDistinct: Math.max(1, parseOptionalInt(e.target.value) ?? 1),
                            })
                          }
                          className={`w-20 tabular-nums ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-body text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.followDelegation !== false}
                        onChange={(e) =>
                          updateCheckParam(idx, { followDelegation: e.target.checked })
                        }
                        className="h-4 w-4 rounded-[4px] accent-primary"
                      />
                      <span>
                        Follow{" "}
                        <code
                          className="font-mono text-label font-medium"
                          style={{ color: PROV_RELATION_COLORS.actedOnBehalfOf.stroke }}
                        >
                          actedOnBehalfOf
                        </code>{" "}
                        (Git aliases &amp; AI agents)
                      </span>
                    </label>
                  </div>
                )}

                {check.kind === "actor_role_required" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Activity Type</span>
                        <select
                          value={String(p.activityType ?? "ReleaseApproval")}
                          onChange={(e) => updateCheckParam(idx, { activityType: e.target.value })}
                          className={CONTROL_MONO_CLASSES}
                        >
                          {ACTIVITY_TYPES.map((typeName) => (
                            <option key={typeName} value={typeName}>
                              {typeName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">Required Role</span>
                        <input
                          type="text"
                          value={String(p.requiredRole ?? "QA")}
                          maxLength={MAX_ROLE_LENGTH}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          onChange={(e) => updateCheckParam(idx, { requiredRole: e.target.value })}
                          className={`w-32 ${CONTROL_MONO_CLASSES}`}
                        />
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-body text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.mustPrecedeTarget === true}
                        onChange={(e) =>
                          updateCheckParam(idx, { mustPrecedeTarget: e.target.checked })
                        }
                        className="h-4 w-4 rounded-[4px] accent-primary"
                      />
                      <span>Must end before target starts</span>
                    </label>
                  </div>
                )}

                {check.kind === "temporal_order" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-label font-medium text-ink-muted">
                          Upstream Activity
                        </span>
                        <select
                          value={String(p.upstreamType ?? "FormalVerification")}
                          onChange={(e) => updateCheckParam(idx, { upstreamType: e.target.value })}
                          className={CONTROL_MONO_CLASSES}
                        >
                          {ACTIVITY_TYPES.map((typeName) => (
                            <option key={typeName} value={typeName}>
                              {typeName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="font-mono text-label px-2.5 py-1.5 rounded-[6px] border border-outline-subtle bg-surface-low text-ink-muted">
                        ended_before_target_started
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-label font-medium text-ink-muted">
                        Upstream Activity Filters (optional)
                      </div>
                      <FilterListEditor
                        filters={Array.isArray(p.where) ? (p.where as RuleFilterSpec[]) : []}
                        label={`check ${idx + 1} upstream filter`}
                        addLabel="Add Upstream Filter"
                        onChange={(next) => updateCheckParam(idx, { where: next })}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={must.length >= MAX_MUST_CHECKS}
          onClick={addCheck}
          className={SECONDARY_BUTTON_CLASSES}
        >
          + Add Check Block ({must.length}/{MAX_MUST_CHECKS})
        </button>
      </section>
    </>
  );
}
