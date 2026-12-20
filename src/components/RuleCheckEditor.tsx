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
      placeholder={op === "in" ? "open, merged" : "value"}
      onChange={(e) => {
        const nextRaw = e.target.value;
        const parsed = parseFilterValueInput(nextRaw, op);
        setRawText(nextRaw);
        setLastEmittedJson(JSON.stringify(parsed));
        onValueChange(parsed);
      }}
      className="flex-1 min-w-[120px] rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100"
    />
  );
}

interface FilterListEditorProps {
  filters: ReadonlyArray<RuleFilterSpec>;
  label: string;
  addLabel: string;
  onChange: (next: RuleFilterSpec[]) => void;
}

function FilterListEditor({ filters, label, addLabel, onChange }: FilterListEditorProps) {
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
          className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2"
        >
          <input
            type="text"
            aria-label={`${label} ${idx + 1} field`}
            value={filter.field}
            maxLength={MAX_FILTER_FIELD_LENGTH}
            placeholder="field"
            onChange={(e) => updateFilter(idx, { field: e.target.value })}
            className="w-36 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100"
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
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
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
            className="px-2 py-1 rounded border border-slate-700 text-xs text-slate-400 hover:text-rose-300 hover:border-rose-500/40 cursor-pointer"
          >
            Remove
          </button>
        </div>
      ))}

      <button
        type="button"
        disabled={filters.length >= MAX_WHERE_FILTERS}
        onClick={addFilter}
        className="text-xs px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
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
    <div className="space-y-1">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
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
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                active
                  ? "border-sky-400 bg-sky-500/20 text-sky-200"
                  : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500"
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

