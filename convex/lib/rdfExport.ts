import {
  getDerivedDomainRelations,
  getNodeOntologyTypes,
  getRoleCompactUri,
  ONTOLOGY_PREFIXES,
  type OntologyNodeRef,
} from "./ontologyMapping";
import type { ProvGraphInput } from "./ruleEngine";

export interface RdfExportInput {
  workspaceSlug: string;
  scopeLabel?: string;
  graph: ProvGraphInput;
  includeEmails?: boolean;
}

interface RdfTermValue {
  kind: "iri" | "compact" | "literal" | "typed";
  value: string;
  datatype?: "xsd:dateTime" | "xsd:string";
}

interface RdfSubjectRecord {
  id: string;
  types: string[];
  triples: Map<string, RdfTermValue[]>;
}

const EMAIL_SEGMENT_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Deterministic 32-bit FNV-1a hex digest used for non-PII redaction and stable IDs. */
function shortHashHex(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sanitizeNodeId(nodeId: string, includeEmails: boolean): string {
  if (includeEmails) return nodeId;
  return nodeId
    .split(":")
    .map((segment) =>
      EMAIL_SEGMENT_RE.test(segment) ? `redacted-${shortHashHex(segment.toLowerCase())}` : segment,
    )
    .join(":");
}

function encodePathSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function nodeIdToRelativeIri(sanitizedNodeId: string): string {
  return sanitizedNodeId.split(":").map(encodePathSegment).join("/");
}

function documentPathToRelativeIri(docPath: string): string {
  const cleaned = docPath.replace(/^\/+/, "");
  return `file/${cleaned.split("/").map(encodePathSegment).join("/")}`;
}

function buildBaseIri(workspaceSlug: string): string {
  return `https://stevebutler.github.io/provtrace/data/${encodePathSegment(workspaceSlug)}/`;
}

function escapeTurtleString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
}

function formatTurtleTerm(term: RdfTermValue): string {
  if (term.kind === "compact") return term.value;
  if (term.kind === "iri") return `<${term.value}>`;
  const escaped = escapeTurtleString(term.value);
  if (term.kind === "typed" && term.datatype) {
    return `"${escaped}"^^${term.datatype}`;
  }
  return `"${escaped}"`;
}

function termSortKey(term: RdfTermValue): string {
  return `${term.kind}:${term.datatype ?? ""}:${term.value}`;
}

function addTriple(record: RdfSubjectRecord, predicate: string, value: RdfTermValue): void {
  const list = record.triples.get(predicate);
  const key = termSortKey(value);
  if (!list) {
    record.triples.set(predicate, [value]);
    return;
  }
  if (!list.some((existing) => termSortKey(existing) === key)) {
    list.push(value);
  }
}

function addStringLiteral(record: RdfSubjectRecord, predicate: string, value: unknown): void {
  if (typeof value === "string" && value.trim() !== "") {
    addTriple(record, predicate, { kind: "literal", value });
  }
}

function addDateTimeLiteral(record: RdfSubjectRecord, predicate: string, value: unknown): void {
  if (typeof value === "string" && value.trim() !== "") {
    addTriple(record, predicate, { kind: "typed", value, datatype: "xsd:dateTime" });
  }
}

function isEmailKey(key: string): boolean {
  return /email/i.test(key);
}

