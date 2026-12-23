import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import type { ProvGraphInput } from "../../convex/lib/ruleEngine";
import {
  RULE_SEVERITIES,
  RULE_STATUSES,
  type RuleSeverity,
  type RuleStatus,
} from "../../convex/lib/provTypes";
import {
  MAX_CHANGE_NOTE_LENGTH,
  MAX_RULE_CATEGORY_LENGTH,
  MAX_RULE_CODE_LENGTH,
  MAX_RULE_DESCRIPTION_LENGTH,
  MAX_RULE_NAME_LENGTH,
  type ValidatedRulePayload,
  validateRulePayload,
} from "../../convex/lib/ruleValidation";
import type { GraphFocusMode } from "../graph/provGraphModel";
import {
  createBlankRuleDraft,
  type EditableRuleDraft,
  formatRuleSentence,
} from "../lib/ruleSentence";
import { computeRuleWhatIfPreview } from "../lib/whatIfPreview";
import { RuleCheckEditor } from "./RuleCheckEditor";
import { RuleHistoryDrawer } from "./RuleHistoryDrawer";
import { RuleWhatIfPreview } from "./RuleWhatIfPreview";

function statusPillClasses(status: RuleStatus): string {
  switch (status) {
    case "active":
      return "border-status-pass/40 bg-status-pass-surface text-status-pass";
    case "draft":
      return "border-secondary/40 bg-secondary-container text-on-secondary-container";
    case "disabled":
      return "border-outline-subtle bg-surface-container text-ink-muted";
  }
}

function severityDotClasses(severity: RuleSeverity): string {
  switch (severity) {
    case "high":
      return "bg-finding-high";
    case "medium":
      return "bg-secondary";
    case "low":
      return "bg-prov-entity";
  }
}

const FIELD_INPUT_CLASSES =
  "w-full rounded-[6px] border border-outline bg-surface-card px-2.5 py-1.5 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const FIELD_MONO_INPUT_CLASSES =
  "w-full rounded-[6px] border border-outline bg-surface-card px-2.5 py-1.5 font-mono text-label text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function cloneRuleToDraft(rule: EditableRuleDraft): EditableRuleDraft {
  return {
    _id: rule._id,
    version: rule.version,
    updatedAt: rule.updatedAt,
    code: rule.code,
    name: rule.name,
    category: rule.category,
    description: rule.description,
    severity: rule.severity,
    status: rule.status,
    target: rule.target,
    where: rule.where.map((f) => ({
      ...f,
      value: Array.isArray(f.value) ? [...f.value] : f.value,
    })),
    matchMode: rule.matchMode,
    must: rule.must.map((c) => ({
      kind: c.kind,
      params: Object.fromEntries(
        Object.entries(c.params).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]),
      ),
    })),
    changeNote: "",
  };
}

interface RuleBuilderAdminActions {
  onCreate: (
    payload: ValidatedRulePayload,
  ) => Promise<{ ruleId: Id<"governanceRules">; code: string; version: number }>;
  onUpdate: (
    ruleId: Id<"governanceRules">,
    payload: ValidatedRulePayload,
  ) => Promise<{ ruleId: Id<"governanceRules">; code: string; version: number }>;
  onSetStatus: (
    ruleId: Id<"governanceRules">,
    status: RuleStatus,
    changeNote?: string,
  ) => Promise<{
    ruleId: Id<"governanceRules">;
    version: number;
    status: RuleStatus;
    changed: boolean;
  }>;
  onDelete: (
    ruleId: Id<"governanceRules">,
    changeNote?: string,
  ) => Promise<{ ruleCode: string; version: number }>;
}

interface RuleBuilderWorkspaceProps {
  rules: ReadonlyArray<EditableRuleDraft>;
  graph: ProvGraphInput;
  sourceLabel: string;
  convexConfigured: boolean;
  isAdmin: boolean;
  adminActions?: RuleBuilderAdminActions;
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}

