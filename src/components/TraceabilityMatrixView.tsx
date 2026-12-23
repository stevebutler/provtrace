import { useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { RequirementTraceRow } from "../../convex/lib/ruleEngine";
import type { GraphFocusMode } from "../graph/provGraphModel";
import { buildStaticShowcaseEvaluation } from "../lib/showcaseData";

export interface TraceabilityMatrixViewProps {
  convexConfigured: boolean;
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}

function shortId(nodeId: string): string {
  const parts = nodeId.split(":");
  return parts[parts.length - 1] ?? nodeId;
}

function TraceabilityTable({
  rows,
  sourceLabel,
  onInspectNode,
}: {
  rows: ReadonlyArray<RequirementTraceRow>;
  sourceLabel: string;
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const compliantCount = rows.filter((r) => r.compliant).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="traceability-matrix-heading"
            className="font-headline text-title font-semibold text-ink"
          >
            Requirements Traceability Matrix
          </h2>
          <p className="text-label text-ink-muted mt-0.5">
            Transitive W3C PROV coverage from AsciiDoc requirements through issues, PRs, code/test
            commits, and releases ({sourceLabel}).
          </p>
        </div>
        <span className="text-label font-mono tabular-nums px-3 py-1 rounded-full border border-outline-subtle bg-surface-container text-ink">
          {compliantCount} / {rows.length} compliant
        </span>
      </div>

      <div className="rounded-[8px] border border-outline-subtle bg-surface-card overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="traceability-matrix-heading"
          className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <table className="w-full text-left text-body border-collapse">
            <thead>
              <tr className="border-b border-outline-subtle bg-surface-low text-ink-muted">
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Requirement
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Spec Status
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Issues / Bugs
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Pull Requests
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Code / Tests
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Releases
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium">
                  Compliance
                </th>
                <th scope="col" className="py-3 px-4 text-label font-medium text-right">
                  Lineage
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-subtle">
              {rows.map((row) => (
                <tr
                  key={row.reqNodeId}
                  className={
                    row.compliant
                      ? "hover:bg-surface-low/60"
                      : "bg-finding-high-surface/50 hover:bg-finding-high-surface/80"
                  }
                >
                  <th scope="row" className="py-3 px-4 align-top font-normal text-left">
                    <div className="font-mono text-label font-medium text-prov-entity">
                      {row.code}
                    </div>
                    <div className="text-body text-ink mt-0.5">{row.label}</div>
                  </th>
                  <td className="py-3 px-4 align-top whitespace-nowrap text-label text-ink-muted">
                    {row.specStatus}
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="flex flex-wrap gap-1.5">
                      {row.issueNodeIds.length > 0 ? (
                        row.issueNodeIds.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onInspectNode(id, "1hop")}
                            className="font-mono text-label px-2 py-0.5 rounded-[6px] border border-outline bg-surface-low text-ink hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            #{shortId(id)}
                          </button>
                        ))
                      ) : (
                        <span className="text-label text-ink-muted">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="flex flex-wrap gap-1.5">
                      {row.prNodeIds.length > 0 ? (
                        row.prNodeIds.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onInspectNode(id, "1hop")}
                            className="font-mono text-label px-2 py-0.5 rounded-[6px] border border-prov-entity bg-prov-entity-surface text-prov-entity hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            PR #{shortId(id)}
                          </button>
                        ))
                      ) : (
                        <span className="text-label text-ink-muted">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap font-mono text-label text-ink-muted tabular-nums">
                    {row.codeCommitIds.length} code · {row.testCommitIds.length} tests
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="flex flex-wrap gap-1.5">
                      {row.releaseVersions.length > 0 ? (
                        row.releaseVersions.map((ver) => (
                          <span
                            key={ver}
                            className="font-mono text-label px-2 py-0.5 rounded-[6px] border border-outline-subtle bg-surface-low text-prov-entity tabular-nums"
                          >
                            {ver}
                          </span>
                        ))
                      ) : (
                        <span className="text-label text-ink-muted">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    {row.compliant ? (
                      <span className="px-2.5 py-0.5 rounded-full border border-status-pass/40 bg-status-pass-surface text-status-pass text-label font-medium">
                        Compliant
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.findingCodes.map((code) => (
                          <span
                            key={code}
                            className="px-2.5 py-0.5 rounded-full border border-finding-high/40 bg-finding-high-surface text-finding-high font-mono text-label font-medium"
                          >
                            {code}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectNode(row.reqNodeId, "lineage")}
                      className="px-2.5 py-1 rounded-[6px] border border-primary bg-surface-card text-label font-medium text-primary hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Trace in Graph →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ConvexTraceabilityMatrix({
  onInspectNode,
}: {
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const evaluation = useQuery(api.governance.evaluateShowcase);

  if (evaluation === undefined) {
    return (
      <div className="rounded-[8px] border border-outline-subtle bg-surface-card p-8 text-body text-ink-muted">
        Loading live traceability matrix from Convex…
      </div>
    );
  }

  if (evaluation === null) {
    return (
      <TraceabilityTable
        rows={buildStaticShowcaseEvaluation().requirementTraces}
        sourceLabel="Static Fallback"
        onInspectNode={onInspectNode}
      />
    );
  }

  return (
    <TraceabilityTable
      rows={evaluation.requirementTraces}
      sourceLabel="Live Convex"
      onInspectNode={onInspectNode}
    />
  );
}

function StaticTraceabilityMatrix({
  onInspectNode,
}: {
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const rows = useMemo(() => buildStaticShowcaseEvaluation().requirementTraces, []);
  return (
    <TraceabilityTable
      rows={rows}
      sourceLabel="Static Demo Data"
      onInspectNode={onInspectNode}
    />
  );
}

export function TraceabilityMatrixView({
  convexConfigured,
  onInspectNode,
}: TraceabilityMatrixViewProps) {
  return convexConfigured ? (
    <ConvexTraceabilityMatrix onInspectNode={onInspectNode} />
  ) : (
    <StaticTraceabilityMatrix onInspectNode={onInspectNode} />
  );
}
