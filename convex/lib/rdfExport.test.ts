import { describe, expect, it } from "vitest";
import {
  expandCompactUri,
  getDerivedDomainRelations,
  getEdgeOntologyCompactUris,
  getNodeOntologyTypes,
} from "./ontologyMapping";
import { ACTIVITY_TYPES, AGENT_TYPES, ENTITY_TYPES } from "./provTypes";
import { buildPyLedgerShowcaseSeed, PYLEDGER_SHOWCASE_SLUG } from "./pyledgerSeed";
import {
  buildExportFilename,
  exportProvGraphAsJsonLd,
  exportProvGraphAsTurtle,
} from "./rdfExport";

describe("Ontology Mapping Registry (REQ-016)", () => {
  it("maps every REQ-001 EntityType, ActivityType, and AgentType cleanly", () => {
    for (const et of ENTITY_TYPES) {
      const types = getNodeOntologyTypes("entity", et);
      expect(types).toContain(`pt:${et}`);
      expect(types).toContain("prov:Entity");
    }
    expect(getNodeOntologyTypes("entity", "Requirement")).toEqual([
      "pt:Requirement",
      "prov:Entity",
    ]);
    expect(getNodeOntologyTypes("entity", "Issue")).toContain("sdio:Issue");
    expect(getNodeOntologyTypes("entity", "PullRequest")).toContain("sdio:ChangeRequest");
    expect(getNodeOntologyTypes("entity", "ReleaseCandidate")).toContain("sdio:Release");

    for (const at of ACTIVITY_TYPES) {
      const types = getNodeOntologyTypes("activity", at);
      expect(types).toContain(`pt:${at}`);
      expect(types).toContain("prov:Activity");
    }
    // CommitActivity is explicitly modeled as prov:Activity + sdio:Commit
    expect(getNodeOntologyTypes("activity", "CommitActivity")).toEqual([
      "pt:CommitActivity",
      "prov:Activity",
      "sdio:Commit",
    ]);

    for (const agt of AGENT_TYPES) {
      const types = getNodeOntologyTypes("agent", agt);
      expect(types).toContain(`pt:${agt}`);
      expect(types).toContain("sdio:Agent");
    }
  });

  it("enforces SDIO domain guardrails for approvedBy and authoredBy", () => {
    // sdio:approvedBy allowed only on PullRequestReview (sdio:Review), never ReleaseApproval
    const reviewApproved = getDerivedDomainRelations(
      {
        relationType: "wasAssociatedWith",
        subjectId: "activity:pr-review:10",
        objectId: "agent:github:carol-qa",
        role: "reviewer",
      },
      { kind: "activity", subType: "PullRequestReview", attributes: { verdict: "approved" } },
      { kind: "agent", subType: "Person" },
    );
    expect(reviewApproved).toEqual([
      {
        predicate: "sdio:approvedBy",
        subjectId: "activity:pr-review:10",
        objectId: "agent:github:carol-qa",
      },
    ]);

    const releaseApproval = getDerivedDomainRelations(
      {
        relationType: "wasAssociatedWith",
        subjectId: "activity:approval:APP-100",
        objectId: "agent:github:carol-qa",
        role: "QA",
      },
      { kind: "activity", subType: "ReleaseApproval", attributes: { decision: "approved" } },
      { kind: "agent", subType: "Person" },
    );
    expect(releaseApproval.some((d) => d.predicate === "sdio:approvedBy")).toBe(false);

    // sdio:authoredBy never emitted on Requirement or SpecAuthoring
    const reqAttr = getDerivedDomainRelations(
      {
        relationType: "wasAttributedTo",
        subjectId: "entity:req:REQ-001",
        objectId: "agent:github:alice-pm",
        role: "author",
      },
      { kind: "entity", subType: "Requirement" },
      { kind: "agent", subType: "Person" },
    );
    expect(reqAttr).toEqual([]);

    const specAuth = getDerivedDomainRelations(
      {
        relationType: "wasAssociatedWith",
        subjectId: "activity:spec:1",
        objectId: "agent:github:alice-pm",
        role: "author",
      },
      { kind: "activity", subType: "SpecAuthoring" },
      { kind: "agent", subType: "Person" },
    );
    expect(specAuth).toEqual([]);

    // PullRequestReview rejected or commented verdicts must not emit sdio:approvedBy
    for (const verdict of ["rejected", "changes_requested", "commented", "pending"]) {
      const nonApproved = getDerivedDomainRelations(
        {
          relationType: "wasAssociatedWith",
          subjectId: "activity:pr-review:99",
          objectId: "agent:github:carol-qa",
          role: "reviewer",
        },
        { kind: "activity", subType: "PullRequestReview", attributes: { verdict } },
        { kind: "agent", subType: "Person" },
      );
      expect(nonApproved).toEqual([]);
    }
  });

  it("expands compact URIs and collects edge ontology compact URIs", () => {
    expect(expandCompactUri("sdio:Commit")).toBe(
      "https://doi.org/10.5281/zenodo.21776319#Commit",
    );
    expect(expandCompactUri("prov:Activity")).toBe("http://www.w3.org/ns/prov#Activity");
    expect(expandCompactUri("pt:Requirement")).toBe(
      "https://stevebutler.github.io/provtrace/ns#Requirement",
    );
    const edgeUris = getEdgeOntologyCompactUris(
      {
        relationType: "wasInvalidatedBy",
        subjectId: "entity:pr:10",
        objectId: "activity:pr-review:10",
        role: "pr:merged",
      },
      { kind: "entity", subType: "PullRequest" },
      { kind: "activity", subType: "PullRequestReview" },
    );
    expect(edgeUris).toContain("prov:wasInvalidatedBy");
    expect(edgeUris).toContain("sdio:hasReview");
    expect(edgeUris).toContain("sdio:reviewOf");
  });
});

