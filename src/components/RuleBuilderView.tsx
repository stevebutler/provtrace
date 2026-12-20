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
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "draft":
      return "border-amber-500/40 bg-amber-500/15 text-amber-300";
    case "disabled":
      return "border-slate-700 bg-slate-800 text-slate-400";
  }
}

function severityDotClasses(severity: RuleSeverity): string {
  switch (severity) {
    case "high":
      return "bg-rose-400";
    case "medium":
      return "bg-amber-400";
    case "low":
      return "bg-sky-400";
  }
}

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
          <h2 className="text-lg font-semibold text-slate-100">Governance Rules Studio</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Visual 5-block sentence editor for declarative W3C PROV governance rules ({sourceLabel}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="px-3 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-sky-500/60 cursor-pointer"
        >
          Rule History
        </button>
      </div>

      {!canPersist && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-950/30 px-4 py-2.5 text-xs text-sky-200">
          Read-only showcase mode: explore and edit sentence blocks locally to inspect rule logic
          and JSON DSL output. Sign in as an Admin to persist changes to Convex.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 items-start">
        {/* Rule Catalog Sidebar */}
        <aside
          aria-label="Rule catalog"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-semibold text-slate-200">
              Rules ({sortedRules.length})
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={startNewRule}
              className="px-2.5 py-1 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
            >
              + New Rule
            </button>
          </div>

          <ul className="space-y-1.5">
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
                    className={`w-full text-left rounded-lg border p-2.5 space-y-1 transition-colors cursor-pointer disabled:opacity-60 ${
                      isSelected
                        ? "border-sky-400 bg-slate-800/80"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-100">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${severityDotClasses(
                            rule.severity,
                          )}`}
                        />
                        {rule.code}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full border font-mono text-[10px] uppercase font-semibold ${statusPillClasses(
                          rule.status,
                        )}`}
                      >
                        {rule.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-200 truncate">{rule.name}</div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span className="truncate">{rule.target}</span>
                      <span>v{rule.version ?? 1}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Main Editor Workspace */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
          {/* Editor Header + Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-semibold text-slate-100">
                {draft.code || "NEW RULE"}
              </span>
              <span className="font-mono text-xs text-slate-400">
                {isSavedRule ? `v${draft.version ?? 1}` : "Unsaved draft"}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-[10px] uppercase font-semibold ${statusPillClasses(
                  draft.status,
                )}`}
              >
                {draft.status}
              </span>
            </div>

            <div className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={editorMode === "visual"}
                onClick={() => setEditorMode("visual")}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                  editorMode === "visual"
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-300 hover:text-slate-100"
                }`}
              >
                Visual Blocks
              </button>
              <button
                type="button"
                aria-pressed={editorMode === "json"}
                onClick={() => setEditorMode("json")}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                  editorMode === "json"
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-300 hover:text-slate-100"
                }`}
              >
                JSON DSL
              </button>
            </div>
          </div>

          {banner && (
            <div
              role="alert"
              className={`rounded-lg border px-3 py-2 text-xs ${
                banner.kind === "ok"
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  : "border-rose-500/40 bg-rose-950/40 text-rose-300"
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* Metadata Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 font-medium">Code</span>
              <input
                type="text"
                value={draft.code}
                maxLength={MAX_RULE_CODE_LENGTH}
                onChange={(e) => setDraft((prev) => ({ ...prev, code: e.target.value }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-medium">Category</span>
              <input
                type="text"
                value={draft.category}
                maxLength={MAX_RULE_CATEGORY_LENGTH}
                onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-medium">Severity</span>
              <select
                value={draft.severity}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, severity: e.target.value as RuleSeverity }))
                }
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              >
                {RULE_SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 font-medium">Status</span>
              <select
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, status: e.target.value as RuleStatus }))
                }
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              >
                {RULE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2 lg:col-span-4">
              <span className="text-slate-400 font-medium">Rule Name</span>
              <input
                type="text"
                value={draft.name}
                maxLength={MAX_RULE_NAME_LENGTH}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
            </label>
            <label className="space-y-1 sm:col-span-2 lg:col-span-4">
              <span className="text-slate-400 font-medium">Description</span>
              <textarea
                rows={2}
                value={draft.description}
                maxLength={MAX_RULE_DESCRIPTION_LENGTH}
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
            </label>
          </div>

          {/* Editor Mode Pane */}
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
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  Synced JSON DSL ({validation.ok ? "valid" : validation.error})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-slate-950 text-slate-200 hover:border-sky-500/60 cursor-pointer"
                >
                  {copied ? "Copied!" : "Copy JSON"}
                </button>
              </div>
              <pre
                aria-label="Rule JSON DSL"
                className="rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed"
              >
                {jsonOutput}
              </pre>
            </div>
          )}

          {/* Plain-English Live Readout */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-sky-300">Plain-English Summary</span>
              <span
                className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                  validation.ok
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                }`}
              >
                {validation.ok ? "Valid DSL" : "Needs Fix"}
              </span>
            </div>
            <p className="text-slate-200 leading-relaxed">{sentence}</p>
            {!validation.ok && <p className="text-rose-300">{validation.error}</p>}
          </div>

          <RuleWhatIfPreview
            preview={whatIfPreview}
            ruleCode={draft.code.trim().toUpperCase() || "DRAFT"}
            onInspectNode={onInspectNode}
          />

          {/* Admin-only Persistence Controls */}
          {canPersist && (
            <div className="pt-3 border-t border-slate-800 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400 font-medium">
                  Revision Change Note (optional, logged to RuleRevision history)
                </span>
                <input
                  type="text"
                  value={draft.changeNote ?? ""}
                  maxLength={MAX_CHANGE_NOTE_LENGTH}
                  placeholder="Why are you creating or changing this rule?"
                  onChange={(e) => setDraft((prev) => ({ ...prev, changeNote: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !validation.ok}
                    onClick={() => void handleSave()}
                    className="px-3.5 py-1.5 rounded-md bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? "Saving…" : isSavedRule ? "Save Changes" : "Create Rule"}
                  </button>

                  {isSavedRule && (
                    <div className="inline-flex items-center gap-1">
                      <span className="text-slate-400 mr-1">Set status:</span>
                      {RULE_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busy || (persistedRule?.status ?? draft.status) === st}
                          onClick={() => void handleStatusChange(st)}
                          className="px-2 py-1 rounded border border-slate-700 bg-slate-950 text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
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
                    className="px-3 py-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 font-medium cursor-pointer"
                  >
                    Delete Rule
                  </button>
                )}
              </div>
            </div>
          )}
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
        className="m-auto w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl backdrop:bg-slate-950/75"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <h1 id="delete-rule-title" className="text-base font-semibold text-slate-100">
              Delete {draft.code}?
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              This removes <strong>{draft.code}</strong> from the active rule list and records a
              permanent <code className="font-mono text-rose-300">deleted</code> tombstone in Rule
              Revision History.
            </p>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Reason / change note (optional)</span>
            <input
              type="text"
              value={deleteNote}
              maxLength={MAX_CHANGE_NOTE_LENGTH}
              onChange={(e) => setDeleteNote(e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            />
          </label>
          <div className="flex justify-end gap-2 text-xs">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              className="px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmDelete()}
              className="px-3 py-1.5 rounded-md bg-rose-600 text-white font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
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
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-sm text-slate-400">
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
