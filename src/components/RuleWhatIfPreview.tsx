import type { GovernanceFinding } from "../../convex/lib/ruleEngine";
import type { GraphFocusMode } from "../graph/provGraphModel";
import type { RuleWhatIfPreviewResult } from "../lib/whatIfPreview";

export interface RuleWhatIfPreviewProps {
  preview: RuleWhatIfPreviewResult;
  ruleCode: string;
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}

interface FindingGroupProps {
  title: string;
  badgeLabel: string;
  badgeClasses: string;
  containerClasses: string;
  findings: ReadonlyArray<GovernanceFinding>;
  onInspectNode?: (nodeId: string, focusMode: GraphFocusMode) => void;
}

function FindingGroup({
  title,
  badgeLabel,
  badgeClasses,
  containerClasses,
  findings,
  onInspectNode,
}: FindingGroupProps) {
  if (findings.length === 0) return null;
  const headingId = `whatif-group-${badgeLabel.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <h4 id={headingId} className="font-medium text-slate-300">
          {title}
        </h4>
        <span className="font-mono">{findings.length}</span>
      </div>
      <ul aria-labelledby={headingId} className="space-y-1.5">
        {findings.map((finding) => (
          <li
            key={`${badgeLabel}-${finding.ruleCode}-${finding.nodeId}`}
            className={`rounded-lg border px-3 py-2 flex flex-wrap items-start justify-between gap-2 ${containerClasses}`}
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badgeClasses}`}
                >
                  {badgeLabel}
                </span>
                <span className="font-medium text-slate-100">{finding.nodeLabel}</span>
                <span className="font-mono text-[10px] text-slate-400">{finding.nodeId}</span>
                {finding.release && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-slate-300">
                    {finding.release}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{finding.detail}</p>
            </div>
            {onInspectNode && (
              <button
                type="button"
                onClick={() => onInspectNode(finding.nodeId, "lineage")}
                className="shrink-0 px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/15 text-[11px] text-sky-300 hover:bg-sky-500/25 font-medium cursor-pointer"
              >
                Inspect in Graph →
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Displays live, zero-write What-If rule evaluation metrics, workspace deltas,
 * and one-click graph inspection links for the active draft rule (REQ-010).
 */
export function RuleWhatIfPreview({
  preview,
  ruleCode,
  onInspectNode,
}: RuleWhatIfPreviewProps) {
  const addedCount = preview.addedFindings.length;
  const resolvedCount = preview.resolvedFindings.length;
  const addedKeys = new Set(
    preview.addedFindings.map((finding) => `${finding.ruleCode}::${finding.nodeId}`),
  );
  const unchangedFindings = preview.previewFindings.filter(
    (finding) => !addedKeys.has(`${finding.ruleCode}::${finding.nodeId}`),
  );
  const hasAnyRows =
    addedCount > 0 || resolvedCount > 0 || unchangedFindings.length > 0;

  return (
    <section
      aria-label="Live What-If Impact Preview"
      className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-sky-300">Live What-If Impact Preview</h3>
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-slate-700 bg-slate-900 text-slate-400">
            Zero-write browser simulation
          </span>
          {preview.isValid && preview.simulatedAsActive && (
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-300">
              Simulating draft as active
            </span>
          )}
        </div>

        {preview.isValid && (
          <div className="flex flex-wrap items-center gap-1.5">
            {addedCount > 0 && (
              <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-300">
                +{addedCount} new
              </span>
            )}
            {resolvedCount > 0 && (
              <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                -{resolvedCount} resolved
              </span>
            )}
            {addedCount === 0 && resolvedCount === 0 && (
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-slate-700 bg-slate-900 text-slate-300">
                No delta
              </span>
            )}
            <span className="font-mono text-[11px] text-slate-400 ml-1">
              Workspace: {preview.baselineFindingCount} → {preview.previewFindingCount} findings
            </span>
          </div>
        )}
      </div>

      {!preview.isValid ? (
        <div
          role="status"
          className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2.5 space-y-1 text-rose-200"
        >
          <p>Fix rule definition to run preview: {preview.validationErrors.join(" ")}</p>
          <p className="text-[11px] text-slate-400">
            Active workspace baseline: {preview.baselineFindingCount} findings.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">Matched</div>
              <div className="text-base font-semibold font-mono text-slate-100">
                {preview.ruleSummary?.matchedCount ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">Passed</div>
              <div className="text-base font-semibold font-mono text-emerald-300">
                {preview.ruleSummary?.passedCount ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">Findings</div>
              <div
                className={`text-base font-semibold font-mono ${
                  (preview.ruleSummary?.findingCount ?? 0) > 0
                    ? "text-rose-300"
                    : "text-slate-100"
                }`}
              >
                {preview.ruleSummary?.findingCount ?? 0}
              </div>
            </div>
          </div>

          {hasAnyRows ? (
            <div className="space-y-3">
              <FindingGroup
                title="New Findings"
                badgeLabel="+ New"
                badgeClasses="border-rose-500/40 bg-rose-500/20 text-rose-200"
                containerClasses="border-rose-500/30 bg-rose-950/20"
                findings={preview.addedFindings}
                onInspectNode={onInspectNode}
              />
              <FindingGroup
                title="Resolved Findings"
                badgeLabel="- Resolved"
                badgeClasses="border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                containerClasses="border-emerald-500/30 bg-emerald-950/20"
                findings={preview.resolvedFindings}
                onInspectNode={onInspectNode}
              />
              <FindingGroup
                title="Existing Rule Findings"
                badgeLabel="Active"
                badgeClasses="border-slate-600 bg-slate-800 text-slate-200"
                containerClasses="border-slate-800 bg-slate-900/50"
                findings={unchangedFindings}
                onInspectNode={onInspectNode}
              />
            </div>
          ) : (
            <p className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-emerald-200">
              {preview.ruleSummary?.status === "disabled"
                ? `${ruleCode} is disabled with no active baseline findings affected.`
                : `No findings for ${ruleCode} and no workspace delta.`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
