import type { GovernanceRuleSpec, RuleCheckSpec, RuleFilterSpec } from "./defaultRules";
import type {
  ProvRelationType,
  RuleSeverity,
  SeedActivity,
  SeedAgent,
  SeedEntity,
  SeedRelation,
} from "./provTypes";

export interface ProvGraphInput {
  entities: ReadonlyArray<SeedEntity>;
  activities: ReadonlyArray<SeedActivity>;
  agents: ReadonlyArray<SeedAgent>;
  relations: ReadonlyArray<SeedRelation>;
}

export interface GovernanceFinding {
  ruleCode: string;
  ruleName: string;
  category: string;
  severity: RuleSeverity;
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  release: string | null;
  detail: string;
}

export interface RuleEvaluationSummary {
  code: string;
  name: string;
  category: string;
  severity: RuleSeverity;
  status: GovernanceRuleSpec["status"];
  matchedCount: number;
  passedCount: number;
  findingCount: number;
}

export interface ReleaseGateSummary {
  version: string;
  releaseNodeId: string;
  findingCount: number;
  status: "pass" | "fail";
}

export interface RequirementTraceRow {
  reqNodeId: string;
  code: string;
  label: string;
  specStatus: string;
  issueNodeIds: string[];
  prNodeIds: string[];
  codeCommitIds: string[];
  testCommitIds: string[];
  releaseVersions: string[];
  compliant: boolean;
  findingCodes: string[];
}

export interface GovernanceEvaluationResult {
  findings: GovernanceFinding[];
  ruleSummaries: RuleEvaluationSummary[];
  releaseSummaries: ReleaseGateSummary[];
  requirementTraces: RequirementTraceRow[];
}

interface GraphNode {
  nodeId: string;
  kind: "entity" | "activity" | "agent";
  subType: string;
  label: string;
  startedAt?: string;
  endedAt?: string;
  attributes: Record<string, unknown>;
}

class ProvGraphIndex {
  readonly nodes = new Map<string, GraphNode>();
  readonly outgoing = new Map<string, SeedRelation[]>();
  readonly incoming = new Map<string, SeedRelation[]>();
  readonly relations: ReadonlyArray<SeedRelation>;

  constructor(input: ProvGraphInput) {
    this.relations = input.relations;
    for (const e of input.entities) {
      this.nodes.set(e.nodeId, {
        nodeId: e.nodeId,
        kind: "entity",
        subType: e.entityType,
        label: e.label,
        attributes: e.attributes,
      });
    }
    for (const a of input.activities) {
      this.nodes.set(a.nodeId, {
        nodeId: a.nodeId,
        kind: "activity",
        subType: a.activityType,
        label: a.label,
        startedAt: a.startedAt,
        endedAt: a.endedAt,
        attributes: a.attributes,
      });
    }
    for (const ag of input.agents) {
      this.nodes.set(ag.nodeId, {
        nodeId: ag.nodeId,
        kind: "agent",
        subType: ag.agentType,
        label: ag.label,
        attributes: ag.attributes,
      });
    }

    for (const rel of input.relations) {
      const out = this.outgoing.get(rel.subjectId);
      if (out) out.push(rel);
      else this.outgoing.set(rel.subjectId, [rel]);

      const inc = this.incoming.get(rel.objectId);
      if (inc) inc.push(rel);
      else this.incoming.set(rel.objectId, [rel]);
    }
  }

  getOutgoing(nodeId: string, relationType?: ProvRelationType): SeedRelation[] {
    const list = this.outgoing.get(nodeId) ?? [];
    return relationType ? list.filter((r) => r.relationType === relationType) : list;
  }

  getIncoming(nodeId: string, relationType?: ProvRelationType): SeedRelation[] {
    const list = this.incoming.get(nodeId) ?? [];
    return relationType ? list.filter((r) => r.relationType === relationType) : list;
  }

