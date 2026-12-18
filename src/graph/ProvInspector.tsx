import type { GraphFocusMode, UnifiedProvEdge, UnifiedProvNode } from "./provGraphModel";

export interface ProvInspectorProps {
  selectedNode: UnifiedProvNode | null;
  selectedEdge: UnifiedProvEdge | null;
  allNodes: Map<string, UnifiedProvNode>;
  allEdges: ReadonlyArray<UnifiedProvEdge>;
  focusMode: GraphFocusMode;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onSetFocus: (nodeId: string, mode: GraphFocusMode) => void;
  onClearSelection: () => void;
}

export function ProvInspector({
  selectedNode,
  selectedEdge,
  allNodes,
  allEdges,
  focusMode,
  onSelectNode,
  onSelectEdge,
  onSetFocus,
  onClearSelection,
}: ProvInspectorProps) {
  if (selectedEdge) {
    const subject = allNodes.get(selectedEdge.subjectId);
    const object = allNodes.get(selectedEdge.objectId);
    return (
      <aside
        aria-label="Edge inspector"
        className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-4 text-xs"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono uppercase text-[10px] text-sky-400">prov:Relation</span>
            <h3 className="text-sm font-semibold text-slate-100 mt-0.5">
              prov:{selectedEdge.relationType}
            </h3>
            {selectedEdge.role && (
              <p className="font-mono text-slate-400 mt-0.5">role: {selectedEdge.role}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-slate-400 font-medium">Subject (From)</div>
          <button
            type="button"
            onClick={() => onSelectNode(selectedEdge.subjectId)}
            className="w-full text-left rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 hover:border-sky-500/60 cursor-pointer"
          >
            <div className="font-mono text-[10px] text-slate-400">
              {subject?.subType ?? "Node"} · {selectedEdge.subjectId}
            </div>
            <div className="font-medium text-slate-100 mt-0.5">
              {subject?.label ?? selectedEdge.subjectId}
            </div>
          </button>

          <div className="text-slate-400 font-medium pt-1">Object (To)</div>
          <button
            type="button"
            onClick={() => onSelectNode(selectedEdge.objectId)}
            className="w-full text-left rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 hover:border-sky-500/60 cursor-pointer"
          >
            <div className="font-mono text-[10px] text-slate-400">
              {object?.subType ?? "Node"} · {selectedEdge.objectId}
            </div>
            <div className="font-medium text-slate-100 mt-0.5">
              {object?.label ?? selectedEdge.objectId}
            </div>
          </button>
        </div>

        <div className="space-y-1">
          <div className="text-slate-400 font-medium">Attributes</div>
          <pre className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-300 overflow-x-auto">
            {JSON.stringify(selectedEdge.attributes, null, 2)}
          </pre>
        </div>
      </aside>
    );
  }

  if (!selectedNode) {
    return (
      <aside
        aria-label="Inspector empty state"
        className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3 text-xs text-slate-300"
      >
        <h3 className="text-sm font-semibold text-slate-100">Inspector</h3>
        <p className="text-slate-400 leading-relaxed">
          Click any <strong className="text-slate-200">node</strong> or{" "}
          <strong className="text-slate-200">edge</strong> to inspect its W3C PROV metadata, active
          governance findings, and qualified relations.
        </p>
        <p className="text-slate-400 leading-relaxed">
          Right-click any node (or use the focus controls once selected) to narrow the view to{" "}
          <strong className="text-slate-200">1-Hop</strong> or{" "}
          <strong className="text-slate-200">Full Lineage</strong>.
        </p>
        <div className="pt-2 border-t border-slate-800 space-y-1.5 text-[11px]">
          <div className="font-semibold text-slate-200">W3C PROV Shapes</div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-4 h-2.5 rounded-full border border-amber-400 bg-amber-950" />
            <span>Entity (Spec, Issue, PR, Release, Evidence, Env)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-4 h-2.5 rounded-xs border border-sky-400 bg-sky-950" />
            <span>Activity (Commit, Review, Verify, Approval, Deploy)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-4 h-2.5 border border-violet-400 bg-violet-950" />
            <span>Agent (Person · dashed violet = actedOnBehalfOf)</span>
          </div>
        </div>
      </aside>
    );
  }

  const outgoing = allEdges.filter((e) => e.subjectId === selectedNode.nodeId);
  const incoming = allEdges.filter((e) => e.objectId === selectedNode.nodeId);

  return (
    <aside
      aria-label="Node inspector"
      className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-4 text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="font-mono uppercase text-[10px] text-sky-400">
            prov:{selectedNode.kind} · {selectedNode.subType}
          </span>
          <h3 className="text-sm font-semibold text-slate-100 mt-0.5 break-words">
            {selectedNode.label}
          </h3>
          <p className="font-mono text-[11px] text-slate-400 break-all mt-0.5">
            {selectedNode.nodeId}
          </p>
        </div>
        <button
          type="button"
          onClick={onClearSelection}
          className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer shrink-0"
        >
          Close
        </button>
      </div>

      {/* Persistent focus actions mirroring the right-click context menu */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onSetFocus(selectedNode.nodeId, "1hop")}
          className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
            focusMode === "1hop"
              ? "border-sky-400 bg-sky-500/20 text-sky-200"
              : "border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500"
          }`}
        >
          Focus 1-Hop
        </button>
        <button
          type="button"
          onClick={() => onSetFocus(selectedNode.nodeId, "lineage")}
          className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
            focusMode === "lineage"
              ? "border-sky-400 bg-sky-500/20 text-sky-200"
              : "border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500"
          }`}
        >
          Full Lineage
        </button>
        {focusMode !== "all" && (
          <button
            type="button"
            onClick={() => onSetFocus(selectedNode.nodeId, "all")}
            className="px-2.5 py-1 rounded-md border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500 cursor-pointer"
          >
            Show All
          </button>
        )}
      </div>

      {selectedNode.findings.length > 0 && (
        <div className="space-y-2 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3">
          <div className="font-semibold text-rose-300">
            Active Governance Findings ({selectedNode.findings.length})
          </div>
          {selectedNode.findings.map((f, idx) => (
            <div key={`${f.ruleCode}-${idx}`} className="space-y-0.5">
              <div className="font-mono text-rose-200 font-semibold">
                {f.ruleCode}: {f.ruleName}
              </div>
              <p className="text-slate-300 leading-relaxed">{f.detail}</p>
            </div>
          ))}
        </div>
      )}

      {(selectedNode.startedAt || selectedNode.endedAt || selectedNode.createdAt) && (
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 font-mono text-[11px] text-slate-300 space-y-0.5">
          {selectedNode.createdAt && <div>createdAt: {selectedNode.createdAt}</div>}
          {selectedNode.startedAt && <div>startedAt: {selectedNode.startedAt}</div>}
          {selectedNode.endedAt && <div>endedAt: {selectedNode.endedAt}</div>}
        </div>
      )}

      <div className="space-y-2">
        <div className="text-slate-400 font-medium">Outgoing Relations ({outgoing.length})</div>
        {outgoing.length > 0 ? (
          <ul className="space-y-1">
            {outgoing.map((edge) => {
              const target = allNodes.get(edge.objectId);
              return (
                <li key={edge.edgeId} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectEdge(edge.edgeId)}
                    className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    {edge.relationType}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectNode(edge.objectId)}
                    className="text-left text-slate-200 hover:text-sky-300 truncate cursor-pointer"
                  >
                    → {target?.label ?? edge.objectId}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-slate-500">None</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="text-slate-400 font-medium">Incoming Relations ({incoming.length})</div>
        {incoming.length > 0 ? (
          <ul className="space-y-1">
            {incoming.map((edge) => {
              const source = allNodes.get(edge.subjectId);
              return (
                <li key={edge.edgeId} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectNode(edge.subjectId)}
                    className="text-left text-slate-200 hover:text-sky-300 truncate cursor-pointer"
                  >
                    {source?.label ?? edge.subjectId} →
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectEdge(edge.edgeId)}
                    className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    {edge.relationType}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-slate-500">None</p>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-slate-400 font-medium">Attributes</div>
        <pre className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-300 overflow-x-auto">
          {JSON.stringify(selectedNode.attributes, null, 2)}
        </pre>
      </div>
    </aside>
  );
}