function buildExportModel(input: RdfExportInput): {
  baseIri: string;
  records: RdfSubjectRecord[];
} {
  const includeEmails = input.includeEmails === true;
  const baseIri = buildBaseIri(input.workspaceSlug);

  // Build deterministic nodeId -> sanitized nodeId & relative IRI map
  const nodeRefMap = new Map<string, OntologyNodeRef>();
  const sanitizedIdMap = new Map<string, string>();
  const relativeIriMap = new Map<string, string>();

  const registerNode = (
    rawNodeId: string,
    kind: "entity" | "activity" | "agent",
    subType: string,
    attributes: Record<string, unknown>,
  ) => {
    const sanitized = kind === "agent" ? sanitizeNodeId(rawNodeId, includeEmails) : rawNodeId;
    nodeRefMap.set(rawNodeId, { kind, subType, attributes });
    sanitizedIdMap.set(rawNodeId, sanitized);
    relativeIriMap.set(rawNodeId, nodeIdToRelativeIri(sanitized));
  };

  for (const e of input.graph.entities) registerNode(e.nodeId, "entity", e.entityType, e.attributes);
  for (const a of input.graph.activities) {
    registerNode(a.nodeId, "activity", a.activityType, a.attributes);
  }
  for (const ag of input.graph.agents) registerNode(ag.nodeId, "agent", ag.agentType, ag.attributes);

  const recordsByIri = new Map<string, RdfSubjectRecord>();
  const ensureRecord = (iri: string, types: string[]): RdfSubjectRecord => {
    const existing = recordsByIri.get(iri);
    if (existing) {
      for (const t of types) {
        if (!existing.types.includes(t)) existing.types.push(t);
      }
      return existing;
    }
    const created: RdfSubjectRecord = {
      id: iri,
      types: [...types],
      triples: new Map(),
    };
    recordsByIri.set(iri, created);
    return created;
  };

  // Entities
  const sortedEntities = [...input.graph.entities].sort((a, b) =>
    compareCodeUnits(a.nodeId, b.nodeId),
  );
  for (const e of sortedEntities) {
    const iri = relativeIriMap.get(e.nodeId)!;
    const sanitizedId = sanitizedIdMap.get(e.nodeId)!;
    const rec = ensureRecord(iri, getNodeOntologyTypes("entity", e.entityType));

    addStringLiteral(rec, "pt:nodeId", sanitizedId);
    addStringLiteral(rec, "dcterms:identifier", e.attributes.code ?? sanitizedId);
    addStringLiteral(rec, "rdfs:label", e.label);
    addStringLiteral(rec, "dcterms:title", e.label);
    addStringLiteral(rec, "dcterms:source", e.source);
    addStringLiteral(rec, "pt:sourceTool", e.source);
    addDateTimeLiteral(rec, "dcterms:created", e.createdAt);
    addDateTimeLiteral(rec, "prov:generatedAtTime", e.createdAt);

    if (
      e.entityType === "Requirement" &&
      typeof e.attributes.documentPath === "string" &&
      e.attributes.documentPath.trim() !== ""
    ) {
      const docPath = e.attributes.documentPath.trim();
      const fileIri = documentPathToRelativeIri(docPath);
      const fileRec = ensureRecord(fileIri, ["prov:Entity", "sdio:VersionedFile"]);
      addStringLiteral(fileRec, "rdfs:label", docPath);
      addStringLiteral(fileRec, "dcterms:title", docPath);
      addStringLiteral(fileRec, "dcterms:identifier", docPath);
      addTriple(rec, "dcterms:isPartOf", { kind: "iri", value: fileIri });
    }

    if (e.entityType === "VerificationEvidence") {
      addStringLiteral(rec, "pt:verificationResult", e.attributes.result);
    }

    if (e.entityType === "Environment") {
      addStringLiteral(rec, "pt:environmentTier", e.attributes.tier);
    }
  }

  // Activities
  const sortedActivities = [...input.graph.activities].sort((a, b) =>
    compareCodeUnits(a.nodeId, b.nodeId),
  );
  for (const a of sortedActivities) {
    const iri = relativeIriMap.get(a.nodeId)!;
    const sanitizedId = sanitizedIdMap.get(a.nodeId)!;
    const rec = ensureRecord(iri, getNodeOntologyTypes("activity", a.activityType));

    addStringLiteral(rec, "pt:nodeId", sanitizedId);
    addStringLiteral(rec, "dcterms:identifier", a.attributes.code ?? a.attributes.shortSha ?? sanitizedId);
    addStringLiteral(rec, "rdfs:label", a.label);
    addStringLiteral(rec, "dcterms:title", a.label);
    addStringLiteral(rec, "dcterms:source", a.source);
    addStringLiteral(rec, "pt:sourceTool", a.source);
    addDateTimeLiteral(rec, "prov:startedAtTime", a.startedAt);
    addDateTimeLiteral(rec, "prov:endedAtTime", a.endedAt);

    if (a.activityType === "PullRequestReview") {
      addStringLiteral(rec, "pt:verdict", a.attributes.verdict);
    }
  }

  // Agents (omitting raw email attributes by default per REQ-017)
  const sortedAgents = [...input.graph.agents].sort((a, b) =>
    compareCodeUnits(a.nodeId, b.nodeId),
  );
  for (const ag of sortedAgents) {
    const iri = relativeIriMap.get(ag.nodeId)!;
    const sanitizedId = sanitizedIdMap.get(ag.nodeId)!;
    const rec = ensureRecord(iri, getNodeOntologyTypes("agent", ag.agentType));

    addStringLiteral(rec, "pt:nodeId", sanitizedId);
    addStringLiteral(rec, "dcterms:identifier", sanitizedId);
    addStringLiteral(rec, "rdfs:label", ag.label);
    addStringLiteral(rec, "pt:agentLogin", ag.attributes.login);
    addStringLiteral(rec, "pt:agentRole", ag.attributes.role);
    if (typeof ag.attributes.source === "string") {
      addStringLiteral(rec, "pt:sourceTool", ag.attributes.source);
    }

    if (includeEmails) {
      for (const [k, v] of Object.entries(ag.attributes)) {
        if (isEmailKey(k) && typeof v === "string" && v.trim() !== "") {
          addStringLiteral(rec, `pt:${k}`, v);
        }
      }
    }
  }

  // Sort relations deterministically (including activityId) before emitting triples
  const sortedRelations = [...input.graph.relations]
    .filter((r) => relativeIriMap.has(r.subjectId) && relativeIriMap.has(r.objectId))
    .sort((a, b) => {
      const actA = typeof a.attributes.activityId === "string" ? a.attributes.activityId : "";
      const actB = typeof b.attributes.activityId === "string" ? b.attributes.activityId : "";
      const ka = `${a.subjectId}|${a.relationType}|${a.objectId}|${a.role ?? ""}|${actA}`;
      const kb = `${b.subjectId}|${b.relationType}|${b.objectId}|${b.role ?? ""}|${actB}`;
      return compareCodeUnits(ka, kb);
    });

  for (const rel of sortedRelations) {
    const subjectIri = relativeIriMap.get(rel.subjectId)!;
    const objectIri = relativeIriMap.get(rel.objectId)!;
    const subjectRec = recordsByIri.get(subjectIri);
    if (!subjectRec) continue;

    // Direct W3C PROV relation
    addTriple(subjectRec, `prov:${rel.relationType}`, { kind: "iri", value: objectIri });

    // Derived SDIO / pt domain relations
    const derived = getDerivedDomainRelations(
      rel,
      nodeRefMap.get(rel.subjectId),
      nodeRefMap.get(rel.objectId),
    );
    for (const d of derived) {
      const dSubIri = relativeIriMap.get(d.subjectId);
      const dObjIri = relativeIriMap.get(d.objectId);
      if (!dSubIri || !dObjIri) continue;
      const dSubRec = recordsByIri.get(dSubIri);
      if (dSubRec) {
        addTriple(dSubRec, d.predicate, { kind: "iri", value: dObjIri });
      }
    }

    // Qualified delegation for actedOnBehalfOf relations with activity scope or role
    const activityId =
      typeof rel.attributes.activityId === "string" ? rel.attributes.activityId : undefined;
    const hasActivityInScope = activityId ? relativeIriMap.has(activityId) : false;
    if (rel.relationType === "actedOnBehalfOf" && (hasActivityInScope || rel.role)) {
      const delegationKey = `${sanitizedIdMap.get(rel.subjectId)}|${sanitizedIdMap.get(rel.objectId)}|${hasActivityInScope && activityId ? activityId : ""}|${rel.role ?? ""}`;
      const delegationIri = `delegation/${shortHashHex(delegationKey)}`;
      const delRec = ensureRecord(delegationIri, ["prov:Delegation"]);
      addTriple(delRec, "prov:agent", { kind: "iri", value: objectIri });
      if (hasActivityInScope && activityId) {
        addTriple(delRec, "prov:hadActivity", {
          kind: "iri",
          value: relativeIriMap.get(activityId)!,
        });
      }
      if (rel.role) {
        const mappedRole = getRoleCompactUri(rel.role);
        if (mappedRole) {
          addTriple(delRec, "prov:hadRole", { kind: "compact", value: mappedRole });
        } else {
          // Keep prov:hadRole strictly typed as @id; record unmapped role labels via rdfs:label
          addTriple(delRec, "rdfs:label", { kind: "literal", value: rel.role });
        }
      }
      addTriple(subjectRec, "prov:qualifiedDelegation", { kind: "iri", value: delegationIri });
    }
  }

  const records = [...recordsByIri.values()].sort((a, b) => compareCodeUnits(a.id, b.id));
  for (const rec of records) {
    for (const list of rec.triples.values()) {
      list.sort((a, b) => compareCodeUnits(termSortKey(a), termSortKey(b)));
    }
  }

  return { baseIri, records };
}