  /** Expands an agent to include transitive prov:actedOnBehalfOf principals, honoring activityId scopes. */
  resolveDelegationChain(agentId: string, scopedActivityIds: ReadonlySet<string>): Set<string> {
    const visited = new Set<string>([agentId]);
    const queue = [agentId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const rel of this.getOutgoing(current, "actedOnBehalfOf")) {
        const scope = rel.attributes.activityId;
        if (typeof scope === "string" && scope.length > 0 && !scopedActivityIds.has(scope)) {
          continue;
        }
        if (!visited.has(rel.objectId)) {
          visited.add(rel.objectId);
          queue.push(rel.objectId);
        }
      }
    }

    return visited;
  }

  /** Collects downstream CommitActivity nodes reachable from a Requirement via used/wasDerivedFrom. */
  getRequirementCommits(reqNodeId: string): { codeCommits: GraphNode[]; testCommits: GraphNode[] } {
    const reached = this.traverseLineage(reqNodeId, "downstream");
    const commits = reached.filter((n) => n.subType === "CommitActivity");
    const codeCommits = commits.filter((c) => hasCategory(c, "code"));
    const testCommits = commits.filter((c) => hasCategory(c, "tests"));
    return { codeCommits, testCommits };
  }

  /** Traverses W3C PROV lineage upstream (inputs/verifications) or downstream (implementations/deploys). */
  traverseLineage(startNodeId: string, direction: "upstream" | "downstream"): GraphNode[] {
    const visited = new Set<string>([startNodeId]);
    const queue = [startNodeId];
    const results: GraphNode[] = [];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const nextIds = new Set<string>();

      if (direction === "downstream") {
        // Downstream from spec/issue: incoming used, incoming wasDerivedFrom, incoming hadMember
        for (const rel of this.getIncoming(currentId)) {
          if (
            rel.relationType === "used" ||
            rel.relationType === "wasDerivedFrom" ||
            rel.relationType === "hadMember"
          ) {
            nextIds.add(rel.subjectId);
          }
        }
      } else {
        // Upstream from deployment/PR/entity: outgoing used, wasDerivedFrom, wasGeneratedBy, hadMember
        for (const rel of this.getOutgoing(currentId)) {
          if (
            rel.relationType === "used" ||
            rel.relationType === "wasDerivedFrom" ||
            rel.relationType === "wasGeneratedBy" ||
            rel.relationType === "hadMember"
          ) {
            nextIds.add(rel.objectId);
          }
        }
        // On a ReleaseCandidate, verification evidence and formal checks attach via incoming edges
        const currentNode = this.nodes.get(currentId);
        if (currentNode?.subType === "ReleaseCandidate") {
          for (const rel of this.getIncoming(currentId)) {
            if (rel.relationType === "wasDerivedFrom" || rel.relationType === "used") {
              const sourceNode = this.nodes.get(rel.subjectId);
              if (
                sourceNode &&
                (sourceNode.subType === "VerificationEvidence" ||
                  sourceNode.subType === "FormalVerification" ||
                  sourceNode.subType === "ReleaseApproval")
              ) {
                nextIds.add(rel.subjectId);
              }
            }
          }
        }
      }

      for (const nextId of nextIds) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          const node = this.nodes.get(nextId);
          if (node) {
            results.push(node);
            queue.push(nextId);
          }
        }
      }
    }

    return results;
  }

  /** Resolves the ReleaseCandidate version associated with a node, if any. */
  inferReleaseVersion(node: GraphNode): string | null {
    if (typeof node.attributes.release === "string") {
      return node.attributes.release;
    }
    if (node.subType === "ReleaseCandidate" && typeof node.attributes.version === "string") {
      return node.attributes.version;
    }
    // Check direct outgoing used -> ReleaseCandidate
    for (const rel of this.getOutgoing(node.nodeId, "used")) {
      const target = this.nodes.get(rel.objectId);
      if (target?.subType === "ReleaseCandidate" && typeof target.attributes.version === "string") {
        return target.attributes.version;
      }
    }
    // Check incoming hadMember from ReleaseCandidate
    for (const rel of this.getIncoming(node.nodeId, "hadMember")) {
      const parent = this.nodes.get(rel.subjectId);
      if (parent?.subType === "ReleaseCandidate" && typeof parent.attributes.version === "string") {
        return parent.attributes.version;
      }
    }
    // Unimplemented REQ-004 belongs to the latest candidate release if tracked by an open issue
    if (node.subType === "Requirement") {
      const downstream = this.traverseLineage(node.nodeId, "downstream");
      for (const d of downstream) {
        if (d.subType === "ReleaseCandidate" && typeof d.attributes.version === "string") {
          return d.attributes.version;
        }
        if (typeof d.attributes.release === "string") {
          return d.attributes.release;
        }
      }
    }
    return null;
  }
}

