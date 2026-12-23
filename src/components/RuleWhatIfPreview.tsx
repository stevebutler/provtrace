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
    <div className="space-y-2">
      <div className="flex items-center justify-between text-label">
        <h4 id={headingId} className="font-medium text-ink-muted">
          {title}
        </h4>
        <span className="font-mono text-ink-muted tabular-nums">{findings.length}</span>
      </div>
      <ul aria-labelledby={headingId} className="space-y-2">
        {findings.map((finding) => (
          <li
            key={`${badgeLabel}-${finding.ruleCode}-${finding.nodeId}`}
            className={`rounded-[6px] border px-3 py-2.5 flex flex-wrap items-start justify-between gap-2 ${containerClasses}`}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`font-mono text-label font-medium px-2 py-0.5 rounded-full border ${badgeClasses}`}
                >
                  {badgeLabel}
                </span>
                <span className="text-body font-medium text-ink">{finding.nodeLabel}</span>
                <span className="font-mono text-label text-ink-muted">{finding.nodeId}</span>
                {finding.release && (
                  <span className="font-mono text-label px-2 py-0.5 rounded-[6px] bg-surface-card border border-outline-subtle text-ink-muted">
                    {finding.release}
                  </span>
                )}
              </div>
              <p className="text-label text-ink-muted leading-relaxed">{finding.detail}</p>
            </div>
            {onInspectNode && (
              <button
                type="button"
                onClick={() => onInspectNode(finding.nodeId, "lineage")}
                className="shrink-0 rounded-[6px] border border-primary bg-surface-card px-2.5 py-1 text-label font-medium text-primary hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
 * and one-click graph inspection links for the active draft rule (REQ-010, REQ-015).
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
      className="border-t border-outline-subtle pt-4 space-y-3"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-headline text-title font-semibold text-ink">
            Live What-If Impact Preview
          </h3>
          {preview.isValid && preview.simulatedAsActive && (
            <span className="font-mono text-label px-2.5 py-0.5 rounded-full border border-secondary/40 bg-secondary-container text-on-secondary-container">
              Simulating draft as active
            </span>
          )}
        </div>
        <p className="text-label text-ink-muted">Zero-write browser simulation</p>
      </div>

      {!preview.isValid ? (
        <div
          role="status"
          className="rounded-[8px] border border-finding-high/40 bg-finding-high-surface px-3 py-2.5 space-y-1 text-body text-finding-high"
        >
          <p>Fix rule definition to run preview: {preview.validationErrors.join(" ")}</p>
          <p className="text-label text-ink-muted tabular-nums">
            Active workspace baseline: {preview.baselineFindingCount} findings.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-outline-subtle bg-surface-low p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {addedCount > 0 && (
                  <span className="font-mono text-label font-medium px-2.5 py-0.5 rounded-full border border-finding-high bg-finding-high-surface text-finding-high tabular-nums">
                    +{addedCount} new
                  </span>
                )}
                {resolvedCount > 0 && (
                  <span className="font-mono text-label font-medium px-2.5 py-0.5 rounded-full border border-status-pass bg-status-pass-surface text-status-pass tabular-nums">
                    -{resolvedCount} resolved
                  </span>
                )}
                {addedCount === 0 && resolvedCount === 0 && (
                  <span className="font-mono text-label px-2.5 py-0.5 rounded-full border border-outline-subtle bg-surface-card text-ink-muted">
                    No delta
                  </span>
                )}
              </div>
              <span className="font-mono text-label text-ink tabular-nums">
                Workspace: {preview.baselineFindingCount} → {preview.previewFindingCount} findings
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[6px] border border-outline-subtle bg-surface-card px-3 py-2">
                <div className="text-label text-ink-muted">Matched</div>
                <div className="text-title font-semibold font-mono text-ink tabular-nums">
                  {preview.ruleSummary?.matchedCount ?? 0}
                </div>
              </div>
              <div className="rounded-[6px] border border-outline-subtle bg-surface-card px-3 py-2">
                <div className="text-label text-ink-muted">Passed</div>
                <div className="text-title font-semibold font-mono text-status-pass tabular-nums">
                  {preview.ruleSummary?.passedCount ?? 0}
                </div>
              </div>
              <div className="rounded-[6px] border border-outline-subtle bg-surface-card px-3 py-2">
                <div className="text-label text-ink-muted">Findings</div>
                <div
                  className={`text-title font-semibold font-mono tabular-nums ${
                    (preview.ruleSummary?.findingCount ?? 0) > 0
                      ? "text-finding-high"
                      : "text-ink"
                  }`}
                >
                  {preview.ruleSummary?.findingCount ?? 0}
                </div>
              </div>
            </div>
          </div>

          {hasAnyRows ? (
            <div className="space-y-3">
              <FindingGroup
                title="New Findings"
                badgeLabel="+ New"
                badgeClasses="border-finding-high/40 bg-finding-high-surface text-finding-high"
                containerClasses="border-finding-high/35 bg-finding-high-surface/60"
                findings={preview.addedFindings}
                onInspectNode={onInspectNode}
              />
              <FindingGroup
                title="Resolved Findings"
                badgeLabel="- Resolved"
                badgeClasses="border-status-pass/40 bg-status-pass-surface text-status-pass"
                containerClasses="border-status-pass/35 bg-status-pass-surface/70"
                findings={preview.resolvedFindings}
                onInspectNode={onInspectNode}
              />
              <FindingGroup
                title="Existing Rule Findings"
                badgeLabel="Active"
                badgeClasses="border-outline-subtle bg-surface-container text-ink-muted"
                containerClasses="border-outline-subtle bg-surface-low"
                findings={unchangedFindings}
                onInspectNode={onInspectNode}
              />
            </div>
          ) : (
            <p className="rounded-[8px] border border-status-pass/35 bg-status-pass-surface px-3 py-2 text-label text-status-pass">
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
