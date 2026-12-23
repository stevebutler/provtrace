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
    return "border-finding-high/40 bg-finding-high-surface text-finding-high";
  }
  if (severity === "medium") {
    return "border-secondary/40 bg-secondary-container text-on-secondary-container";
  }
  return "border-prov-entity-border bg-prov-entity-surface text-prov-entity";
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
        className="px-3 py-1.5 rounded-[6px] border border-primary bg-surface-card text-label font-medium text-primary hover:bg-surface-container disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {busy ? "Re-seeding…" : "Re-seed Showcase"}
      </button>
      {status && <span className="text-label text-ink-muted">{status}</span>}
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
          <h2 className="font-headline text-title font-semibold text-ink">
            Release Gate &amp; Findings
          </h2>
          <p className="text-label text-ink-muted mt-0.5">
            Live risk-based governance evaluation across PyLedger releases ({sourceLabel}).
          </p>
        </div>
        {showAdminActions && <AdminReseedButton />}
      </div>

      {/* Per-release gate readiness cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          aria-pressed={selectedRelease === "all"}
          onClick={() => setSelectedRelease("all")}
          className={`text-left rounded-[8px] p-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            selectedRelease === "all"
              ? "border-2 border-primary bg-surface-card"
              : "border border-outline bg-surface-card hover:bg-surface-low"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-label font-mono text-ink-muted">ALL RELEASES</span>
            <span className="text-label px-2.5 py-0.5 rounded-full font-medium font-mono tabular-nums border border-outline-subtle bg-surface-container text-ink">
              {evaluation.findings.length} findings
            </span>
          </div>
          <div className="text-body font-semibold text-ink mt-2 tabular-nums">
            {evaluation.releaseSummaries.length} Releases Audited
          </div>
          <div className="text-label text-ink-muted mt-0.5 tabular-nums">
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
              aria-pressed={isSelected}
              onClick={() => setSelectedRelease(rel.version)}
              className={`text-left rounded-[8px] p-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isSelected
                  ? "border-2 border-primary bg-surface-card"
                  : "border border-outline bg-surface-card hover:bg-surface-low"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-mono font-semibold text-prov-entity tabular-nums">
                  {rel.version}
                </span>
                <span
                  className={`text-label px-2.5 py-0.5 rounded-full font-medium border tabular-nums ${
                    isPass
                      ? "border-status-pass/40 bg-status-pass-surface text-status-pass"
                      : "border-finding-high/40 bg-finding-high-surface text-finding-high"
                  }`}
                >
                  {isPass ? "GATE PASS" : `FAIL · ${rel.findingCount}`}
                </span>
              </div>
              <div className="text-label text-ink-muted mt-2 tabular-nums">
                {isPass
                  ? "All active governance checks satisfied."
                  : `${rel.findingCount} active governance finding(s).`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Findings list */}
      <div className="rounded-[8px] border border-outline-subtle bg-surface-card overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-subtle flex flex-wrap items-center justify-between gap-2">
          <h3
            id="release-gate-findings-heading"
            className="font-headline text-title font-semibold text-ink tabular-nums"
          >
            Active Findings ({visibleFindings.length})
          </h3>
          {selectedRelease !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedRelease("all")}
              className="text-label font-medium text-primary hover:underline cursor-pointer rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Show all releases
            </button>
          )}
        </div>

        {visibleFindings.length === 0 ? (
          <div className="p-6 text-body text-status-pass bg-status-pass-surface/60">
            Zero governance findings for {selectedRelease}. Release gate passed.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="release-gate-findings-heading"
            className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <table className="w-full text-left text-body border-collapse">
              <thead>
                <tr className="border-b border-outline-subtle bg-surface-low text-ink-muted">
                  <th scope="col" className="py-3 px-4 text-label font-medium">
                    Rule
                  </th>
                  <th scope="col" className="py-3 px-4 text-label font-medium">
                    Severity
                  </th>
                  <th scope="col" className="py-3 px-4 text-label font-medium">
                    Release
                  </th>
                  <th scope="col" className="py-3 px-4 text-label font-medium">
                    Subject Node
                  </th>
                  <th scope="col" className="py-3 px-4 text-label font-medium">
                    Detail
                  </th>
                  <th scope="col" className="py-3 px-4 text-label font-medium text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-subtle">
                {visibleFindings.map((finding, idx) => (
                  <tr
                    key={`${finding.ruleCode}-${finding.nodeId}-${idx}`}
                    className="hover:bg-surface-low/60"
                  >
                    <th
                      scope="row"
                      className="py-3 px-4 align-top whitespace-nowrap font-normal text-left"
                    >
                      <div className="font-mono text-label font-medium text-ink">
                        {finding.ruleCode}
                      </div>
                      <div className="text-label text-ink-muted">{finding.ruleName}</div>
                    </th>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border font-mono uppercase text-label font-medium ${severityClasses(
                          finding.severity,
                        )}`}
                      >
                        {finding.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap font-mono text-label text-prov-entity tabular-nums">
                      {finding.release ?? "—"}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="text-body font-medium text-ink">{finding.nodeLabel}</div>
                      <div className="font-mono text-label text-ink-muted">{finding.nodeId}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-label text-ink-muted max-w-md leading-relaxed">
                      {finding.detail}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectNode(finding.nodeId, "1hop")}
                        className="px-2.5 py-1 rounded-[6px] border border-primary bg-surface-card text-label font-medium text-primary hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
      <section
        aria-labelledby="release-gate-catalog-heading"
        className="rounded-[8px] border border-outline-subtle bg-surface-card overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-outline-subtle">
          <h3
            id="release-gate-catalog-heading"
            className="font-headline text-title font-semibold text-ink tabular-nums"
          >
            Rule Catalog ({evaluation.ruleSummaries.length})
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
          {evaluation.ruleSummaries.map((rule) => (
            <div
              key={rule.code}
              className="rounded-[6px] border border-outline-subtle bg-surface-low p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-label font-medium text-ink">{rule.code}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-label font-medium border tabular-nums ${
                    rule.findingCount === 0
                      ? "border-status-pass/40 bg-status-pass-surface text-status-pass"
                      : "border-finding-high/40 bg-finding-high-surface text-finding-high"
                  }`}
                >
                  {rule.findingCount === 0 ? "PASS" : `${rule.findingCount} finding(s)`}
                </span>
              </div>
              <div className="text-body font-medium text-ink">{rule.name}</div>
              <div className="text-label text-ink-muted tabular-nums">
                {rule.category} · {rule.passedCount}/{rule.matchedCount} checked passed
              </div>
            </div>
          ))}
        </div>
      </section>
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
      <div className="rounded-[8px] border border-outline-subtle bg-surface-card p-8 text-body text-ink-muted">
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