function hasCategory(node: GraphNode, category: string): boolean {
  const cats = node.attributes.categories;
  return Array.isArray(cats) && cats.includes(category);
}

function getFieldValue(node: GraphNode, field: string, graph: ProvGraphIndex): unknown {
  if (field === "label") return node.label;
  if (field === "nodeId") return node.nodeId;
  if (field === "hasCodeCommits" && node.subType === "Requirement") {
    return graph.getRequirementCommits(node.nodeId).codeCommits.length > 0;
  }
  if (field === "hasTestCommits" && node.subType === "Requirement") {
    return graph.getRequirementCommits(node.nodeId).testCommits.length > 0;
  }
  return node.attributes[field];
}

function matchesFilter(node: GraphNode, filter: RuleFilterSpec, graph: ProvGraphIndex): boolean {
  const actual = getFieldValue(node, filter.field, graph);
  switch (filter.op) {
    case "eq":
      return actual === filter.value;
    case "neq":
      return actual !== filter.value;
    case "includes":
      return Array.isArray(actual) && actual.includes(filter.value);
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(actual);
    default:
      return false;
  }
}

function matchesAllFilters(
  node: GraphNode,
  filters: ReadonlyArray<RuleFilterSpec> | undefined,
  graph: ProvGraphIndex,
): boolean {
  if (!filters || filters.length === 0) return true;
  return filters.every((f) => matchesFilter(node, f, graph));
}

function evaluateDirectRelation(
  node: GraphNode,
  params: Record<string, unknown>,
  graph: ProvGraphIndex,
): string | null {
  const relation = params.relation as ProvRelationType;
  const direction = (params.direction as "outgoing" | "incoming" | undefined) ?? "outgoing";
  const targetTypes = Array.isArray(params.targetTypes) ? (params.targetTypes as string[]) : null;
  const requiredRole = typeof params.role === "string" ? params.role : null;
  const minCount = typeof params.minCount === "number" ? params.minCount : 1;
  const maxCount = typeof params.maxCount === "number" ? params.maxCount : null;

  const edges =
    direction === "outgoing"
      ? graph.getOutgoing(node.nodeId, relation)
      : graph.getIncoming(node.nodeId, relation);

  const matching = edges.filter((edge) => {
    if (requiredRole !== null && edge.role !== requiredRole) return false;
    const otherId = direction === "outgoing" ? edge.objectId : edge.subjectId;
    const other = graph.nodes.get(otherId);
    if (!other) return false;
    if (targetTypes && !targetTypes.includes(other.subType)) return false;
    return true;
  });

  if (matching.length < minCount) {
    const typeLabel = targetTypes ? targetTypes.join(" | ") : "any node";
    return `Expected at least ${minCount} ${direction} prov:${relation} link(s) to [${typeLabel}], found ${matching.length}.`;
  }
  if (maxCount !== null && matching.length > maxCount) {
    return `Expected at most ${maxCount} ${direction} prov:${relation} link(s), found ${matching.length}.`;
  }
  return null;
}

