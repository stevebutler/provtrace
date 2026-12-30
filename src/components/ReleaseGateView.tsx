import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { GovernanceEvaluationResult } from "../../convex/lib/ruleEngine";
import type { GraphFocusMode } from "../graph/provGraphModel";
import { buildStaticShowcaseEvaluation } from "../lib/showcaseData";
import { ReleaseCombobox, type ReleaseComboboxOption } from "./ReleaseCombobox";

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

  const releaseOptions = useMemo<ReleaseComboboxOption[]>(
    () => [
      {
        value: "all",
        label: "All Releases",
        badge: `${evaluation.findings.length} findings`,
        badgeTone: evaluation.findings.length === 0 ? "pass" : "fail",
        meta: `${evaluation.releaseSummaries.length} releases`,
      },
      ...evaluation.releaseSummaries.map((rel) => ({
        value: rel.version,
        label: rel.version,
        badge: rel.status === "pass" ? "GATE PASS" : `FAIL · ${rel.findingCount}`,
        badgeTone: rel.status === "pass" ? ("pass" as const) : ("fail" as const),
        meta: rel.status === "pass" ? "All checks passed" : `${rel.findingCount} finding(s)`,
      })),
    ],
    [evaluation.findings.length, evaluation.releaseSummaries],
  );

  const selectedSummary = useMemo(
    () => evaluation.releaseSummaries.find((rel) => rel.version === selectedRelease) ?? null,
    [evaluation.releaseSummaries, selectedRelease],
  );

  const passingCount = useMemo(
    () => evaluation.releaseSummaries.filter((rel) => rel.status === "pass").length,
    [evaluation.releaseSummaries],
  );
  const failingCount = evaluation.releaseSummaries.length - passingCount;
  const activeRuleCount = useMemo(
    () => evaluation.ruleSummaries.filter((rule) => rule.status === "active").length,
    [evaluation.ruleSummaries],
  );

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

      {/* Scalable release combobox & active gate status summary */}
      <section
        aria-label="Release filter and gate summary"
        className="rounded-[8px] border border-outline-subtle bg-surface-card p-4 flex flex-wrap items-center justify-between gap-4"
      >
        <ReleaseCombobox
          label="Release"
          options={releaseOptions}
          value={selectedRelease}
          onChange={setSelectedRelease}
        />

        {selectedSummary ? (
          <div className="flex flex-wrap items-center gap-3 text-label">
            <span className="text-body font-mono font-semibold text-prov-entity tabular-nums">
              {selectedSummary.version}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-medium border tabular-nums ${
                selectedSummary.status === "pass"
                  ? "border-status-pass/40 bg-status-pass-surface text-status-pass"
                  : "border-finding-high/40 bg-finding-high-surface text-finding-high"
              }`}
            >
              {selectedSummary.status === "pass"
                ? "GATE PASS"
                : `FAIL · ${selectedSummary.findingCount}`}
            </span>
            <span className="text-ink-muted tabular-nums">
              {selectedSummary.status === "pass"
                ? "All active governance checks satisfied."
                : `${selectedSummary.findingCount} active governance finding(s).`}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-label tabular-nums">
            <span className="font-semibold text-ink">
              {evaluation.releaseSummaries.length} Releases Audited
            </span>
            <span className="px-2.5 py-0.5 rounded-full font-medium border border-status-pass/40 bg-status-pass-surface text-status-pass">
              {passingCount} passing
            </span>
            {failingCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full font-medium border border-finding-high/40 bg-finding-high-surface text-finding-high">
                {failingCount} failing
              </span>
            )}
            <span className="text-ink-muted">{activeRuleCount} active rules</span>
            <span className="px-2.5 py-0.5 rounded-full font-medium font-mono border border-outline-subtle bg-surface-container text-ink">
              {evaluation.findings.length} findings
            </span>
          </div>
        )}
      </section>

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
