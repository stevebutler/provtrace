import {
  expandCompactUri,
  getEdgeOntologyCompactUris,
  getNodeOntologyTypes,
} from "../../convex/lib/ontologyMapping";
import { getNodeKindStyle, getRelationStyle } from "./provColors";
import type { GraphFocusMode, UnifiedProvEdge, UnifiedProvNode } from "./provGraphModel";
import { PinIcon } from "./ProvNodes";

export interface ProvInspectorProps {
  selectedNode: UnifiedProvNode | null;
  selectedEdge: UnifiedProvEdge | null;
  allNodes: Map<string, UnifiedProvNode>;
  allEdges: ReadonlyArray<UnifiedProvEdge>;
  focusMode: GraphFocusMode;
  focusNode?: UnifiedProvNode | null;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onSetFocus: (nodeId: string, mode: GraphFocusMode) => void;
  onClearSelection: () => void;
}

function ActiveFocusContextBar({
  focusMode,
  focusNode,
  helperText,
  onSelectNode,
}: {
  focusMode: Exclude<GraphFocusMode, "all">;
  focusNode: UnifiedProvNode;
  helperText?: string;
  onSelectNode: (nodeId: string) => void;
}) {
  return (
    <div className="rounded-[6px] border border-secondary bg-secondary-container px-2.5 py-2 text-label text-on-secondary-container space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <PinIcon size={13} />
        <span>{focusMode === "lineage" ? "Full Lineage focus:" : "1-Hop focus:"}</span>
        <button
          type="button"
          onClick={() => onSelectNode(focusNode.nodeId)}
          className="text-left font-medium underline decoration-secondary/70 underline-offset-2 hover:decoration-secondary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-[3px]"
        >
          {focusNode.label}
        </button>
      </div>
      {helperText && <p className="text-on-secondary-container/90">{helperText}</p>}
    </div>
  );
}

function formatAttributeValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function RelationPill({
  edge,
  onSelectEdge,
}: {
  edge: UnifiedProvEdge;
  onSelectEdge: (edgeId: string) => void;
}) {
  const style = getRelationStyle(edge.relationType);
  return (
    <button
      type="button"
      onClick={() => onSelectEdge(edge.edgeId)}
      style={{
        backgroundColor: style.surface,
        borderColor: style.stroke,
        color: style.stroke,
      }}
      className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-label font-medium hover:brightness-95 cursor-pointer shrink-0"
    >
      {edge.relationType}
    </button>
  );
}

/**
 * Full-width horizontal Inspector displayed underneath the graph canvas with
 * relation badges color-matched 1:1 to graph edges (REQ-006, REQ-014).
 */