const OBJECT_PROPERTY_TERMS = [
  "dcterms:isPartOf",
  "prov:wasDerivedFrom",
  "prov:wasRevisionOf",
  "prov:hadMember",
  "prov:wasGeneratedBy",
  "prov:wasInvalidatedBy",
  "prov:used",
  "prov:wasAttributedTo",
  "prov:wasAssociatedWith",
  "prov:wasInformedBy",
  "prov:actedOnBehalfOf",
  "prov:qualifiedDelegation",
  "prov:agent",
  "prov:hadActivity",
  "prov:hadRole",
  "sdio:referencesIssue",
  "sdio:linkedIssue",
  "sdio:involvesCommit",
  "sdio:hasReview",
  "sdio:reviewOf",
  "sdio:authoredBy",
  "sdio:approvedBy",
  "sdio:deployedBy",
  "sdio:deploysToEnvironment",
  "sdio:releasedCommit",
  "pt:verifiesRelease",
  "pt:approvesRelease",
  "pt:revisesRule",
] as const;

const DATETIME_PROPERTY_TERMS = [
  "dcterms:created",
  "prov:generatedAtTime",
  "prov:startedAtTime",
  "prov:endedAtTime",
] as const;

/** Exports a ProvTrace graph as deterministic JSON-LD 1.1 with explicit @context (REQ-017). */
export function exportProvGraphAsJsonLd(input: RdfExportInput): string {
  const { baseIri, records } = buildExportModel(input);

  const context: Record<string, unknown> = {
    "@base": baseIri,
    ...ONTOLOGY_PREFIXES,
  };
  for (const term of OBJECT_PROPERTY_TERMS) {
    context[term] = { "@type": "@id" };
  }
  for (const term of DATETIME_PROPERTY_TERMS) {
    context[term] = { "@type": "xsd:dateTime" };
  }

  const graphNodes = records.map((rec) => {
    const obj: Record<string, unknown> = {
      "@id": rec.id,
      "@type": rec.types,
    };
    const predicates = [...rec.triples.keys()].sort(compareCodeUnits);
    for (const pred of predicates) {
      const vals = rec.triples.get(pred)!.map((t) => t.value);
      obj[pred] = vals.length === 1 ? vals[0] : vals;
    }
    return obj;
  });

  return `${JSON.stringify({ "@context": context, "@graph": graphNodes }, null, 2)}\n`;
}