function RuleBuilderWorkspace({
  rules,
  graph,
  sourceLabel,
  convexConfigured,
  isAdmin,
  adminActions,
  onInspectNode,
}: RuleBuilderWorkspaceProps) {
  const sortedRules = useMemo(
    () => [...rules].sort((a, b) => a.code.localeCompare(b.code)),
    [rules],
  );

  const [selectedKey, setSelectedKey] = useState<string>(() =>
    sortedRules[0]?._id ?? sortedRules[0]?.code ?? "__new__",
  );
  const [draft, setDraft] = useState<EditableRuleDraft>(() =>
    sortedRules[0] ? cloneRuleToDraft(sortedRules[0]) : createBlankRuleDraft([]),
  );
  const [editorMode, setEditorMode] = useState<"visual" | "json">("visual");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteNote, setDeleteNote] = useState("");
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  // Keep draft synced when a saved rule disappears or initial list arrives
  useEffect(() => {
    if (selectedKey === "__new__") return;
    const match = sortedRules.find((r) => (r._id ?? r.code) === selectedKey);
    if (!match && sortedRules.length > 0) {
      const first = sortedRules[0];
      setSelectedKey(first._id ?? first.code);
      setDraft(cloneRuleToDraft(first));
    } else if (!match && sortedRules.length === 0) {
      setSelectedKey("__new__");
      setDraft(createBlankRuleDraft([]));
    }
  }, [sortedRules, selectedKey]);

  const persistedRule = useMemo(
    () => (draft._id ? sortedRules.find((r) => r._id === draft._id) ?? null : null),
    [sortedRules, draft._id],
  );

  // Static demo rules have no _id; resolve originalCode from selectedKey so renames diff cleanly.
  const selectedCatalogRule = useMemo(
    () =>
      selectedKey === "__new__"
        ? null
        : (sortedRules.find((r) => (r._id ?? r.code) === selectedKey) ?? null),
    [sortedRules, selectedKey],
  );
  const originalCode = selectedCatalogRule?.code ?? null;

  const whatIfPreview = useMemo(
    () =>
      computeRuleWhatIfPreview({
        graph,
        persistedRules: rules,
        draftRule: draft,
        originalCode,
      }),
    [graph, rules, draft, originalCode],
  );

  const selectRule = (rule: EditableRuleDraft) => {
    setSelectedKey(rule._id ?? rule.code);
    setDraft(cloneRuleToDraft(rule));
    setBanner(null);
  };

  const startNewRule = () => {
    setSelectedKey("__new__");
    setDraft(createBlankRuleDraft(sortedRules.map((r) => r.code)));
    setBanner(null);
  };

  const validation = useMemo(() => validateRulePayload(draft), [draft]);
  const sentence = useMemo(() => formatRuleSentence(draft), [draft]);
  const jsonOutput = useMemo(
    () =>
      JSON.stringify(
        validation.ok
          ? validation.value
          : {
              code: draft.code,
              name: draft.name,
              category: draft.category,
              description: draft.description,
              severity: draft.severity,
              status: draft.status,
              target: draft.target,
              where: draft.where,
              matchMode: draft.matchMode,
              must: draft.must,
            },
        null,
        2,
      ),
    [draft, validation],
  );

  const isSavedRule = Boolean(draft._id);
  const canPersist = isAdmin && Boolean(adminActions);

  const handleSave = async () => {
    if (!adminActions) return;
    setBanner(null);
    if (!validation.ok) {
      setBanner({ kind: "error", text: validation.error });
      return;
    }

    setBusy(true);
    try {
      if (draft._id) {
        const res = await adminActions.onUpdate(draft._id, validation.value);
        setDraft({
          ...validation.value,
          _id: res.ruleId,
          code: res.code,
          version: res.version,
          changeNote: "",
        });
        setBanner({ kind: "ok", text: `Saved ${res.code} (v${res.version}).` });
      } else {
        const res = await adminActions.onCreate(validation.value);
        setSelectedKey(res.ruleId);
        setDraft({
          ...validation.value,
          _id: res.ruleId,
          code: res.code,
          version: res.version,
          changeNote: "",
        });
        setBanner({ kind: "ok", text: `Created ${res.code} (v${res.version}).` });
      }
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to save rule.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus: RuleStatus) => {
    if (!adminActions || !draft._id) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await adminActions.onSetStatus(draft._id, nextStatus, draft.changeNote);
      setDraft((prev) => ({
        ...prev,
        status: res.status,
        version: res.version,
        changeNote: res.changed ? "" : prev.changeNote,
      }));
      setBanner({
        kind: "ok",
        text: res.changed
          ? `Set ${draft.code} status to ${res.status} (v${res.version}).`
          : `${draft.code} is already ${res.status}.`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to update rule status.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!adminActions || !draft._id) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await adminActions.onDelete(draft._id, deleteNote);
      deleteDialogRef.current?.close();
      setDeleteNote("");
      const remaining = sortedRules.filter((r) => r._id !== draft._id);
      if (remaining.length > 0) {
        setSelectedKey(remaining[0]._id ?? remaining[0].code);
        setDraft(cloneRuleToDraft(remaining[0]));
      } else {
        setSelectedKey("__new__");
        setDraft(createBlankRuleDraft([]));
      }
      setBanner({ kind: "ok", text: `Deleted ${res.ruleCode} (v${res.version}).` });
    } catch (err) {
      deleteDialogRef.current?.close();
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to delete rule.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard?.writeText(jsonOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-title font-semibold text-ink">
            Governance Rules Studio
          </h2>
          <p className="text-label text-ink-muted mt-0.5">
            Visual 5-block sentence editor for declarative W3C PROV governance rules ({sourceLabel}).
          </p>
        </div>
      </div>

      {!canPersist && (
        <div className="rounded-[8px] border border-outline-subtle bg-surface-low px-4 py-2.5 text-label text-ink-muted">
          Read-only showcase mode: explore and edit sentence blocks locally to inspect rule logic
          and JSON DSL output. Sign in as an Admin to persist changes to Convex.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Rule Catalog Sidebar */}
        <aside
          aria-label="Rule catalog"
          className="lg:col-span-3 rounded-[8px] border border-outline-subtle bg-surface-low p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-subtle">
            <h3 className="font-headline text-title font-semibold text-ink">
              Rules ({sortedRules.length})
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={startNewRule}
              className="px-3 py-1.5 rounded-[6px] bg-primary text-on-primary text-label font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              + New Rule
            </button>
          </div>

          <ul className="flex flex-col gap-1.5">
            {sortedRules.map((rule) => {
              const key = rule._id ?? rule.code;
              const isSelected = key === selectedKey;
              return (
                <li key={key}>
                  <button
                    type="button"
                    disabled={busy}
                    aria-current={isSelected || undefined}
                    onClick={() => selectRule(rule)}
                    className={`w-full text-left rounded-[6px] border transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected
                        ? "border-primary bg-surface-card px-3 py-2.5 space-y-1"
                        : "border-transparent bg-transparent px-3 py-2 space-y-1 hover:bg-surface-card hover:border-outline-subtle"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-label font-medium ${
                          isSelected ? "text-primary" : "text-ink"
                        }`}
                      >
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${severityDotClasses(
                            rule.severity,
                          )}`}
                        />
                        {rule.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono text-label uppercase font-medium ${statusPillClasses(
                          rule.status,
                        )}`}
                      >
                        {rule.status}
                      </span>
                    </div>
                    <div
                      className={`text-body truncate ${
                        isSelected ? "font-medium text-ink" : "text-ink"
                      }`}
                    >
                      {rule.name}
                    </div>
                    <div className="flex items-center justify-between text-label text-ink-muted font-mono tabular-nums">
                      <span className="truncate">{rule.target}</span>
                      <span>v{rule.version ?? 1}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right Selected Rule Workspace: Action Bar + Side-by-Side Split */}
        <div className="lg:col-span-9 flex flex-col gap-4">
          {/* Selected Rule Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-outline-subtle bg-surface-card px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-[6px] bg-surface-container px-2.5 py-1 font-mono text-label font-medium text-primary">
                {draft.code || "NEW RULE"}
              </span>
              <span className="font-headline text-title font-semibold text-ink">
                {draft.name || "Untitled Rule"}
              </span>
              <span className="font-mono text-label text-ink-muted tabular-nums">
                {isSavedRule ? `v${draft.version ?? 1}` : "Unsaved draft"}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border font-mono text-label uppercase font-medium ${statusPillClasses(
                  draft.status,
                )}`}
              >
                {draft.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="px-3 py-1.5 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Rule History
              </button>

              <div className="inline-flex gap-1 rounded-[6px] border border-outline-subtle bg-surface-low p-1 text-label">
                <button
                  type="button"
                  aria-pressed={editorMode === "visual"}
                  onClick={() => setEditorMode("visual")}
                  className={`px-2.5 py-1 rounded-[6px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    editorMode === "visual"
                      ? "bg-surface-card border border-primary text-primary"
                      : "border border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  Visual Blocks
                </button>
                <button
                  type="button"
                  aria-pressed={editorMode === "json"}
                  onClick={() => setEditorMode("json")}
                  className={`px-2.5 py-1 rounded-[6px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    editorMode === "json"
                      ? "bg-surface-card border border-primary text-primary"
                      : "border border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  JSON DSL
                </button>
              </div>
            </div>
          </div>

          {banner && (
            <div
              role="alert"
              className={`rounded-[8px] border px-4 py-2.5 text-label ${
                banner.kind === "ok"
                  ? "border-status-pass/40 bg-status-pass-surface text-status-pass"
                  : "border-finding-high/40 bg-finding-high-surface text-finding-high"
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* Inner Side-by-Side Split: Flat Rule Sections (Left) + Sticky Summary & Preview (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Flat Left-Aligned Rule Sections */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              {/* Rule Identity */}
              <section
                aria-labelledby="rule-identity-heading"
                className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 space-y-3"
              >
                <h3
                  id="rule-identity-heading"
                  className="font-headline text-title font-semibold text-ink"
                >
                  Rule Identity
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="block text-label font-medium text-ink-muted">Code</span>
                    <input
                      type="text"
                      value={draft.code}
                      maxLength={MAX_RULE_CODE_LENGTH}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(e) => setDraft((prev) => ({ ...prev, code: e.target.value }))}
                      className={FIELD_MONO_INPUT_CLASSES}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-label font-medium text-ink-muted">Category</span>
                    <input
                      type="text"
                      value={draft.category}
                      maxLength={MAX_RULE_CATEGORY_LENGTH}
                      onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                      className={FIELD_INPUT_CLASSES}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-label font-medium text-ink-muted">Severity</span>
                    <select
                      value={draft.severity}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, severity: e.target.value as RuleSeverity }))
                      }
                      className={FIELD_INPUT_CLASSES}
                    >
                      {RULE_SEVERITIES.map((sev) => (
                        <option key={sev} value={sev}>
                          {sev}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block text-label font-medium text-ink-muted">Status</span>
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, status: e.target.value as RuleStatus }))
                      }
                      className={FIELD_INPUT_CLASSES}
                    >
                      {RULE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="block text-label font-medium text-ink-muted">Rule Name</span>
                    <input
                      type="text"
                      value={draft.name}
                      maxLength={MAX_RULE_NAME_LENGTH}
                      onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                      className={FIELD_INPUT_CLASSES}
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="block text-label font-medium text-ink-muted">Description</span>
                    <textarea
                      rows={2}
                      value={draft.description}
                      maxLength={MAX_RULE_DESCRIPTION_LENGTH}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, description: e.target.value }))
                      }
                      className={FIELD_INPUT_CLASSES}
                    />
                  </label>
                </div>
              </section>

              {/* Editor Mode Sections */}
              {editorMode === "visual" ? (
                <RuleCheckEditor
                  target={draft.target}
                  where={draft.where}
                  matchMode={draft.matchMode}
                  must={draft.must}
                  onChangeTarget={(target) => setDraft((prev) => ({ ...prev, target }))}
                  onChangeWhere={(where) => setDraft((prev) => ({ ...prev, where }))}
                  onChangeMatchMode={(matchMode) => setDraft((prev) => ({ ...prev, matchMode }))}
                  onChangeMust={(must) => setDraft((prev) => ({ ...prev, must }))}
                />
              ) : (
                <section
                  aria-labelledby="json-dsl-heading"
                  className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3
                        id="json-dsl-heading"
                        className="font-headline text-title font-semibold text-ink"
                      >
                        JSON DSL
                      </h3>
                      <p className="text-label text-ink-muted">
                        Synced JSON DSL ({validation.ok ? "valid" : validation.error})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyJson()}
                      className="px-3 py-1.5 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {copied ? "Copied!" : "Copy JSON"}
                    </button>
                  </div>
                  <pre
                    aria-label="Rule JSON DSL"
                    className="rounded-[6px] border border-outline-subtle bg-surface-low p-4 font-mono text-label text-ink overflow-x-auto leading-relaxed"
                  >
                    {jsonOutput}
                  </pre>
                </section>
              )}

              {/* Admin-only Persistence Controls */}
              {canPersist && (
                <section
                  aria-label="Rule persistence controls"
                  className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 space-y-3"
                >
                  <label className="block space-y-1">
                    <span className="block text-label font-medium text-ink-muted">
                      Revision Change Note (optional, logged to RuleRevision history)
                    </span>
                    <input
                      type="text"
                      value={draft.changeNote ?? ""}
                      maxLength={MAX_CHANGE_NOTE_LENGTH}
                      placeholder="Why are you creating or changing this rule?"
                      onChange={(e) => setDraft((prev) => ({ ...prev, changeNote: e.target.value }))}
                      className={FIELD_INPUT_CLASSES}
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || !validation.ok}
                        onClick={() => void handleSave()}
                        className="px-3.5 py-1.5 rounded-[6px] bg-primary text-on-primary text-label font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        {busy ? "Saving…" : isSavedRule ? "Save Changes" : "Create Rule"}
                      </button>

                      {isSavedRule && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <span className="text-label text-ink-muted mr-0.5">Set status:</span>
                          {RULE_STATUSES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || (persistedRule?.status ?? draft.status) === st}
                              onClick={() => void handleStatusChange(st)}
                              className="px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label text-ink hover:bg-surface-low disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {isSavedRule && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setDeleteNote("");
                          deleteDialogRef.current?.showModal();
                        }}
                        className="px-3 py-1.5 rounded-[6px] border border-finding-high bg-finding-high-surface text-label font-medium text-finding-high hover:opacity-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        Delete Rule
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Right Sticky Column: Plain-English Summary & Live What-If Impact Preview */}
            <div className="lg:col-span-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto rounded-[8px] border border-outline-subtle bg-surface-card p-4 flex flex-col gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-label font-medium text-ink-muted">
                    Plain-English Summary
                  </span>
                  <span
                    className={`font-mono text-label px-2.5 py-0.5 rounded-full border ${
                      validation.ok
                        ? "border-status-pass/40 bg-status-pass-surface text-status-pass"
                        : "border-finding-high/40 bg-finding-high-surface text-finding-high"
                    }`}
                  >
                    {validation.ok ? "Valid DSL" : "Needs Fix"}
                  </span>
                </div>
                <p className="text-body text-ink leading-relaxed">{sentence}</p>
                {!validation.ok && <p className="text-label text-finding-high">{validation.error}</p>}
              </div>

              <RuleWhatIfPreview
                preview={whatIfPreview}
                ruleCode={draft.code.trim().toUpperCase() || "DRAFT"}
                onInspectNode={onInspectNode}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Read-only Rule History Drawer */}
      <RuleHistoryDrawer
        open={historyOpen}
        convexConfigured={convexConfigured}
        selectedRuleCode={persistedRule?.code ?? (isSavedRule ? draft.code : null)}
        onClose={() => setHistoryOpen(false)}
      />

      {/* Native Delete Confirmation Dialog */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-rule-title"
        onClose={() => {
          if (deleteDialogRef.current) deleteDialogRef.current.returnValue = "";
        }}
        className="m-auto w-full max-w-md rounded-[8px] border border-outline-subtle bg-surface-card p-5 text-ink shadow-xl backdrop:bg-ink/35"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h1 id="delete-rule-title" className="font-headline text-title font-semibold text-ink">
              Delete {draft.code}?
            </h1>
            <p className="text-body text-ink-muted leading-relaxed">
              This removes <strong className="text-ink">{draft.code}</strong> from the active rule
              list and records a permanent{" "}
              <code className="font-mono text-label text-finding-high">deleted</code> tombstone in
              Rule Revision History.
            </p>
          </div>
          <label className="block space-y-1">
            <span className="block text-label font-medium text-ink-muted">
              Reason / change note (optional)
            </span>
            <input
              type="text"
              value={deleteNote}
              maxLength={MAX_CHANGE_NOTE_LENGTH}
              onChange={(e) => setDeleteNote(e.target.value)}
              className={FIELD_INPUT_CLASSES}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              className="px-3 py-1.5 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmDelete()}
              className="px-3 py-1.5 rounded-[6px] bg-error text-on-error text-label font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Delete Rule
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function ConvexRuleBuilder({
  onInspectNode,
}: {
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const { isAuthenticated } = useConvexAuth();
  const currentUser = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
  const evaluation = useQuery(api.governance.evaluateShowcase);
  const graphQuery = useQuery(api.showcase.getShowcaseGraph, {});
  const staticSeed = useMemo(() => buildPyLedgerShowcaseSeed(), []);

  const createRule = useMutation(api.rules.createRule);
  const updateRule = useMutation(api.rules.updateRule);
  const setRuleStatus = useMutation(api.rules.setRuleStatus);
  const deleteRule = useMutation(api.rules.deleteRule);

  const adminActions: RuleBuilderAdminActions = useMemo(
    () => ({
      onCreate: (payload) =>
        createRule({
          code: payload.code,
          name: payload.name,
          category: payload.category,
          description: payload.description,
          severity: payload.severity,
          status: payload.status,
          target: payload.target,
          where: payload.where,
          matchMode: payload.matchMode,
          must: payload.must,
          changeNote: payload.changeNote,
        }),
      onUpdate: (ruleId, payload) =>
        updateRule({
          ruleId,
          code: payload.code,
          name: payload.name,
          category: payload.category,
          description: payload.description,
          severity: payload.severity,
          status: payload.status,
          target: payload.target,
          where: payload.where,
          matchMode: payload.matchMode,
          must: payload.must,
          changeNote: payload.changeNote,
        }),
      onSetStatus: (ruleId, status, changeNote) =>
        setRuleStatus({ ruleId, status, changeNote: changeNote || undefined }),
      onDelete: (ruleId, changeNote) =>
        deleteRule({ ruleId, changeNote: changeNote || undefined }),
    }),
    [createRule, updateRule, setRuleStatus, deleteRule],
  );

  const rules: EditableRuleDraft[] = useMemo(
    () =>
      evaluation === undefined || evaluation === null
        ? buildDefaultGovernanceRules()
        : evaluation.rules.map((r) => ({
            _id: r._id,
            version: r.version,
            updatedAt: r.updatedAt,
            code: r.code,
            name: r.name,
            category: r.category,
            description: r.description,
            severity: r.severity,
            status: r.status,
            target: r.target,
            where: r.where,
            matchMode: r.matchMode,
            must: r.must,
          })),
    [evaluation],
  );

  if (evaluation === undefined || graphQuery === undefined) {
    return (
      <div className="rounded-[8px] border border-outline-subtle bg-surface-card p-8 text-body text-ink-muted">
        Loading governance rules from Convex…
      </div>
    );
  }

  const graph: ProvGraphInput = graphQuery ?? staticSeed;
  const sourceLabel =
    evaluation === null || graphQuery === null ? "Static Fallback" : "Live Convex";

  return (
    <RuleBuilderWorkspace
      rules={rules}
      graph={graph}
      sourceLabel={sourceLabel}
      convexConfigured
      isAdmin={Boolean(isAuthenticated && currentUser?.isAdmin && evaluation !== null)}
      adminActions={adminActions}
      onInspectNode={onInspectNode}
    />
  );
}

function StaticRuleBuilder({
  onInspectNode,
}: {
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const rules = useMemo(() => buildDefaultGovernanceRules(), []);
  const graph = useMemo(() => buildPyLedgerShowcaseSeed(), []);
  return (
    <RuleBuilderWorkspace
      rules={rules}
      graph={graph}
      sourceLabel="Static Demo Data"
      convexConfigured={false}
      isAdmin={false}
      onInspectNode={onInspectNode}
    />
  );
}

export interface RuleBuilderViewProps {
  convexConfigured: boolean;
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}

export function RuleBuilderView({ convexConfigured, onInspectNode }: RuleBuilderViewProps) {
  return convexConfigured ? (
    <ConvexRuleBuilder onInspectNode={onInspectNode} />
  ) : (
    <StaticRuleBuilder onInspectNode={onInspectNode} />
  );
}