function evaluateLineageReaches(
  node: GraphNode,
  params: Record<string, unknown>,
  graph: ProvGraphIndex,
): string | null {
  const direction = (params.direction as "upstream" | "downstream" | undefined) ?? "downstream";
  const targetTypes = Array.isArray(params.targetTypes) ? (params.targetTypes as string[]) : [];
  const filters = Array.isArray(params.where) ? (params.where as RuleFilterSpec[]) : [];
  const minCount = typeof params.minCount === "number" ? params.minCount : 1;
  const maxCount = typeof params.maxCount === "number" ? params.maxCount : null;

  const reached = graph
    .traverseLineage(node.nodeId, direction)
    .filter((candidate) => targetTypes.includes(candidate.subType))
    .filter((candidate) => matchesAllFilters(candidate, filters, graph));

  if (reached.length < minCount) {
    return `Expected at least ${minCount} ${direction} ${targetTypes.join(" | ")} node(s) matching criteria, found ${reached.length}.`;
  }
  if (maxCount !== null && reached.length > maxCount) {
    return `Expected at most ${maxCount} ${direction} ${targetTypes.join(" | ")} node(s), found ${reached.length}.`;
  }
  return null;
}

function evaluateSegregationOfDuties(
  node: GraphNode,
  params: Record<string, unknown>,
  graph: ProvGraphIndex,
): string | null {
  const roleA = (params.roleA as string | undefined) ?? "reviewer";
  const excludeRole = (params.excludeRole as string | undefined) ?? "author";
  const followDelegation = params.followDelegation !== false;
  const minDistinct = typeof params.minDistinct === "number" ? params.minDistinct : 1;

  // Gather constituent activity IDs (for PRs: member commits + invalidating review activity)
  const scopedActivities = new Set<string>();
  const rawRoleA = new Set<string>();
  const rawExcluded = new Set<string>();

  if (node.kind === "activity") {
    scopedActivities.add(node.nodeId);
  }

  // Direct attributions on the entity (e.g., PR -> author)
  for (const rel of graph.getOutgoing(node.nodeId, "wasAttributedTo")) {
    if (rel.role === excludeRole) rawExcluded.add(rel.objectId);
    if (rel.role === roleA) rawRoleA.add(rel.objectId);
  }

  // Member activities of a collection (e.g., PR -> CommitActivity)
  for (const rel of graph.getOutgoing(node.nodeId, "hadMember")) {
    const member = graph.nodes.get(rel.objectId);
    if (member?.kind === "activity") {
      scopedActivities.add(member.nodeId);
      for (const assoc of graph.getOutgoing(member.nodeId, "wasAssociatedWith")) {
        if (assoc.role === excludeRole) rawExcluded.add(assoc.objectId);
        if (assoc.role === roleA) rawRoleA.add(assoc.objectId);
      }
    }
  }

  // Review / invalidation activities linked to the PR
  for (const rel of graph.getOutgoing(node.nodeId, "wasInvalidatedBy")) {
    scopedActivities.add(rel.objectId);
    for (const assoc of graph.getOutgoing(rel.objectId, "wasAssociatedWith")) {
      if (assoc.role === roleA) rawRoleA.add(assoc.objectId);
      if (assoc.role === excludeRole) rawExcluded.add(assoc.objectId);
    }
  }

  if (rawRoleA.size === 0) {
    return `No associated agent found in role "${roleA}".`;
  }

  const expandedExcluded = new Set<string>();
  for (const agentId of rawExcluded) {
    if (followDelegation) {
      for (const resolved of graph.resolveDelegationChain(agentId, scopedActivities)) {
        expandedExcluded.add(resolved);
      }
    } else {
      expandedExcluded.add(agentId);
    }
  }

  const independentRoleA: string[] = [];
  for (const agentId of rawRoleA) {
    const chain = followDelegation
      ? graph.resolveDelegationChain(agentId, scopedActivities)
      : new Set([agentId]);
    const overlapsExcluded = [...chain].some((id) => expandedExcluded.has(id));
    if (!overlapsExcluded) {
      independentRoleA.push(agentId);
    }
  }

  if (independentRoleA.length < minDistinct) {
    const reviewerLabels = [...rawRoleA].map((id) => graph.nodes.get(id)?.label ?? id).join(", ");
    const delegationNote = followDelegation ? " (including actedOnBehalfOf delegations)" : "";
    return `Role "${roleA}" (${reviewerLabels}) overlaps with "${excludeRole}"${delegationNote}; requires ${minDistinct} independent actor(s).`;
  }

  return null;
}

