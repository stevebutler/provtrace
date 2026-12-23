import { useEffect, useState } from "react";
import { AuthControls } from "./components/AuthControls";
import { ProvenanceGraphView } from "./components/ProvenanceGraphView";
import { ReleaseGateView } from "./components/ReleaseGateView";
import { RuleBuilderView } from "./components/RuleBuilderView";
import { TraceabilityMatrixView } from "./components/TraceabilityMatrixView";
import type { GraphFocusMode } from "./graph/provGraphModel";
import type { GraphInspectTarget } from "./lib/showcaseData";

export const GITHUB_NEW_ISSUE_URL = "https://github.com/stevebutler/provtrace/issues/new";

export type TabId = "graph" | "gate" | "rules" | "traceability";

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: "graph", label: "Provenance Graph" },
  { id: "gate", label: "Release Gate" },
  { id: "rules", label: "Rules" },
  { id: "traceability", label: "Traceability Matrix" },
];

function tabFromHash(hash: string): TabId {
  const cleaned = hash.replace(/^#\/?/, "").trim();
  const match = TABS.find((t) => t.id === cleaned);
  return match ? match.id : "graph";
}

export interface AppProps {
  convexConfigured?: boolean;
}

export function App({ convexConfigured = false }: AppProps) {
  const [activeTab, setActiveTab] = useState<TabId>(() => tabFromHash(window.location.hash));
  const [inspectTarget, setInspectTarget] = useState<GraphInspectTarget | null>(null);

  useEffect(() => {
    const onHashChange = () => setActiveTab(tabFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const selectTab = (id: TabId) => {
    setActiveTab(id);
    if (window.location.hash !== `#/${id}`) {
      window.location.hash = `#/${id}`;
    }
  };

  const handleInspectNode = (nodeId: string, focusMode: GraphFocusMode) => {
    setInspectTarget({ nodeId, focusMode, preset: "all", nonce: Date.now() });
    selectTab("graph");
  };

  const current = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-ink">
      <header className="border-b border-outline-subtle bg-surface-card">
        <div className="mx-auto max-w-7xl px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-primary"
              aria-hidden="true"
            >
              <svg width="36" height="36" viewBox="0 0 32 32" fill="none">
                <path
                  d="M16 24V8h5a4.5 4.5 0 0 1 0 9H6.5"
                  stroke="#FFFFFF"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M10.5 13.2L6.5 17l4 3.8"
                  stroke="#FFFFFF"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h1 className="font-headline text-headline font-bold text-ink">ProvTrace</h1>
              <p className="text-label text-ink-muted">
                W3C PROV Provenance &amp; Risk-Based Governance
              </p>
            </div>
          </div>

          {convexConfigured ? (
            <AuthControls />
          ) : (
            <span className="text-label font-medium text-ink-muted">
              Public Showcase · Read-Only
            </span>
          )}
        </div>

        <nav
          aria-label="Primary sections"
          className="mx-auto max-w-7xl px-6 flex flex-wrap items-center justify-between gap-4"
        >
          <div role="tablist" aria-label="Primary sections" className="flex gap-6 overflow-x-auto">
            {TABS.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => selectTab(tab.id)}
                  className={`py-2.5 text-label font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <a
            href={GITHUB_NEW_ISSUE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-2 text-label font-medium text-primary hover:underline whitespace-nowrap rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>Feedback (GitHub Issue)</span>
            <span aria-hidden="true">↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl w-full flex-1 px-6 py-6">
        <section role="tabpanel" aria-label={current.label}>
          {activeTab === "graph" && (
            <ProvenanceGraphView
              convexConfigured={convexConfigured}
              inspectTarget={inspectTarget}
            />
          )}
          {activeTab === "gate" && (
            <ReleaseGateView
              convexConfigured={convexConfigured}
              onInspectNode={handleInspectNode}
            />
          )}
          {activeTab === "rules" && (
            <RuleBuilderView
              convexConfigured={convexConfigured}
              onInspectNode={handleInspectNode}
            />
          )}
          {activeTab === "traceability" && (
            <TraceabilityMatrixView
              convexConfigured={convexConfigured}
              onInspectNode={handleInspectNode}
            />
          )}
        </section>
      </main>
    </div>
  );
}