/** Structured English sentence-block editor for Band 1 (FOR EVERY) and Band 2 (MUST SATISFY) (REQ-009). */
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
    <div className="space-y-4">
      {/* Band 1: FOR EVERY target + where filters */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/40">
            FOR EVERY
          </span>
          <select
            aria-label="Target node type"
            value={target}
            onChange={(e) => onChangeTarget(e.target.value)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-mono font-semibold text-slate-100"
          >
            {VALID_RULE_TARGETS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <span className="text-slate-400">where all of the following match:</span>
        </div>

        <FilterListEditor
          filters={where}
          label="target filter"
          addLabel="Add Filter"
          onChange={onChangeWhere}
        />
      </div>

      {/* Band 2: MUST SATISFY check blocks */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/40">
              MUST SATISFY
            </span>
            <select
              aria-label="Check match mode"
              value={matchMode}
              onChange={(e) => onChangeMatchMode(e.target.value as "all" | "any")}
              className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-100"
            >
              <option value="all">ALL checks (AND)</option>
              <option value="any">ANY check (OR)</option>
            </select>
          </div>
          <span className="text-slate-400 font-mono">
            {must.length}/{MAX_MUST_CHECKS} check(s)
          </span>
        </div>

        <div className="space-y-3">
          {must.map((check, idx) => {
            const p = check.params;
            return (
              <div
                key={idx}
                className="rounded-lg border border-slate-700/80 bg-slate-950/70 p-3 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 font-mono">#{idx + 1}</span>
                    <select
                      aria-label={`Check ${idx + 1} kind`}
                      value={check.kind}
                      onChange={(e) =>
                        updateCheck(idx, createDefaultCheck(e.target.value as RuleCheckKind))
                      }
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-100"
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
                    className="px-2 py-1 rounded border border-slate-700 text-xs text-slate-400 hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-40 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>

                {check.kind === "direct_relation" && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Direction</span>
                        <select
                          value={String(p.direction ?? "outgoing")}
                          onChange={(e) => updateCheckParam(idx, { direction: e.target.value })}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        >
                          <option value="outgoing">outgoing</option>
                          <option value="incoming">incoming</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Relation</span>
                        <select
                          value={String(p.relation ?? "used")}
                          onChange={(e) => updateCheckParam(idx, { relation: e.target.value })}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        >
                          {PROV_RELATION_TYPES.map((rel) => (
                            <option key={rel} value={rel}>
                              prov:{rel}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Role (opt)</span>
                        <input
                          type="text"
                          value={typeof p.role === "string" ? p.role : ""}
                          maxLength={MAX_ROLE_LENGTH}
                          placeholder="any"
                          onChange={(e) =>
                            updateCheckParam(idx, {
                              role: e.target.value.trim() === "" ? undefined : e.target.value,
                            })
                          }
                          className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Min</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.minCount === "number" ? p.minCount : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, { minCount: parseOptionalInt(e.target.value) ?? 0 })
                          }
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Max (opt)</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.maxCount === "number" ? p.maxCount : ""}
                          placeholder="∞"
                          onChange={(e) =>
                            updateCheckParam(idx, { maxCount: parseOptionalInt(e.target.value) })
                          }
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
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
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Direction</span>
                        <select
                          value={String(p.direction ?? "downstream")}
                          onChange={(e) => updateCheckParam(idx, { direction: e.target.value })}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        >
                          <option value="upstream">upstream</option>
                          <option value="downstream">downstream</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Min</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.minCount === "number" ? p.minCount : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, { minCount: parseOptionalInt(e.target.value) ?? 0 })
                          }
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Max (opt)</span>
                        <input
                          type="number"
                          min={0}
                          value={typeof p.maxCount === "number" ? p.maxCount : ""}
                          placeholder="∞"
                          onChange={(e) =>
                            updateCheckParam(idx, { maxCount: parseOptionalInt(e.target.value) })
                          }
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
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
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-400">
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
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Role A</span>
                        <input
                          type="text"
                          value={String(p.roleA ?? "reviewer")}
                          maxLength={MAX_ROLE_LENGTH}
                          onChange={(e) => updateCheckParam(idx, { roleA: e.target.value })}
                          className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Exclude Role</span>
                        <input
                          type="text"
                          value={String(p.excludeRole ?? "author")}
                          maxLength={MAX_ROLE_LENGTH}
                          onChange={(e) => updateCheckParam(idx, { excludeRole: e.target.value })}
                          className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Min Distinct</span>
                        <input
                          type="number"
                          min={1}
                          value={typeof p.minDistinct === "number" ? p.minDistinct : 1}
                          onChange={(e) =>
                            updateCheckParam(idx, {
                              minDistinct: Math.max(1, parseOptionalInt(e.target.value) ?? 1),
                            })
                          }
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        />
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.followDelegation !== false}
                        onChange={(e) =>
                          updateCheckParam(idx, { followDelegation: e.target.checked })
                        }
                        className="accent-sky-400"
                      />
                      <span>
                        Follow <code className="font-mono text-violet-300">actedOnBehalfOf</code>{" "}
                        (Git aliases &amp; AI agents)
                      </span>
                    </label>
                  </div>
                )}

                {check.kind === "actor_role_required" && (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 text-slate-300">
                      <span>Activity Type</span>
                      <select
                        value={String(p.activityType ?? "ReleaseApproval")}
                        onChange={(e) => updateCheckParam(idx, { activityType: e.target.value })}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      >
                        {ACTIVITY_TYPES.map((typeName) => (
                          <option key={typeName} value={typeName}>
                            {typeName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-slate-300">
                      <span>Required Role</span>
                      <input
                        type="text"
                        value={String(p.requiredRole ?? "QA")}
                        maxLength={MAX_ROLE_LENGTH}
                        onChange={(e) => updateCheckParam(idx, { requiredRole: e.target.value })}
                        className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.mustPrecedeTarget === true}
                        onChange={(e) =>
                          updateCheckParam(idx, { mustPrecedeTarget: e.target.checked })
                        }
                        className="accent-sky-400"
                      />
                      <span>Must end before target starts</span>
                    </label>
                  </div>
                )}

                {check.kind === "temporal_order" && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>Upstream Activity</span>
                        <select
                          value={String(p.upstreamType ?? "FormalVerification")}
                          onChange={(e) => updateCheckParam(idx, { upstreamType: e.target.value })}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                        >
                          {ACTIVITY_TYPES.map((typeName) => (
                            <option key={typeName} value={typeName}>
                              {typeName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-slate-700 bg-slate-900 text-slate-300">
                        ended_before_target_started
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-400">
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
          className="text-xs px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
        >
          + Add Check Block ({must.length}/{MAX_MUST_CHECKS})
        </button>
      </div>
    </div>
  );
}