function evaluateActorRoleRequired(
  node: GraphNode,
  params: Record<string, unknown>,
  graph: ProvGraphIndex,
): string | null {
  const activityType = (params.activityType as string | undefined) ?? "ReleaseApproval";
  const requiredRole = (params.requiredRole as string | undefined) ?? "QA";
  const mustPrecedeTarget = params.mustPrecedeTarget === true;

  const matchingActivities = graph
    .traverseLineage(node.nodeId, "upstream")
    .filter((candidate) => candidate.subType === activityType);

  const qualifying = matchingActivities.filter((act) => {
    const hasQualifiedAgent = graph.getOutgoing(act.nodeId, "wasAssociatedWith").some((assoc) => {
      if (assoc.role === requiredRole) return true;
      const agent = graph.nodes.get(assoc.objectId);
      return agent?.attributes.role === requiredRole;
    });
    if (!hasQualifiedAgent) return false;
    if (mustPrecedeTarget && act.endedAt && node.startedAt) {
      return act.endedAt <= node.startedAt;
    }
    return true;
  });

  if (qualifying.length === 0) {
    return `Missing upstream ${activityType} performed by role "${requiredRole}"${mustPrecedeTarget ? " before start" : ""}.`;
  }
  return null;
}

function evaluateTemporalOrder(
  node: GraphNode,
  params: Record<string, unknown>,
  graph: ProvGraphIndex,
): string | null {
  const upstreamType = (params.upstreamType as string | undefined) ?? "FormalVerification";
  const filters = Array.isArray(params.where) ? (params.where as RuleFilterSpec[]) : [];

  const upstreamActivities = graph
    .traverseLineage(node.nodeId, "upstream")
    .filter((candidate) => candidate.subType === upstreamType)
    .filter((candidate) => matchesAllFilters(candidate, filters, graph));

  if (upstreamActivities.length === 0) {
    return `No upstream ${upstreamType} activity found to verify temporal ordering.`;
  }

  if (!node.startedAt) {
    return `Target ${node.subType} is missing startedAt timestamp.`;
  }

  const validPreceding = upstreamActivities.filter(
    (act) => act.endedAt !== undefined && act.endedAt <= node.startedAt!,
  );

  if (validPreceding.length === 0) {
    const latest = upstreamActivities[0];
    return `Upstream ${upstreamType} (${latest.label}) ended at ${latest.endedAt ?? "unknown"}, after ${node.label} started at ${node.startedAt}.`;
  }

  return null;
}

function evaluateCheck(
  node: GraphNode,
  check: RuleCheckSpec,
  graph: ProvGraphIndex,
): string | null {
  switch (check.kind) {
    case "direct_relation":
      return evaluateDirectRelation(node, check.params, graph);
    case "lineage_reaches":
      return evaluateLineageReaches(node, check.params, graph);
    case "segregation_of_duties":
      return evaluateSegregationOfDuties(node, check.params, graph);
    case "actor_role_required":
      return evaluateActorRoleRequired(node, check.params, graph);
    case "temporal_order":
      return evaluateTemporalOrder(node, check.params, graph);
    default:
      return `Unsupported check kind: ${String(check.kind)}`;
  }
}

