import { useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";

export interface RuleHistoryDrawerProps {
  open: boolean;
  convexConfigured: boolean;
  selectedRuleCode: string | null;
  onClose: () => void;
}

function actionBadgeClasses(action: string): string {
  switch (action) {
    case "created":
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "updated":
      return "border-sky-500/40 bg-sky-500/15 text-sky-300";
    case "status_changed":
      return "border-amber-500/40 bg-amber-500/15 text-amber-300";
    case "deleted":
      return "border-rose-500/40 bg-rose-500/15 text-rose-300";
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

function ConvexHistoryEntries({
  open,
  ruleCodeFilter,
}: {
  open: boolean;
  ruleCodeFilter: string | undefined;
}) {
  const revisions = useQuery(
    api.rules.listRuleRevisions,
    open ? (ruleCodeFilter ? { ruleCode: ruleCodeFilter } : {}) : "skip",
  );

  if (revisions === undefined) {
    return <p className="text-xs text-slate-400">Loading rule revision history…</p>;
  }

  if (revisions.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        {ruleCodeFilter
          ? `No persisted revisions recorded for ${ruleCodeFilter} yet.`
          : "No persisted rule revisions recorded yet. Admin rule edits appear here automatically."}
      </p>
    );
  }

  return (
    <ul className="space-y-2.5">
      {revisions.map((rev) => (
        <li
          key={rev._id}
          className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`px-1.5 py-0.5 rounded border font-mono text-[10px] uppercase font-semibold ${actionBadgeClasses(
                  rev.action,
                )}`}
              >
                {rev.action}
              </span>
              <span className="font-mono font-semibold text-slate-100">{rev.ruleCode}</span>
              <span className="font-mono text-slate-400">v{rev.version}</span>
            </div>
            <span className="text-[11px] text-slate-400">
              {new Date(rev.createdAt).toLocaleString()}
            </span>
          </div>
          <p className="text-slate-200 leading-relaxed">{rev.summary}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
            <span>@{rev.actorLogin}</span>
            <span className="truncate max-w-[260px]" title={rev.activityNodeId}>
              {rev.activityNodeId}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Read-only native dialog drawer showing non-PII RuleRevision audit entries (REQ-012). */
export function RuleHistoryDrawer({
  open,
  convexConfigured,
  selectedRuleCode,
  onClose,
}: RuleHistoryDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<"selected" | "all">(
    selectedRuleCode ? "selected" : "all",
  );

  useEffect(() => {
    setScope(selectedRuleCode ? "selected" : "all");
  }, [selectedRuleCode, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback for browsers without <dialog closedby="any"> light-dismiss support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const ruleCodeFilter =
    scope === "selected" && selectedRuleCode ? selectedRuleCode : undefined;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="rule-history-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      className="m-0 ml-auto h-full max-h-full w-full max-w-lg border-l border-slate-700 bg-slate-900 text-slate-100 p-0 shadow-2xl backdrop:bg-slate-950/70 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
        <div>
          <h1 id="rule-history-title" className="text-base font-semibold text-slate-100">
            Rule Revision History
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Read-only RuleRevision provenance log (non-PII actor handles).
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
        >
          Close
        </button>
      </div>

      <div className="flex items-center gap-1.5 border-b border-slate-800 px-5 py-2.5 text-xs">
        {selectedRuleCode && (
          <button
            type="button"
            aria-pressed={scope === "selected"}
            onClick={() => setScope("selected")}
            className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
              scope === "selected"
                ? "border-sky-400 bg-sky-500/20 text-sky-200"
                : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
            }`}
          >
            {selectedRuleCode}
          </button>
        )}
        <button
          type="button"
          aria-pressed={scope === "all"}
          onClick={() => setScope("all")}
          className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
            scope === "all"
              ? "border-sky-400 bg-sky-500/20 text-sky-200"
              : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
          }`}
        >
          All Rules
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {convexConfigured ? (
          <ConvexHistoryEntries open={open} ruleCodeFilter={ruleCodeFilter} />
        ) : (
          <p className="text-xs text-slate-400">
            Static preview mode: connect Convex (`VITE_CONVEX_URL`) to inspect persisted
            RuleRevision entries.
          </p>
        )}
      </div>
    </dialog>
  );
}
