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
      return "border-status-pass/40 bg-status-pass-surface text-status-pass";
    case "updated":
      return "border-prov-entity-border bg-prov-entity-surface text-prov-entity";
    case "status_changed":
      return "border-secondary/40 bg-secondary-container text-on-secondary-container";
    case "deleted":
      return "border-finding-high/40 bg-finding-high-surface text-finding-high";
    default:
      return "border-outline-subtle bg-surface-container text-ink-muted";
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
    return <p className="text-body text-ink-muted">Loading rule revision history…</p>;
  }

  if (revisions.length === 0) {
    return (
      <p className="text-body text-ink-muted">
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
          className="rounded-[8px] border border-outline-subtle bg-surface-low p-3 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-label uppercase font-medium ${actionBadgeClasses(
                  rev.action,
                )}`}
              >
                {rev.action}
              </span>
              <span className="font-mono text-label font-medium text-ink">{rev.ruleCode}</span>
              <span className="font-mono text-label text-ink-muted tabular-nums">
                v{rev.version}
              </span>
            </div>
            <span className="text-label text-ink-muted tabular-nums">
              {new Date(rev.createdAt).toLocaleString()}
            </span>
          </div>
          <p className="text-body text-ink leading-relaxed">{rev.summary}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-label text-ink-muted font-mono">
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

/** Read-only native dialog drawer showing non-PII RuleRevision audit entries (REQ-012, REQ-015). */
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
      className="m-0 ml-auto h-full max-h-full w-full max-w-lg border-l border-outline-subtle bg-surface-card text-ink p-0 shadow-xl backdrop:bg-ink/35 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-outline-subtle px-5 py-4">
        <div>
          <h1 id="rule-history-title" className="font-headline text-title font-semibold text-ink">
            Rule Revision History
          </h1>
          <p className="text-label text-ink-muted mt-0.5">
            Read-only RuleRevision provenance log (non-PII actor handles).
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          className="rounded-[6px] border border-outline bg-surface-card px-3 py-1.5 text-label font-medium text-ink hover:bg-surface-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Close
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-outline-subtle px-5 py-3">
        {selectedRuleCode && (
          <button
            type="button"
            aria-pressed={scope === "selected"}
            onClick={() => setScope("selected")}
            className={`px-3 py-1 rounded-[6px] border text-label font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              scope === "selected"
                ? "border-primary bg-surface-container text-primary"
                : "border-outline bg-surface-card text-ink-muted hover:text-ink hover:bg-surface-low"
            }`}
          >
            {selectedRuleCode}
          </button>
        )}
        <button
          type="button"
          aria-pressed={scope === "all"}
          onClick={() => setScope("all")}
          className={`px-3 py-1 rounded-[6px] border text-label font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            scope === "all"
              ? "border-primary bg-surface-container text-primary"
              : "border-outline bg-surface-card text-ink-muted hover:text-ink hover:bg-surface-low"
          }`}
        >
          All Rules
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {convexConfigured ? (
          <ConvexHistoryEntries open={open} ruleCodeFilter={ruleCodeFilter} />
        ) : (
          <p className="text-body text-ink-muted">
            Static preview mode: connect Convex (`VITE_CONVEX_URL`) to inspect persisted
            RuleRevision entries.
          </p>
        )}
      </div>
    </dialog>
  );
}
