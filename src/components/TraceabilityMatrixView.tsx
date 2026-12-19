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
          <h2 className="text-lg font-semibold text-slate-100">
            Requirements Traceability Matrix
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Transitive W3C PROV coverage from AsciiDoc requirements through issues, PRs, code/test
            commits, and releases ({sourceLabel}).
          </p>
        </div>
        <span className="text-xs font-mono px-2.5 py-1 rounded-full border border-slate-700 bg-slate-900 text-slate-200">
          {compliantCount} / {rows.length} compliant
        </span>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="py-2.5 px-4 font-medium">Requirement</th>
              <th className="py-2.5 px-4 font-medium">Spec Status</th>
              <th className="py-2.5 px-4 font-medium">Issues / Bugs</th>
              <th className="py-2.5 px-4 font-medium">Pull Requests</th>
              <th className="py-2.5 px-4 font-medium">Code / Tests</th>
              <th className="py-2.5 px-4 font-medium">Releases</th>
              <th className="py-2.5 px-4 font-medium">Compliance</th>
              <th className="py-2.5 px-4 font-medium text-right">Lineage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {rows.map((row) => (
              <tr key={row.reqNodeId} className="hover:bg-slate-900/80">
                <td className="py-3 px-4 align-top">
                  <div className="font-mono font-semibold text-amber-300">{row.code}</div>
                  <div className="text-slate-200 mt-0.5">{row.label}</div>
                </td>
                <td className="py-3 px-4 align-top whitespace-nowrap text-slate-300">
                  {row.specStatus}
                </td>
                <td className="py-3 px-4 align-top">
                  <div className="flex flex-wrap gap-1">
                    {row.issueNodeIds.length > 0 ? (
                      row.issueNodeIds.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onInspectNode(id, "1hop")}
                          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                        >
                          #{shortId(id)}
                        </button>
                      ))
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 align-top">
                  <div className="flex flex-wrap gap-1">
                    {row.prNodeIds.length > 0 ? (
                      row.prNodeIds.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onInspectNode(id, "1hop")}
                          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 hover:bg-slate-700 cursor-pointer"
                        >
                          PR #{shortId(id)}
                        </button>
                      ))
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 align-top whitespace-nowrap font-mono text-slate-300">
                  {row.codeCommitIds.length} code · {row.testCommitIds.length} tests
                </td>
                <td className="py-3 px-4 align-top">
                  <div className="flex flex-wrap gap-1">
                    {row.releaseVersions.length > 0 ? (
                      row.releaseVersions.map((ver) => (
                        <span
                          key={ver}
                          className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-slate-700 bg-slate-950 text-slate-200"
                        >
                          {ver}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 align-top whitespace-nowrap">
                  {row.compliant ? (
                    <span className="px-2 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-semibold">
                      Compliant
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {row.findingCodes.map((code) => (
                        <span
                          key={code}
                          className="px-2 py-0.5 rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-300 font-mono font-semibold"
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
                    className="px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 font-medium cursor-pointer"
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
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-sm text-slate-400">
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