export function ProvInspector({
  selectedNode,
  selectedEdge,
  allNodes,
  allEdges,
  focusMode,
  focusNode = null,
  onSelectNode,
  onSelectEdge,
  onSetFocus,
  onClearSelection,
}: ProvInspectorProps) {
  if (selectedEdge) {
    const subject = allNodes.get(selectedEdge.subjectId);
    const object = allNodes.get(selectedEdge.objectId);
    const relStyle = getRelationStyle(selectedEdge.relationType);
    const subjectStyle = subject ? getNodeKindStyle(subject.kind) : null;
    const objectStyle = object ? getNodeKindStyle(object.kind) : null;
    const attrEntries = Object.entries(selectedEdge.attributes);
    const derivedCompactUris = getEdgeOntologyCompactUris(
      {
        relationType: selectedEdge.relationType,
        subjectId: selectedEdge.subjectId,
        objectId: selectedEdge.objectId,
        role: selectedEdge.role,
      },
      subject ? { kind: subject.kind, subType: subject.subType, attributes: subject.attributes } : undefined,
      object ? { kind: object.kind, subType: object.subType } : undefined,
    ).filter((uri) => uri !== `prov:${selectedEdge.relationType}`);

    return (
      <aside
        aria-label="Edge inspector"
        className="rounded-[8px] border border-outline-subtle bg-surface-card p-5 text-body text-ink"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-2 lg:border-r lg:border-outline-subtle lg:pr-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                <div className="text-label font-medium text-ink-muted">prov:Relation</div>
                <span
                  style={{
                    backgroundColor: relStyle.surface,
                    borderColor: relStyle.stroke,
                    color: relStyle.stroke,
                  }}
                  className="inline-flex items-center rounded-full border px-3 py-0.5 font-mono text-label font-medium"
                >
                  prov:{selectedEdge.relationType}
                </span>
                {selectedEdge.role && (
                  <p className="font-mono text-label text-ink-muted">role: {selectedEdge.role}</p>
                )}
                {derivedCompactUris.length > 0 && (
                  <div className="space-y-1 pt-2">
                    <div className="text-label font-medium text-ink-muted">Mapped Terms</div>
                    <div className="flex flex-wrap gap-1.5">
                      {derivedCompactUris.map((uri) => (
                        <span
                          key={uri}
                          title={expandCompactUri(uri)}
                          className="inline-flex items-center rounded-[6px] border border-outline-subtle bg-surface-low px-2 py-0.5 font-mono text-label text-ink-muted"
                        >
                          {uri}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClearSelection}
                className="px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-low cursor-pointer"
              >
                Close
              </button>
            </div>
            {focusMode !== "all" && focusNode && (
              <ActiveFocusContextBar
                focusMode={focusMode}
                focusNode={focusNode}
                onSelectNode={onSelectNode}
              />
            )}
          </div>

          <div className="lg:col-span-4 space-y-2 lg:border-r lg:border-outline-subtle lg:pr-5">
            <div className="text-label font-medium text-ink-muted">Connected Nodes</div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onSelectNode(selectedEdge.subjectId)}
                className="w-full text-left rounded-[6px] border border-outline-subtle bg-surface-low px-3 py-2 hover:border-primary cursor-pointer"
              >
                <div className="text-label text-ink-muted">
                  From ·{" "}
                  <span style={{ color: subjectStyle?.text }}>
                    {subject?.subType ?? "Node"}
                  </span>
                </div>
                <div className="font-medium text-body text-ink mt-0.5">
                  {subject?.label ?? selectedEdge.subjectId}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onSelectNode(selectedEdge.objectId)}
                className="w-full text-left rounded-[6px] border border-outline-subtle bg-surface-low px-3 py-2 hover:border-primary cursor-pointer"
              >
                <div className="text-label text-ink-muted">
                  To ·{" "}
                  <span style={{ color: objectStyle?.text }}>
                    {object?.subType ?? "Node"}
                  </span>
                </div>
                <div className="font-medium text-body text-ink mt-0.5">
                  {object?.label ?? selectedEdge.objectId}
                </div>
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-2">
            <div className="text-label font-medium text-ink-muted">Attributes</div>
            {attrEntries.length > 0 ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-label">
                {attrEntries.map(([key, value]) => (
                  <div key={key} className="contents">
                    <dt className="text-ink-muted font-medium">{key}</dt>
                    <dd className="min-w-0 font-mono text-ink break-words">
                      {formatAttributeValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-label text-ink-muted">No attributes recorded.</p>
            )}
          </div>
        </div>
      </aside>
    );
  }

  if (!selectedNode) {
    return (
      <aside
        aria-label="Inspector empty state"
        className="rounded-[8px] border border-outline-subtle bg-surface-card px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-body text-ink-muted"
      >
        <p>
          Click any <strong className="font-semibold text-ink">node</strong> or{" "}
          <strong className="font-semibold text-ink">edge</strong> to inspect its W3C PROV
          metadata, findings, and relations. Right-click a node for{" "}
          <strong className="font-semibold text-ink">1-Hop</strong> or{" "}
          <strong className="font-semibold text-ink">Full Lineage</strong> focus.
        </p>
        <div className="flex flex-wrap items-center gap-3 text-label text-ink">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 h-3 rounded-full border border-prov-entity-border bg-prov-entity-surface" />
            Entity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 h-3 rounded-[2px] border border-prov-activity-border bg-prov-activity-surface" />
            Activity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 h-3 border border-prov-agent-border bg-prov-agent-surface" style={{ clipPath: "polygon(50% 0%, 100% 35%, 100% 100%, 0% 100%, 0% 35%)" }} />
            Agent
          </span>
        </div>
      </aside>
    );
  }

  const nodeStyle = getNodeKindStyle(selectedNode.kind);
  const ontologyTypes = getNodeOntologyTypes(selectedNode.kind, selectedNode.subType);
  const isSelectedFocusRoot = focusMode !== "all" && focusNode?.nodeId === selectedNode.nodeId;
  const isOneHopActive = isSelectedFocusRoot && focusMode === "1hop";
  const isLineageActive = isSelectedFocusRoot && focusMode === "lineage";
  const outgoing = allEdges.filter((e) => e.subjectId === selectedNode.nodeId);
  const incoming = allEdges.filter((e) => e.objectId === selectedNode.nodeId);
  const attrEntries: Array<[string, unknown]> = [
    ...(selectedNode.createdAt ? ([["createdAt", selectedNode.createdAt]] as Array<[string, unknown]>) : []),
    ...(selectedNode.startedAt ? ([["startedAt", selectedNode.startedAt]] as Array<[string, unknown]>) : []),
    ...(selectedNode.endedAt ? ([["endedAt", selectedNode.endedAt]] as Array<[string, unknown]>) : []),
    ...Object.entries(selectedNode.attributes),
  ];

  return (
    <aside
      aria-label="Node inspector"
      className="rounded-[8px] border border-outline-subtle bg-surface-card p-5 text-body text-ink"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Identity, findings & focus controls */}
        <div className="lg:col-span-4 space-y-3 lg:border-r lg:border-outline-subtle lg:pr-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{
                    backgroundColor: nodeStyle.surface,
                    borderColor: nodeStyle.stroke,
                    color: nodeStyle.text,
                  }}
                  className="inline-flex items-center px-2 py-0.5 rounded-[6px] border text-label font-medium"
                >
                  {nodeStyle.label}
                </span>
                <span className="text-label text-ink-muted">{selectedNode.subType}</span>
                {isSelectedFocusRoot && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-secondary bg-secondary-container px-2 py-0.5 text-label font-medium text-on-secondary-container">
                    <PinIcon size={13} />
                    <span>{focusMode === "lineage" ? "Full Lineage Focus" : "1-Hop Focus"}</span>
                  </span>
                )}
              </div>
              <h3 className="font-headline text-title font-semibold text-ink leading-snug">
                {selectedNode.label}
              </h3>
              <p className="font-mono text-label text-ink-muted break-all">{selectedNode.nodeId}</p>
              <div className="space-y-1 pt-1">
                <div className="text-label font-medium text-ink-muted">Ontology Types</div>
                <div className="flex flex-wrap gap-1.5">
                  {ontologyTypes.map((uri) => (
                    <span
                      key={uri}
                      title={expandCompactUri(uri)}
                      className="inline-flex items-center rounded-[6px] border border-outline-subtle bg-surface-low px-2 py-0.5 font-mono text-label text-ink-muted"
                    >
                      {uri}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              className="shrink-0 px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink hover:bg-surface-low cursor-pointer"
            >
              Close
            </button>
          </div>

          {selectedNode.findings.length > 0 && (
            <div className="space-y-2">
              {selectedNode.findings.map((f, idx) => (
                <div
                  key={`${f.ruleCode}-${idx}`}
                  className="rounded-[6px] border border-finding-high bg-finding-high-surface p-2.5 space-y-1 text-label"
                >
                  <div className="font-mono font-semibold text-finding-high">
                    {f.ruleCode} · {f.severity}
                  </div>
                  <p className="text-ink leading-relaxed">{f.detail}</p>
                </div>
              ))}
            </div>
          )}

          {focusMode !== "all" && focusNode && !isSelectedFocusRoot && (
            <ActiveFocusContextBar
              focusMode={focusMode}
              focusNode={focusNode}
              helperText="Use 1-Hop or Full Lineage below to refocus on this node."
              onSelectNode={onSelectNode}
            />
          )}

          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              aria-pressed={isOneHopActive}
              onClick={() => onSetFocus(selectedNode.nodeId, "1hop")}
              className={`px-2.5 py-1 rounded-[6px] border text-label font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isOneHopActive
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline bg-surface-card text-ink hover:bg-surface-low"
              }`}
            >
              1-Hop
            </button>
            <button
              type="button"
              aria-pressed={isLineageActive}
              onClick={() => onSetFocus(selectedNode.nodeId, "lineage")}
              className={`px-2.5 py-1 rounded-[6px] border text-label font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isLineageActive
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline bg-surface-card text-ink hover:bg-surface-low"
              }`}
            >
              Full Lineage
            </button>
            {focusMode !== "all" && (
              <button
                type="button"
                onClick={() => onSetFocus(selectedNode.nodeId, "all")}
                className="px-2.5 py-1 rounded-[6px] border border-outline bg-surface-card text-label font-medium text-ink-muted hover:text-ink hover:bg-surface-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Show All
              </button>
            )}
          </div>
        </div>

        {/* Column 2: Attributes */}
        <div className="lg:col-span-4 space-y-2 lg:border-r lg:border-outline-subtle lg:pr-5">
          <div className="text-label font-medium text-ink-muted">Attributes</div>
          {attrEntries.length > 0 ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-label items-baseline">
              {attrEntries.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-ink-muted font-medium">{key}</dt>
                  <dd className="min-w-0 font-mono text-ink break-words">
                    {formatAttributeValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-label text-ink-muted">No attributes recorded.</p>
          )}
        </div>

        {/* Column 3: Outgoing & Incoming W3C PROV Relations */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-label font-medium text-ink-muted">W3C PROV Relations</div>

          <div className="grid grid-cols-[76px_1fr] gap-x-2 gap-y-2 items-start text-label">
            <span className="text-ink-muted font-medium pt-0.5">Outgoing</span>
            {outgoing.length > 0 ? (
              <ul className="space-y-1.5">
                {outgoing.map((edge) => {
                  const target = allNodes.get(edge.objectId);
                  const targetStyle = target ? getNodeKindStyle(target.kind) : null;
                  return (
                    <li key={edge.edgeId} className="flex flex-wrap items-center gap-1.5">
                      <RelationPill edge={edge} onSelectEdge={onSelectEdge} />
                      <span aria-hidden="true" className="text-ink-muted">
                        →
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectNode(edge.objectId)}
                        style={{ color: targetStyle?.text }}
                        className="text-left font-mono hover:underline break-words cursor-pointer"
                      >
                        {target?.label ?? edge.objectId}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <span className="text-ink-muted pt-0.5">None</span>
            )}

            <span className="text-ink-muted font-medium pt-0.5">Incoming</span>
            {incoming.length > 0 ? (
              <ul className="space-y-1.5">
                {incoming.map((edge) => {
                  const source = allNodes.get(edge.subjectId);
                  const sourceStyle = source ? getNodeKindStyle(source.kind) : null;
                  return (
                    <li key={edge.edgeId} className="flex flex-wrap items-center gap-1.5">
                      <RelationPill edge={edge} onSelectEdge={onSelectEdge} />
                      <span aria-hidden="true" className="text-ink-muted">
                        ←
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectNode(edge.subjectId)}
                        style={{ color: sourceStyle?.text }}
                        className="text-left font-mono hover:underline break-words cursor-pointer"
                      >
                        {source?.label ?? edge.subjectId}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <span className="text-ink-muted pt-0.5">None</span>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