/** Evaluates active declarative governance rules against a W3C PROV graph (REQ-003). */
export function evaluateGovernanceRules(
  input: ProvGraphInput,
  rules: ReadonlyArray<GovernanceRuleSpec>,
  options?: { includeDraft?: boolean },
): GovernanceEvaluationResult {
  const graph = new ProvGraphIndex(input);
  const findings: GovernanceFinding[] = [];
  const ruleSummaries: RuleEvaluationSummary[] = [];

  for (const rule of rules) {
    const isRunnable =
      rule.status === "active" || (options?.includeDraft === true && rule.status === "draft");

    if (!isRunnable) {
      ruleSummaries.push({
        code: rule.code,
        name: rule.name,
        category: rule.category,
        severity: rule.severity,
        status: rule.status,
        matchedCount: 0,
        passedCount: 0,
        findingCount: 0,
      });
      continue;
    }

    const targets = [...graph.nodes.values()]
      .filter((n) => n.subType === rule.target)
      .filter((n) => matchesAllFilters(n, rule.where, graph));

    let findingCount = 0;
    for (const target of targets) {
      const checkErrors = rule.must
        .map((check) => evaluateCheck(target, check, graph))
        .filter((msg): msg is string => msg !== null);

      const failed =
        rule.matchMode === "all"
          ? checkErrors.length > 0
          : rule.must.length > 0 && checkErrors.length === rule.must.length;

      if (failed) {
        findingCount++;
        findings.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          category: rule.category,
          severity: rule.severity,
          nodeId: target.nodeId,
          nodeLabel: target.label,
          nodeType: target.subType,
          release: graph.inferReleaseVersion(target),
          detail: checkErrors.join(" "),
        });
      }
    }

    ruleSummaries.push({
      code: rule.code,
      name: rule.name,
      category: rule.category,
      severity: rule.severity,
      status: rule.status,
      matchedCount: targets.length,
      passedCount: targets.length - findingCount,
      findingCount,
    });
  }

  // Assign unattached requirement findings (e.g. REQ-004 backlog) to latest release candidate
  const releaseEntities = input.entities
    .filter((e) => e.entityType === "ReleaseCandidate")
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  const latestVersion =
    releaseEntities.length > 0
      ? String(releaseEntities[releaseEntities.length - 1].attributes.version ?? "")
      : null;

  for (const f of findings) {
    if (f.release === null && latestVersion) {
      f.release = latestVersion;
    }
  }

  const releaseSummaries: ReleaseGateSummary[] = releaseEntities.map((rel) => {
    const version = String(rel.attributes.version ?? rel.label);
    const count = findings.filter((f) => f.release === version).length;
    return {
      version,
      releaseNodeId: rel.nodeId,
      findingCount: count,
      status: count === 0 ? "pass" : "fail",
    };
  });

  const requirementTraces: RequirementTraceRow[] = input.entities
    .filter((e) => e.entityType === "Requirement")
    .map((req) => {
      const downstream = graph.traverseLineage(req.nodeId, "downstream");
      const { codeCommits, testCommits } = graph.getRequirementCommits(req.nodeId);
      const issues = downstream.filter((n) => n.subType === "Issue" || n.subType === "Bug");
      const prs = downstream.filter((n) => n.subType === "PullRequest");
      const releases = new Set<string>();
      for (const n of downstream) {
        if (n.subType === "ReleaseCandidate" && typeof n.attributes.version === "string") {
          releases.add(n.attributes.version);
        }
      }

      const relatedIds = new Set<string>([
        req.nodeId,
        ...prs.map((p) => p.nodeId),
        ...codeCommits.map((c) => c.nodeId),
        ...testCommits.map((c) => c.nodeId),
      ]);
      const reqFindings = findings.filter((f) => relatedIds.has(f.nodeId));
      const findingCodes = [...new Set(reqFindings.map((f) => f.ruleCode))];

      return {
        reqNodeId: req.nodeId,
        code: String(req.attributes.code ?? req.nodeId),
        label: req.label,
        specStatus: String(req.attributes.status ?? "Unknown"),
        issueNodeIds: issues.map((i) => i.nodeId),
        prNodeIds: prs.map((p) => p.nodeId),
        codeCommitIds: codeCommits.map((c) => c.nodeId),
        testCommitIds: testCommits.map((c) => c.nodeId),
        releaseVersions: [...releases],
        compliant: findingCodes.length === 0,
        findingCodes,
      };
    });

  return {
    findings,
    ruleSummaries,
    releaseSummaries,
    requirementTraces,
  };
}
