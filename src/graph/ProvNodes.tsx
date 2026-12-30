import { Handle, type NodeProps, Position } from "@xyflow/react";
import type { ProvFlowNode } from "./elkLayout";
import { PROV_NODE_COLORS } from "./provColors";

export function PinIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M5.5 2.5h5l-.75 4 2.25 2.25V10h-8V8.75L6.25 6.5z" />
      <path d="M8 10v4" />
    </svg>
  );
}

function FocusPinBadge({
  mode,
  positionClass,
}: {
  mode: "1hop" | "lineage";
  positionClass: string;
}) {
  return (
    <span
      data-focus-root="true"
      className={`absolute z-20 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-surface-card bg-secondary px-2 py-0.5 text-label font-medium text-on-secondary shadow-xs ${positionClass}`}
    >
      <PinIcon size={12} />
      <span>{mode === "lineage" ? "Lineage Focus" : "1-Hop Focus"}</span>
    </span>
  );
}

function FindingBadges({ codes }: { codes: string[] }) {
  if (codes.length === 0) return null;
  return (
    <div className="flex flex-wrap justify-center gap-1 mt-1">
      {codes.map((code) => (
        <span
          key={code}
          className="px-2 py-0.5 rounded-full font-mono text-label font-medium bg-finding-high-surface text-finding-high border border-finding-high"
        >
          {code}
        </span>
      ))}
    </div>
  );
}

function DualSideHandles({ dotClass }: { dotClass: string }) {
  return (
    <>
      <Handle
        type="source"
        position={Position.Left}
        id="left-out"
        className={`!w-2 !h-2 !border-surface-card ${dotClass}`}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left-in"
        className={`!w-2 !h-2 !border-surface-card ${dotClass}`}
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right-in"
        className={`!w-2 !h-2 !border-surface-card ${dotClass}`}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-out"
        className={`!w-2 !h-2 !border-surface-card ${dotClass}`}
      />
    </>
  );
}

/** W3C PROV Entity rendered as a calm pastel oval/capsule (REQ-006, REQ-014). */
export function ProvEntityNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot, focusRootMode } = data;
  const hasFindings = prov.findings.length > 0;
  const ringClass = isSelected
    ? "border-primary ring-2 ring-primary/25"
    : hasFindings
      ? "border-finding-high"
      : "border-prov-entity-border";
  const focusOutlineClass = isFocusRoot
    ? "outline-2 outline-dashed outline-offset-3 outline-secondary"
    : "";

  return (
    <div
      className={`relative w-[236px] min-h-[84px] rounded-full border-2 bg-prov-entity-surface px-5 py-2.5 flex flex-col justify-center text-center transition-opacity ${ringClass} ${focusOutlineClass} ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      {isFocusRoot && focusRootMode && (
        <FocusPinBadge mode={focusRootMode} positionClass="-top-3.5 right-3" />
      )}
      <DualSideHandles dotClass="!bg-prov-entity" />
      <div className="flex items-center justify-center gap-1.5 text-label font-medium text-prov-entity">
        <span className="truncate">{prov.subType}</span>
      </div>
      <div className="font-headline text-body font-semibold text-ink leading-snug line-clamp-2 mt-0.5">
        {prov.label}
      </div>
      <FindingBadges codes={[...new Set(prov.findings.map((f) => f.ruleCode))]} />
    </div>
  );
}

/** W3C PROV Activity rendered as a crisp teal rectangle (REQ-006, REQ-014). */
export function ProvActivityNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot, focusRootMode } = data;
  const hasFindings = prov.findings.length > 0;
  const ringClass = isSelected
    ? "border-primary ring-2 ring-primary/25"
    : hasFindings
      ? "border-finding-high"
      : "border-prov-activity-border";
  const focusOutlineClass = isFocusRoot
    ? "outline-2 outline-dashed outline-offset-3 outline-secondary"
    : "";

  return (
    <div
      className={`relative w-[244px] min-h-[84px] rounded-[6px] border-2 bg-prov-activity-surface px-4 py-2.5 flex flex-col justify-center text-center transition-opacity ${ringClass} ${focusOutlineClass} ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      {isFocusRoot && focusRootMode && (
        <FocusPinBadge mode={focusRootMode} positionClass="-top-3.5 right-3" />
      )}
      <DualSideHandles dotClass="!bg-prov-activity" />
      <div className="flex items-center justify-center gap-1.5 text-label font-medium text-prov-activity">
        <span className="truncate">{prov.subType}</span>
      </div>
      <div className="font-headline text-body font-semibold text-ink leading-snug line-clamp-2 mt-0.5">
        {prov.label}
      </div>
      <FindingBadges codes={[...new Set(prov.findings.map((f) => f.ruleCode))]} />
    </div>
  );
}

/** W3C PROV Agent rendered as a soft violet house/pentagon silhouette (REQ-006, REQ-014). */
export function ProvAgentNode({ data }: NodeProps<ProvFlowNode>) {
  const { prov, isSelected, isDimmed, isFocusRoot, focusRootMode } = data;
  const isAi = prov.subType === "SoftwareAgent";
  const agentColors = PROV_NODE_COLORS.agent;
  const strokeColor = isSelected ? "#2F6A4F" : agentColors.stroke;

  return (
    <div
      className={`relative w-[208px] h-[84px] flex flex-col justify-end text-center px-3 pb-2.5 pt-5 transition-opacity ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      {isFocusRoot && focusRootMode && (
        <FocusPinBadge mode={focusRootMode} positionClass="-top-3.5 left-1/2 -translate-x-1/2" />
      )}
      <svg
        aria-hidden="true"
        viewBox="0 0 208 84"
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
      >
        {isFocusRoot && (
          <polygon
            points="104,-3 211,18 211,87 -3,87 -3,18"
            fill="none"
            stroke="var(--pt-secondary)"
            strokeWidth={2}
            strokeDasharray="5 3"
          />
        )}
        <polygon
          points="104,2 206,22 206,82 2,82 2,22"
          fill={agentColors.surface}
          stroke={strokeColor}
          strokeWidth={isSelected ? 2.5 : 1.75}
        />
      </svg>

      <Handle
        type="source"
        position={Position.Left}
        id="left-out"
        className="!w-2 !h-2 !bg-prov-agent !border-surface-card !top-[62%]"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left-in"
        className="!w-2 !h-2 !bg-prov-agent !border-surface-card !top-[62%]"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right-in"
        className="!w-2 !h-2 !bg-prov-agent !border-surface-card !top-[62%]"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-out"
        className="!w-2 !h-2 !bg-prov-agent !border-surface-card !top-[62%]"
      />

      <div className="relative z-10 flex items-center justify-center gap-1 text-label font-medium text-prov-agent">
        <span>{isAi ? "AI Assistant" : "Person"}</span>
      </div>
      <div className="relative z-10 font-headline text-body font-semibold text-ink truncate mt-0.5">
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