/** Exports a ProvTrace graph as deterministic W3C RDF Turtle 1.1 (REQ-017). */
export function exportProvGraphAsTurtle(input: RdfExportInput): string {
  const { baseIri, records } = buildExportModel(input);

  const cleanComment = (s: string) => s.replace(/[\r\n]+/g, " ");
  const lines: string[] = [
    `# ProvTrace RDF Turtle export (${cleanComment(input.workspaceSlug)}${input.scopeLabel ? ` · ${cleanComment(input.scopeLabel)}` : ""})`,
    `@base <${baseIri}> .`,
    `@prefix pt: <${ONTOLOGY_PREFIXES.pt}> .`,
    `@prefix prov: <${ONTOLOGY_PREFIXES.prov}> .`,
    `@prefix sdio: <${ONTOLOGY_PREFIXES.sdio}> .`,
    `@prefix dcterms: <${ONTOLOGY_PREFIXES.dcterms}> .`,
    `@prefix rdfs: <${ONTOLOGY_PREFIXES.rdfs}> .`,
    `@prefix xsd: <${ONTOLOGY_PREFIXES.xsd}> .`,
    "",
  ];

  for (const rec of records) {
    const predicates = [...rec.triples.keys()].sort(compareCodeUnits);
    const typeLine = `  a ${rec.types.join(" , ")}`;
    if (predicates.length === 0) {
      lines.push(`<${rec.id}>`);
      lines.push(`${typeLine} .`);
      lines.push("");
      continue;
    }

    lines.push(`<${rec.id}>`);
    lines.push(`${typeLine} ;`);
    predicates.forEach((pred, idx) => {
      const formatted = rec.triples.get(pred)!.map(formatTurtleTerm).join(" , ");
      const ending = idx === predicates.length - 1 ? " ." : " ;";
      lines.push(`  ${pred} ${formatted}${ending}`);
    });
    lines.push("");
  }

  return lines.join("\n");
}

/** Builds a safe lowercase export filename for JSON-LD or Turtle downloads. */
export function buildExportFilename(
  workspaceSlug: string,
  scopeLabel: string,
  format: "jsonld" | "ttl",
): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "graph";
  return `${clean(workspaceSlug)}-${clean(scopeLabel)}.${format}`;
}
