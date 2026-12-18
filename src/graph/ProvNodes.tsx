import { Handle, type NodeProps, Position } from "@xyflow/react";
import type { ProvFlowNode } from "./elkLayout";

function FindingBadges({ codes }: { codes: string[] }) {
  if (codes.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {codes.map((code) => (
        <span
          key={code}
          className="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/50"
        >
          {code}
        </span>
      ))}
    </div>
  );
}

/** W3C PROV Entity rendered as a rounded oval/capsule (REQ-006). */
export function ProvEntityNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot } = data;
  const hasFindings = prov.findings.length > 0;
  const ringClass = isSelected
    ? "ring-2 ring-sky-400 border-sky-400"
    : hasFindings
      ? "border-rose-400/80"
      : "border-amber-400/60";

  return (
    <div
      className={`relative w-[230px] min-h-[72px] rounded-full border-2 bg-amber-950/60 px-5 py-2.5 shadow-md transition-opacity ${ringClass} ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      <Handle
        type="source"
        position={Position.Left}
        id="left-out"
        className="!w-2 !h-2 !bg-amber-400 !border-slate-900"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right-in"
        className="!w-2 !h-2 !bg-amber-400 !border-slate-900"
      />
      <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase tracking-wide text-amber-300">
        <span>{prov.subType}</span>
        {isFocusRoot && (
          <span className="px-1.5 rounded bg-sky-500/20 text-sky-300">Focus</span>
        )}
      </div>
      <div className="text-xs font-semibold text-slate-100 leading-snug line-clamp-2 mt-0.5">
        {prov.label}
      </div>
      <FindingBadges codes={[...new Set(prov.findings.map((f) => f.ruleCode))]} />
    </div>
  );
}

/** W3C PROV Activity rendered as a sharp rectangle (REQ-006). */
export function ProvActivityNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot } = data;
  const hasFindings = prov.findings.length > 0;
  const ringClass = isSelected
    ? "ring-2 ring-sky-400 border-sky-300"
    : hasFindings
      ? "border-rose-400/80"
      : "border-sky-400/60";

  return (
    <div
      className={`relative w-[236px] min-h-[76px] rounded-sm border-2 bg-sky-950/70 px-3 py-2 shadow-md transition-opacity ${ringClass} ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      <Handle
        type="source"
        position={Position.Left}
        id="left-out"
        className="!w-2 !h-2 !bg-sky-400 !border-slate-900"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right-in"
        className="!w-2 !h-2 !bg-sky-400 !border-slate-900"
      />
      <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase tracking-wide text-sky-300">
        <span>{prov.subType}</span>
        {isFocusRoot && (
          <span className="px-1.5 rounded bg-sky-500/20 text-sky-200">Focus</span>
        )}
      </div>
      <div className="text-xs font-semibold text-slate-100 leading-snug line-clamp-2 mt-0.5">
        {prov.label}
      </div>
      <FindingBadges codes={[...new Set(prov.findings.map((f) => f.ruleCode))]} />
    </div>
  );
}

/** W3C PROV Agent rendered as a classic house/pentagon silhouette (REQ-006). */
export function ProvAgentNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot } = data;
  const isAi = prov.subType === "SoftwareAgent";
  const strokeColor = isSelected ? "#38bdf8" : isAi ? "#34d399" : "#a78bfa";
  const fillColor = isAi ? "rgba(6, 78, 59, 0.72)" : "rgba(46, 16, 101, 0.72)";

  return (
    <div
      className={`relative w-[196px] h-[76px] flex flex-col justify-end px-3 pb-2.5 pt-5 transition-opacity ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 196 76"
        className="absolute inset-0 w-full h-full pointer-events-none drop-shadow"
      >
        <polygon
          points="98,2 194,22 194,74 2,74 2,22"
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth={isSelected ? 3 : 2}
        />
      </svg>

      <Handle
        type="source"
        position={Position.Left}
        id="left-out"
        className="!w-2 !h-2 !bg-violet-400 !border-slate-900 !top-[62%]"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right-in"
        className="!w-2 !h-2 !bg-violet-400 !border-slate-900 !top-[62%]"
      />

      <div className="relative z-10 flex items-center justify-between gap-1 text-[10px] font-mono uppercase tracking-wide">
        <span className={isAi ? "text-emerald-300" : "text-violet-300"}>
          {isAi ? "SoftwareAgent · AI" : "Person"}
        </span>
        {isFocusRoot && (
          <span className="px-1 rounded bg-sky-500/20 text-sky-200">Focus</span>
        )}
      </div>
      <div className="relative z-10 text-xs font-semibold text-slate-100 truncate mt-0.5">
        {prov.label}
      </div>
    </div>
  );
}

export const PROV_NODE_TYPES = {
  provEntity: ProvEntityNode,
  provActivity: ProvActivityNode,
  provAgent: ProvAgentNode,
};
