import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { GovernanceEvaluationResult } from "../../convex/lib/ruleEngine";
import type { GraphFocusMode } from "../graph/provGraphModel";
import { buildStaticShowcaseEvaluation } from "../lib/showcaseData";

export interface ReleaseGateViewProps {
  convexConfigured: boolean;
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}

function severityClasses(severity: "high" | "medium" | "low"): string {
  if (severity === "high") {
    return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
  if (severity === "medium") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return "border-sky-500/40 bg-sky-500/15 text-sky-300";
}

function AdminReseedButton() {
  const { isAuthenticated } = useConvexAuth();
  const currentUser = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
  const reseed = useMutation(api.seed.reseedShowcase);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isAuthenticated || !currentUser?.isAdmin) return null;

  const handleReseed = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await reseed({});
      setStatus(
        `Re-seeded (${res.counts.entities} entities, ${res.counts.activities} activities, ${res.counts.rules} rules).`,
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Re-seed failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleReseed()}
        className="px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/15 text-xs font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 cursor-pointer"
      >
        {busy ? "Re-seeding…" : "Re-seed Showcase"}
      </button>
      {status && <span className="text-xs text-slate-400">{status}</span>}
    </div>
  );
}

function ReleaseGateContent({
  evaluation,
  sourceLabel,
  showAdminActions,
  onInspectNode,
}: {
  evaluation: GovernanceEvaluationResult;
  sourceLabel: string;
  showAdminActions: boolean;
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const [selectedRelease, setSelectedRelease] = useState<string>("all");

  const visibleFindings = useMemo(
    () =>
      selectedRelease === "all"
        ? evaluation.findings
        : evaluation.findings.filter((f) => f.release === selectedRelease),
    [evaluation.findings, selectedRelease],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Release Gate &amp; Findings</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live risk-based governance evaluation across PyLedger releases ({sourceLabel}).
          </p>
        </div>
        {showAdminActions && <AdminReseedButton />}
      </div>

      {/* Per-release gate readiness cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setSelectedRelease("all")}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            selectedRelease === "all"
              ? "border-sky-400 bg-slate-900"
              : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-slate-400">ALL RELEASES</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-semibold border border-slate-700 bg-slate-800 text-slate-200">
              {evaluation.findings.length} findings
            </span>
          </div>
          <div className="text-sm font-semibold text-slate-100 mt-2">
            {evaluation.releaseSummaries.length} Releases Audited
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {evaluation.ruleSummaries.filter((r) => r.status === "active").length} active rules
          </div>
        </button>

        {evaluation.releaseSummaries.map((rel) => {
          const isSelected = selectedRelease === rel.version;
          const isPass = rel.status === "pass";
          return (
            <button
              key={rel.version}
              type="button"
              onClick={() => setSelectedRelease(rel.version)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                isSelected
                  ? "border-sky-400 bg-slate-900"
                  : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-mono font-semibold text-slate-100">
                  {rel.version}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${
                    isPass
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {isPass ? "GATE PASS" : `FAIL · ${rel.findingCount}`}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-2">
                {isPass
                  ? "All active governance checks satisfied."
                  : `${rel.findingCount} active governance finding(s).`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Findings list */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100">
            Active Findings ({visibleFindings.length})
          </h3>
          {selectedRelease !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedRelease("all")}
              className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              Show all releases
            </button>
          )}
        </div>

        {visibleFindings.length === 0 ? (
          <div className="p-6 text-sm text-emerald-300">
            Zero governance findings for {selectedRelease}. Release gate passed.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60">
                  <th className="py-2.5 px-4 font-medium">Rule</th>
                  <th className="py-2.5 px-4 font-medium">Severity</th>
                  <th className="py-2.5 px-4 font-medium">Release</th>
                  <th className="py-2.5 px-4 font-medium">Subject Node</th>
                  <th className="py-2.5 px-4 font-medium">Detail</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {visibleFindings.map((finding, idx) => (
                  <tr
                    key={`${finding.ruleCode}-${finding.nodeId}-${idx}`}
                    className="hover:bg-slate-900/80"
                  >
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-100">
                        {finding.ruleCode}
                      </div>
                      <div className="text-[11px] text-slate-400">{finding.ruleName}</div>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono uppercase text-[10px] font-semibold ${severityClasses(
                          finding.severity,
                        )}`}
                      >
                        {finding.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap font-mono text-slate-300">
                      {finding.release ?? "—"}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-slate-100">{finding.nodeLabel}</div>
                      <div className="font-mono text-[11px] text-slate-400">{finding.nodeId}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-slate-300 max-w-md leading-relaxed">
                      {finding.detail}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectNode(finding.nodeId, "1hop")}
                        className="px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 font-medium cursor-pointer"
                      >
                        Inspect in Graph →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active governance rule catalog summary */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-100">
            Rule Catalog ({evaluation.ruleSummaries.length})
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
          {evaluation.ruleSummaries.map((rule) => (
            <div
              key={rule.code}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-slate-100">{rule.code}</span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                    rule.findingCount === 0
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {rule.findingCount === 0 ? "PASS" : `${rule.findingCount} finding(s)`}
                </span>
              </div>
              <div className="font-medium text-slate-200">{rule.name}</div>
              <div className="text-[11px] text-slate-400">
                {rule.category} · {rule.passedCount}/{rule.matchedCount} checked passed
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ConvexReleaseGate({
  onInspectNode,
}: {
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const evaluation = useQuery(api.governance.evaluateShowcase);

  if (evaluation === undefined) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-sm text-slate-400">
        Loading live Release Gate evaluation from Convex…
      </div>
    );
  }

  if (evaluation === null) {
    return (
      <ReleaseGateContent
        evaluation={buildStaticShowcaseEvaluation()}
        sourceLabel="Static Fallback"
        showAdminActions
        onInspectNode={onInspectNode}
      />
    );
  }

  return (
    <ReleaseGateContent
      evaluation={evaluation}
      sourceLabel="Live Convex"
      showAdminActions
      onInspectNode={onInspectNode}
    />
  );
}

function StaticReleaseGate({
  onInspectNode,
}: {
  onInspectNode: (nodeId: string, focusMode: GraphFocusMode) => void;
}) {
  const evaluation = useMemo(() => buildStaticShowcaseEvaluation(), []);
  return (
    <ReleaseGateContent
      evaluation={evaluation}
      sourceLabel="Static Demo Data"
      showAdminActions={false}
      onInspectNode={onInspectNode}
    />
  );
}

export function ReleaseGateView({ convexConfigured, onInspectNode }: ReleaseGateViewProps) {
  return convexConfigured ? (
    <ConvexReleaseGate onInspectNode={onInspectNode} />
  ) : (
    <StaticReleaseGate onInspectNode={onInspectNode} />
  );
}