describe("Deterministic JSON-LD & RDF Turtle Export (REQ-017)", () => {
  const seed = buildPyLedgerShowcaseSeed();

  it("produces deterministic JSON-LD 1.1 with @context, VersionedFile, qualifiedDelegation, and derived SDIO edges", () => {
    const first = exportProvGraphAsJsonLd({
      workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
      scopeLabel: "all",
      graph: seed,
    });
    const reversed = exportProvGraphAsJsonLd({
      workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
      scopeLabel: "all",
      graph: {
        entities: [...seed.entities].reverse(),
        activities: [...seed.activities].reverse(),
        agents: [...seed.agents].reverse(),
        relations: [...seed.relations].reverse(),
      },
    });
    expect(first).toBe(reversed);

    const parsed = JSON.parse(first) as {
      "@context": Record<string, unknown>;
      "@graph": Array<Record<string, unknown>>;
    };
    expect(parsed["@context"].sdio).toBe("https://doi.org/10.5281/zenodo.21776319#");
    expect(parsed["@context"].pt).toBe("https://stevebutler.github.io/provtrace/ns#");
    expect(parsed["@context"].prov).toBe("http://www.w3.org/ns/prov#");
    expect(parsed["@context"].dcterms).toBe("http://purl.org/dc/terms/");

    const byId = new Map(parsed["@graph"].map((n) => [String(n["@id"]), n]));

    // Requirement linked via dcterms:isPartOf to synthetic sdio:VersionedFile
    const req1 = byId.get("entity/req/REQ-001");
    expect(req1?.["dcterms:isPartOf"]).toBe("file/docs/requirements.adoc");
    const specFile = byId.get("file/docs/requirements.adoc");
    expect(specFile?.["@type"]).toEqual(["prov:Entity", "sdio:VersionedFile"]);

    // Activity-scoped AI delegation emitted as prov:Delegation
    const aiAgent = byId.get("agent/ai/coder");
    const delegationId = String(aiAgent?.["prov:qualifiedDelegation"]);
    const delegation = byId.get(delegationId);
    expect(delegation?.["@type"]).toEqual(["prov:Delegation"]);
    expect(delegation?.["prov:agent"]).toBe("agent/github/bob-dev");
    expect(delegation?.["prov:hadActivity"]).toBe("activity/commit/d4e5f61");
    expect(delegation?.["prov:hadRole"]).toBe("pt:promptedBy");

    // Derived SDIO and pt:* predicates present
    expect(byId.get("activity/commit/c2b3c41")?.["sdio:referencesIssue"]).toBe("entity/issue/2");
    expect(byId.get("entity/pr/10")?.["sdio:involvesCommit"]).toBe("activity/commit/c2b3c41");
    expect(byId.get("entity/pr/10")?.["sdio:hasReview"]).toBe("activity/pr-review/10");
    expect(byId.get("activity/pr-review/10")?.["sdio:reviewOf"]).toBe("entity/pr/10");
    expect(byId.get("activity/pr-review/10")?.["sdio:approvedBy"]).toBe("agent/github/carol-qa");
    expect(byId.get("entity/pr/10")?.["sdio:authoredBy"]).toBe("agent/github/bob-dev");
    expect(byId.get("activity/deploy/DEP-100")?.["sdio:deployedBy"]).toBe("agent/github/dave-ops");
    expect(byId.get("activity/deploy/DEP-100")?.["sdio:deploysToEnvironment"]).toBe(
      "entity/env/staging",
    );
    expect(byId.get("entity/release/v1.0.1")?.["sdio:releasedCommit"]).toBe(
      "activity/commit/c3hot99",
    );
    expect(byId.get("activity/verify/VER-100")?.["pt:verifiesRelease"]).toBe(
      "entity/release/v1.0.0",
    );
    expect(byId.get("activity/approval/APP-100")?.["pt:approvesRelease"]).toBe(
      "entity/release/v1.0.0",
    );
  });

  it("omits raw email addresses and redacts email-like agent IDs consistently by default", () => {
    const jsonld = exportProvGraphAsJsonLd({
      workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
      graph: seed,
    });
    const turtle = exportProvGraphAsTurtle({
      workspaceSlug: PYLEDGER_SHOWCASE_SLUG,
      graph: seed,
    });

    expect(jsonld).not.toContain("@acme.dev");
    expect(jsonld.toLowerCase()).not.toContain('"email"');
    expect(turtle).not.toContain("@acme.dev");

    // Redacted Git alias node remains connected across actedOnBehalfOf and wasAssociatedWith
    const parsed = JSON.parse(jsonld) as { "@graph": Array<Record<string, unknown>> };
    const redactedAgent = parsed["@graph"].find((n) =>
      String(n["@id"]).startsWith("agent/git/redacted-"),
    );
    expect(redactedAgent).toBeDefined();
    expect(redactedAgent?.["prov:actedOnBehalfOf"]).toBe("agent/github/bob-dev");

    const commit = parsed["@graph"].find((n) => n["@id"] === "activity/commit/c2b3c41");
    expect(commit?.["prov:wasAssociatedWith"]).toBe(redactedAgent?.["@id"]);
    expect(commit?.["sdio:authoredBy"]).toBe(redactedAgent?.["@id"]);
  });

  it("escapes quotes, backslashes, and newlines in Turtle literals and respects filtered subgraphs", () => {
    const customTurtle = exportProvGraphAsTurtle({
      workspaceSlug: "test-ws",
      scopeLabel: "v1.0.1",
      graph: {
        entities: [
          {
            nodeId: "entity:issue:1",
            entityType: "Issue",
            label: 'Fix "quoted" \\ path\nline 2',
            source: "github-issues",
            attributes: { code: "ISS-1" },
          },
        ],
        activities: [],
        agents: [
          {
            nodeId: "agent:ai:coder",
            agentType: "SoftwareAgent",
            label: "AI Coder",
            attributes: {},
          },
          {
            nodeId: "agent:github:bob",
            agentType: "Person",
            label: "Bob",
            attributes: {},
          },
        ],
        relations: [
          {
            relationType: "actedOnBehalfOf",
            subjectId: "agent:ai:coder",
            objectId: "agent:github:bob",
            role: "provtrace:promptedBy",
            attributes: { activityId: "activity:commit:missing-from-slice" },
          },
        ],
      },
    });

    expect(customTurtle).toContain('rdfs:label "Fix \\"quoted\\" \\\\ path\\nline 2"');
    expect(customTurtle).not.toContain("prov:hadActivity");
    expect(customTurtle).toContain("prov:hadRole pt:promptedBy");
    expect(buildExportFilename("PyLedger Showcase", "v1.1.0-rc1", "ttl")).toBe(
      "pyledger-showcase-v1.1.0-rc1.ttl",
    );
  });

  it("keeps delegation IDs deterministic across permutations and emits unmapped roles as rdfs:label", () => {
    const baseGraph = {
      entities: [],
      activities: [
        {
          nodeId: "activity:commit:a1",
          activityType: "CommitActivity" as const,
          label: "Commit A1",
          source: "git-repo",
          attributes: {},
        },
        {
          nodeId: "activity:commit:b2",
          activityType: "CommitActivity" as const,
          label: "Commit B2",
          source: "git-repo",
          attributes: {},
        },
      ],
      agents: [
        {
          nodeId: "agent:ai:coder",
          agentType: "SoftwareAgent" as const,
          label: "AI Coder",
          attributes: {},
        },
        {
          nodeId: "agent:github:bob",
          agentType: "Person" as const,
          label: "Bob",
          attributes: {},
        },
      ],
      relations: [
        {
          relationType: "actedOnBehalfOf" as const,
          subjectId: "agent:ai:coder",
          objectId: "agent:github:bob",
          role: "custom delegation role",
          attributes: { activityId: "activity:commit:a1" },
        },
        {
          relationType: "actedOnBehalfOf" as const,
          subjectId: "agent:ai:coder",
          objectId: "agent:github:bob",
          role: "custom delegation role",
          attributes: { activityId: "activity:commit:b2" },
        },
      ],
    };

    const outA = exportProvGraphAsJsonLd({ workspaceSlug: "ws", graph: baseGraph });
    const outB = exportProvGraphAsJsonLd({
      workspaceSlug: "ws",
      graph: { ...baseGraph, relations: [...baseGraph.relations].reverse() },
    });
    expect(outA).toBe(outB);

    const parsed = JSON.parse(outA) as { "@graph": Array<Record<string, unknown>> };
    const delegations = parsed["@graph"].filter(
      (n) => Array.isArray(n["@type"]) && n["@type"].includes("prov:Delegation"),
    );
    expect(delegations).toHaveLength(2);
    for (const del of delegations) {
      expect(del["prov:hadRole"]).toBeUndefined();
      expect(del["rdfs:label"]).toBe("custom delegation role");
    }
  });
});
