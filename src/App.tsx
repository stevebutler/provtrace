import { useEffect, useState } from "react";
import { AuthControls } from "./components/AuthControls";
import { FeedbackPanel } from "./components/FeedbackPanel";
import { ProvenanceGraphView } from "./components/ProvenanceGraphView";

export type TabId = "graph" | "gate" | "traceability" | "feedback";

const TABS: ReadonlyArray<{ id: TabId; label: string; summary: string; req: string }> = [
  {
    id: "graph",
    label: "Provenance Graph",
    summary: "Interactive React Flow + ELK W3C PROV graph with first-class hoverable/clickable edges.",
    req: "REQ-006",
  },
  {
    id: "gate",
    label: "Release Gate",
    summary: "Live risk-based governance findings evaluated by the 5-block declarative rule engine.",
    req: "REQ-003, REQ-007",
  },
  {
    id: "traceability",
    label: "Traceability Matrix",
    summary: "End-to-end requirement coverage across issues, PRs, commits, verification, and deploys.",
    req: "REQ-007",
  },
  {
    id: "feedback",
    label: "Feedback",
    summary: "Public read-only showcase with GitHub OAuth sign-in for rate-limited user feedback.",
    req: "REQ-004, REQ-005",
  },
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

  const current = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 font-bold text-sm border border-sky-500/30">
              PT
            </span>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-100">ProvTrace</h1>
              <p className="text-xs text-slate-400">W3C PROV Provenance &amp; Risk-Based Governance</p>
            </div>
          </div>

          {convexConfigured ? (
            <AuthControls />
          ) : (
            <span className="text-xs px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-medium">
              Public Showcase · Read-Only
            </span>
          )}
        </div>

        <nav
          aria-label="Primary sections"
          className="mx-auto max-w-7xl px-4 flex gap-1 overflow-x-auto"
          role="tablist"
        >
          {TABS.map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectTab(tab.id)}
                className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-sky-400 text-sky-300"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl w-full flex-1 px-4 py-6">
        {activeTab === "graph" ? (
          <section role="tabpanel" aria-label={current.label}>
            <ProvenanceGraphView convexConfigured={convexConfigured} />
          </section>
        ) : (
          <section
            role="tabpanel"
            aria-label={current.label}
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-100">{current.label}</h2>
              <span className="font-mono text-xs px-2 py-0.5 rounded border border-slate-700 bg-slate-800 text-slate-300">
                {current.req}
              </span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{current.summary}</p>
            {activeTab === "feedback" &&
              (convexConfigured ? (
                <FeedbackPanel />
              ) : (
                <p className="text-xs text-slate-400">
                  Set <code className="font-mono text-slate-300">VITE_CONVEX_URL</code> to connect
                  GitHub OAuth and live feedback submission.
                </p>
              ))}
          </section>
        )}
      </main>
    </div>
  );
}
