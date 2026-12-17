import type {
  SeedActivity,
  SeedAgent,
  SeedEntity,
  SeedRelation,
  SeedWorkspaceBundle,
} from "./provTypes";

export const PYLEDGER_SHOWCASE_SLUG = "pyledger-showcase";

/**
 * Extended PyLedger public showcase dataset (REQ-002).
 *
 * Covers three releases to exercise governance rules GOV-001 through GOV-006:
 * - v1.0.0: Clean end-to-end baseline deployed to staging, prod-tenant-a, and prod-tenant-b.
 * - v1.0.1: Emergency hotfix with untracked commit, self-reviewed PR #11,
 *           late verification (after prod deploy), and missing QA approval.
 * - v1.1.0-rc1: AI-authored PR #12 (bot:ai-coder acting on behalf of Bob, approved by Bob),
 *               unimplemented REQ-004, and staging-only deployment.
 */
export function buildPyLedgerShowcaseSeed(): SeedWorkspaceBundle {
  const agents: SeedAgent[] = [
    {
      nodeId: "agent:github:alice-pm",
      agentType: "Person",
      label: "Alice Hartmann (PM)",
      attributes: { login: "alice-pm", email: "alice@acme.dev", role: "PM" },
    },
    {
      nodeId: "agent:github:bob-dev",
      agentType: "Person",
      label: "Bob Lindqvist (Dev)",
      attributes: { login: "bob-dev", email: "bob@acme.dev", role: "Dev" },
    },
    {
      nodeId: "agent:git:bob@acme.dev",
      agentType: "Person",
      label: "Bob Lindqvist (Git)",
      attributes: { email: "bob@acme.dev", source: "git" },
    },
    {
      nodeId: "agent:github:carol-qa",
      agentType: "Person",
      label: "Carol Mensah (QA)",
      attributes: { login: "carol-qa", email: "carol@acme.dev", role: "QA" },
    },
    {
      nodeId: "agent:github:dave-ops",
      agentType: "Person",
      label: "Dave Kowalski (Ops)",
      attributes: { login: "dave-ops", email: "dave@acme.dev", role: "Ops" },
    },
    {
      nodeId: "agent:ai:coder",
      agentType: "SoftwareAgent",
      label: "AI Coding Agent",
      attributes: { model: "coding-agent-v1", role: "AI-Assistant" },
    },
  ];

  const entities: SeedEntity[] = [
    // Requirements (AsciiDoc spec)
    {
      nodeId: "entity:req:REQ-001",
      entityType: "Requirement",
      label: "REQ-001: Exact Decimal Ledger Transactions",
      source: "asciidoc",
      createdAt: "2026-10-02T14:25:00Z",
      attributes: { code: "REQ-001", status: "Approved", documentPath: "docs/requirements.adoc" },
    },
    {
      nodeId: "entity:req:REQ-002",
      entityType: "Requirement",
      label: "REQ-002: Category Balance Rollups",
      source: "asciidoc",
      createdAt: "2026-10-02T14:25:00Z",
      attributes: { code: "REQ-002", status: "Approved", documentPath: "docs/requirements.adoc" },
    },
    {
      nodeId: "entity:req:REQ-003",
      entityType: "Requirement",
      label: "REQ-003: Monthly Category Budget Alerts",
      source: "asciidoc",
      createdAt: "2026-10-08T09:15:00Z",
      attributes: { code: "REQ-003", status: "Approved", documentPath: "docs/requirements.adoc" },
    },
    {
      nodeId: "entity:req:REQ-004",
      entityType: "Requirement",
      label: "REQ-004: Multi-Currency FX Import",
      source: "asciidoc",
      createdAt: "2026-10-10T10:45:00Z",
      attributes: { code: "REQ-004", status: "Approved", documentPath: "docs/requirements.adoc" },
    },

    // Issues & Bugs
    {
      nodeId: "entity:issue:1",
      entityType: "Issue",
      label: "#1: Define initial ledger specification",
      source: "github-issues",
      createdAt: "2026-10-01T09:00:00Z",
      attributes: { number: 1, state: "closed", labels: ["spec"] },
    },
    {
      nodeId: "entity:issue:2",
      entityType: "Issue",
      label: "#2: Implement core Ledger & category engine",
      source: "github-issues",
      createdAt: "2026-10-02T15:00:00Z",
      attributes: { number: 2, state: "closed", labels: ["feature", "core"] },
    },
    {
      nodeId: "entity:issue:3",
      entityType: "Bug",
      label: "#3: Bug: 3-way split rounding loses 1 cent",
      source: "github-issues",
      createdAt: "2026-10-06T10:15:00Z",
      attributes: { number: 3, state: "closed", labels: ["bug", "financial-accuracy"] },
    },
    {
      nodeId: "entity:issue:4",
      entityType: "Issue",
      label: "#4: Add monthly category budget alerts",
      source: "github-issues",
      createdAt: "2026-10-08T09:30:00Z",
      attributes: { number: 4, state: "closed", labels: ["feature", "budget"] },
    },
    {
      nodeId: "entity:issue:5",
      entityType: "Issue",
      label: "#5: Support multi-currency FX rates in CSV import",
      source: "github-issues",
      createdAt: "2026-10-10T11:00:00Z",
      attributes: { number: 5, state: "open", labels: ["feature", "backlog"] },
    },

    // Pull Requests
    {
      nodeId: "entity:pr:10",
      entityType: "PullRequest",
      label: "PR #10: Core ledger & category rollups",
      source: "github-issues",
      createdAt: "2026-10-04T17:00:00Z",
      attributes: { number: 10, state: "merged", release: "v1.0.0" },
    },
    {
      nodeId: "entity:pr:11",
      entityType: "PullRequest",
      label: "PR #11: Fix remainder cent in split_amount",
      source: "github-issues",
      createdAt: "2026-10-07T09:20:00Z",
      attributes: { number: 11, state: "merged", release: "v1.0.1" },
    },
    {
      nodeId: "entity:pr:12",
      entityType: "PullRequest",
      label: "PR #12: Budget threshold evaluator (AI-authored)",
      source: "github-issues",
      createdAt: "2026-10-09T14:10:00Z",
      attributes: { number: 12, state: "merged", release: "v1.1.0-rc1", aiAssisted: true },
    },

    // Release Candidates
    {
      nodeId: "entity:release:v1.0.0",
      entityType: "ReleaseCandidate",
      label: "Release v1.0.0",
      source: "release-pipeline",
      createdAt: "2026-10-05T17:30:00Z",
      attributes: { version: "v1.0.0", channel: "stable" },
    },
    {
      nodeId: "entity:release:v1.0.1",
      entityType: "ReleaseCandidate",
      label: "Release v1.0.1 (Hotfix)",
      source: "release-pipeline",
      createdAt: "2026-10-07T13:30:00Z",
      attributes: { version: "v1.0.1", channel: "hotfix" },
    },
    {
      nodeId: "entity:release:v1.1.0-rc1",
      entityType: "ReleaseCandidate",
      label: "Release v1.1.0-rc1",
      source: "release-pipeline",
      createdAt: "2026-10-09T16:30:00Z",
      attributes: { version: "v1.1.0-rc1", channel: "rc" },
    },

    // Formal Verification Evidence
    {
      nodeId: "entity:evidence:EVD-100",
      entityType: "VerificationEvidence",
      label: "EVD-100: Formal IQ/OQ Suite (PASS)",
      source: "verification-suite",
      createdAt: "2026-10-05T19:00:00Z",
      attributes: { code: "EVD-100", result: "pass", passedTests: 42, failedTests: 0 },
    },
    {
      nodeId: "entity:evidence:EVD-101",
      entityType: "VerificationEvidence",
      label: "EVD-101: Hotfix Verification (PASS - Late)",
      source: "verification-suite",
      createdAt: "2026-10-07T16:30:00Z",
      attributes: { code: "EVD-101", result: "pass", passedTests: 44, failedTests: 0 },
    },

    // Deployment Target Environments
    {
      nodeId: "entity:env:staging",
      entityType: "Environment",
      label: "staging",
      source: "cloud-ops",
      createdAt: "2026-10-01T08:00:00Z",
      attributes: { name: "staging", tier: "staging", region: "eu-central-1" },
    },
    {
      nodeId: "entity:env:prod-tenant-a",
      entityType: "Environment",
      label: "prod-tenant-a",
      source: "cloud-ops",
      createdAt: "2026-10-01T08:00:00Z",
      attributes: { name: "prod-tenant-a", tier: "production", region: "eu-central-1" },
    },
    {
      nodeId: "entity:env:prod-tenant-b",
      entityType: "Environment",
      label: "prod-tenant-b",
      source: "cloud-ops",
      createdAt: "2026-10-01T08:00:00Z",
      attributes: { name: "prod-tenant-b", tier: "production", region: "us-east-1" },
    },
  ];

  const activities: SeedActivity[] = [
    // Commits
    {
      nodeId: "activity:commit:c1a2b30",
      activityType: "CommitActivity",
      label: "c1a2b30: Draft initial AsciiDoc spec (REQ-001, REQ-002)",
      source: "git-repo",
      startedAt: "2026-10-02T14:25:00Z",
      endedAt: "2026-10-02T14:25:00Z",
      attributes: {
        shortSha: "c1a2b30",
        categories: ["docs"],
        files: ["docs/requirements.adoc"],
        release: "v1.0.0",
      },
    },
    {
      nodeId: "activity:commit:c2b3c41",
      activityType: "CommitActivity",
      label: "c2b3c41: Implement core Ledger & category tests",
      source: "git-repo",
      startedAt: "2026-10-04T16:30:00Z",
      endedAt: "2026-10-04T16:30:00Z",
      attributes: {
        shortSha: "c2b3c41",
        categories: ["code", "tests"],
        files: ["src/pyledger/ledger.py", "tests/test_ledger.py"],
        release: "v1.0.0",
      },
    },
    {
      nodeId: "activity:commit:c3c4d52",
      activityType: "CommitActivity",
      label: "c3c4d52: Fix split_amount remainder cent drift",
      source: "git-repo",
      startedAt: "2026-10-07T09:10:00Z",
      endedAt: "2026-10-07T09:10:00Z",
      attributes: {
        shortSha: "c3c4d52",
        categories: ["code", "tests"],
        files: ["src/pyledger/ledger.py", "tests/test_split.py"],
        release: "v1.0.1",
      },
    },
    {
      nodeId: "activity:commit:c3hot99",
      activityType: "CommitActivity",
      label: "c3hot99: Quick currency formatting tweak (untracked)",
      source: "git-repo",
      startedAt: "2026-10-07T12:15:00Z",
      endedAt: "2026-10-07T12:15:00Z",
      attributes: {
        shortSha: "c3hot99",
        categories: ["code"],
        files: ["src/pyledger/format.py"],
        release: "v1.0.1",
      },
    },
    {
      nodeId: "activity:commit:d4e5f61",
      activityType: "CommitActivity",
      label: "d4e5f61: Add monthly budget threshold evaluator & tests",
      source: "git-repo",
      startedAt: "2026-10-09T14:00:00Z",
      endedAt: "2026-10-09T14:00:00Z",
      attributes: {
        shortSha: "d4e5f61",
        categories: ["code", "tests"],
        files: ["src/pyledger/budget.py", "tests/test_budget.py"],
        release: "v1.1.0-rc1",
      },
    },

    // PR Reviews
    {
      nodeId: "activity:pr-review:10",
      activityType: "PullRequestReview",
      label: "Review PR #10 (Approved by Carol)",
      source: "github-issues",
      startedAt: "2026-10-05T15:30:00Z",
      endedAt: "2026-10-05T16:45:00Z",
      attributes: { prNumber: 10, verdict: "approved" },
    },
    {
      nodeId: "activity:pr-review:11",
      activityType: "PullRequestReview",
      label: "Review PR #11 (Self-reviewed by Bob)",
      source: "github-issues",
      startedAt: "2026-10-07T11:40:00Z",
      endedAt: "2026-10-07T11:50:00Z",
      attributes: { prNumber: 11, verdict: "approved" },
    },
    {
      nodeId: "activity:pr-review:12",
      activityType: "PullRequestReview",
      label: "Review PR #12 (Approved by Bob after AI authored)",
      source: "github-issues",
      startedAt: "2026-10-09T15:20:00Z",
      endedAt: "2026-10-09T15:35:00Z",
      attributes: { prNumber: 12, verdict: "approved" },
    },

    // Formal Verifications
    {
      nodeId: "activity:verify:VER-100",
      activityType: "FormalVerification",
      label: "VER-100: Formal Verification v1.0.0",
      source: "verification-suite",
      startedAt: "2026-10-05T18:00:00Z",
      endedAt: "2026-10-05T19:00:00Z",
      attributes: { code: "VER-100", result: "pass", release: "v1.0.0" },
    },
    {
      nodeId: "activity:verify:VER-101",
      activityType: "FormalVerification",
      label: "VER-101: Formal Verification v1.0.1 (Post-deploy!)",
      source: "verification-suite",
      startedAt: "2026-10-07T15:30:00Z",
      endedAt: "2026-10-07T16:30:00Z",
      attributes: { code: "VER-101", result: "pass", release: "v1.0.1" },
    },

    // QA Release Approval
    {
      nodeId: "activity:approval:APP-100",
      activityType: "ReleaseApproval",
      label: "APP-100: QA Release Sign-off v1.0.0",
      source: "release-gate",
      startedAt: "2026-10-05T19:10:00Z",
      endedAt: "2026-10-05T19:15:00Z",
      attributes: { code: "APP-100", decision: "approved", release: "v1.0.0" },
    },

    // Deployments
    {
      nodeId: "activity:deploy:DEP-100",
      activityType: "DeploymentActivity",
      label: "DEP-100: Deploy v1.0.0 → staging",
      source: "cloud-ops",
      startedAt: "2026-10-05T19:30:00Z",
      endedAt: "2026-10-05T19:38:00Z",
      attributes: { code: "DEP-100", envTier: "staging", environment: "staging", release: "v1.0.0" },
    },
    {
      nodeId: "activity:deploy:DEP-101",
      activityType: "DeploymentActivity",
      label: "DEP-101: Deploy v1.0.0 → prod-tenant-a",
      source: "cloud-ops",
      startedAt: "2026-10-05T20:00:00Z",
      endedAt: "2026-10-05T20:10:00Z",
      attributes: { code: "DEP-101", envTier: "production", environment: "prod-tenant-a", release: "v1.0.0" },
    },
    {
      nodeId: "activity:deploy:DEP-102",
      activityType: "DeploymentActivity",
      label: "DEP-102: Deploy v1.0.0 → prod-tenant-b",
      source: "cloud-ops",
      startedAt: "2026-10-05T20:15:00Z",
      endedAt: "2026-10-05T20:25:00Z",
      attributes: { code: "DEP-102", envTier: "production", environment: "prod-tenant-b", release: "v1.0.0" },
    },
    {
      nodeId: "activity:deploy:DEP-103",
      activityType: "DeploymentActivity",
      label: "DEP-103: Emergency Deploy v1.0.1 → prod-tenant-a",
      source: "cloud-ops",
      startedAt: "2026-10-07T14:00:00Z",
      endedAt: "2026-10-07T14:08:00Z",
      attributes: { code: "DEP-103", envTier: "production", environment: "prod-tenant-a", release: "v1.0.1" },
    },
    {
      nodeId: "activity:deploy:DEP-104",
      activityType: "DeploymentActivity",
      label: "DEP-104: Deploy v1.1.0-rc1 → staging",
      source: "cloud-ops",
      startedAt: "2026-10-09T17:00:00Z",
      endedAt: "2026-10-09T17:06:00Z",
      attributes: { code: "DEP-104", envTier: "staging", environment: "staging", release: "v1.1.0-rc1" },
    },
  ];

  const relations: SeedRelation[] = [
    // Agent delegations (Git alias + activity-scoped AI delegation per REQ-001)
    {
      relationType: "actedOnBehalfOf",
      subjectId: "agent:git:bob@acme.dev",
      objectId: "agent:github:bob-dev",
      role: "provtrace:samePersonIdentity",
      attributes: {},
    },
    {
      relationType: "actedOnBehalfOf",
      subjectId: "agent:ai:coder",
      objectId: "agent:github:bob-dev",
      role: "provtrace:promptedBy",
      attributes: { activityId: "activity:commit:d4e5f61", plan: "PR-12-budget-alerts" },
    },

    // Spec & Issue derivations
    {
      relationType: "wasGeneratedBy",
      subjectId: "entity:req:REQ-001",
      objectId: "activity:commit:c1a2b30",
      attributes: {},
    },
    {
      relationType: "wasGeneratedBy",
      subjectId: "entity:req:REQ-002",
      objectId: "activity:commit:c1a2b30",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:req:REQ-001",
      objectId: "entity:issue:1",
      role: "provtrace:specifiedFromIssue",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:req:REQ-002",
      objectId: "entity:issue:1",
      role: "provtrace:specifiedFromIssue",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:issue:2",
      objectId: "entity:req:REQ-001",
      role: "provtrace:tracksRequirement",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:issue:2",
      objectId: "entity:req:REQ-002",
      role: "provtrace:tracksRequirement",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:issue:3",
      objectId: "entity:req:REQ-001",
      role: "provtrace:tracksRequirement",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:issue:4",
      objectId: "entity:req:REQ-003",
      role: "provtrace:tracksRequirement",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:issue:5",
      objectId: "entity:req:REQ-004",
      role: "provtrace:tracksRequirement",
      attributes: {},
    },

    // Commit -> Issue / Requirement usage (c3hot99 intentionally omitted for GOV-001)
    {
      relationType: "used",
      subjectId: "activity:commit:c1a2b30",
      objectId: "entity:issue:1",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:c2b3c41",
      objectId: "entity:issue:2",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:c2b3c41",
      objectId: "entity:req:REQ-001",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:c2b3c41",
      objectId: "entity:req:REQ-002",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:c3c4d52",
      objectId: "entity:issue:3",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:c3c4d52",
      objectId: "entity:req:REQ-001",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:d4e5f61",
      objectId: "entity:issue:4",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:commit:d4e5f61",
      objectId: "entity:req:REQ-003",
      attributes: {},
    },

    // Commit authors
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:commit:c1a2b30",
      objectId: "agent:github:alice-pm",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:commit:c2b3c41",
      objectId: "agent:git:bob@acme.dev",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:commit:c3c4d52",
      objectId: "agent:git:bob@acme.dev",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:commit:c3hot99",
      objectId: "agent:git:bob@acme.dev",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:commit:d4e5f61",
      objectId: "agent:ai:coder",
      role: "author",
      attributes: {},
    },

    // PR collections (hadMember) + PR attribution + PR review activities
    {
      relationType: "hadMember",
      subjectId: "entity:pr:10",
      objectId: "activity:commit:c2b3c41",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "wasAttributedTo",
      subjectId: "entity:pr:10",
      objectId: "agent:github:bob-dev",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasInvalidatedBy",
      subjectId: "entity:pr:10",
      objectId: "activity:pr-review:10",
      role: "pr:merged",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:pr-review:10",
      objectId: "agent:github:carol-qa",
      role: "reviewer",
      attributes: {},
    },

    {
      relationType: "hadMember",
      subjectId: "entity:pr:11",
      objectId: "activity:commit:c3c4d52",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "wasAttributedTo",
      subjectId: "entity:pr:11",
      objectId: "agent:github:bob-dev",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasInvalidatedBy",
      subjectId: "entity:pr:11",
      objectId: "activity:pr-review:11",
      role: "pr:merged",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:pr-review:11",
      objectId: "agent:github:bob-dev",
      role: "reviewer",
      attributes: {},
    },

    {
      relationType: "hadMember",
      subjectId: "entity:pr:12",
      objectId: "activity:commit:d4e5f61",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "wasAttributedTo",
      subjectId: "entity:pr:12",
      objectId: "agent:ai:coder",
      role: "author",
      attributes: {},
    },
    {
      relationType: "wasInvalidatedBy",
      subjectId: "entity:pr:12",
      objectId: "activity:pr-review:12",
      role: "pr:merged",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:pr-review:12",
      objectId: "agent:github:bob-dev",
      role: "reviewer",
      attributes: {},
    },

    // Release Candidate membership + version revision chain
    {
      relationType: "hadMember",
      subjectId: "entity:release:v1.0.0",
      objectId: "entity:pr:10",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "wasRevisionOf",
      subjectId: "entity:release:v1.0.1",
      objectId: "entity:release:v1.0.0",
      role: "prov:Revision",
      attributes: {},
    },
    {
      relationType: "hadMember",
      subjectId: "entity:release:v1.0.1",
      objectId: "entity:pr:11",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "hadMember",
      subjectId: "entity:release:v1.0.1",
      objectId: "activity:commit:c3hot99",
      role: "prov:Collection",
      attributes: {},
    },
    {
      relationType: "wasRevisionOf",
      subjectId: "entity:release:v1.1.0-rc1",
      objectId: "entity:release:v1.0.1",
      role: "prov:Revision",
      attributes: {},
    },
    {
      relationType: "hadMember",
      subjectId: "entity:release:v1.1.0-rc1",
      objectId: "entity:pr:12",
      role: "prov:Collection",
      attributes: {},
    },

    // Formal Verifications & Evidence
    {
      relationType: "used",
      subjectId: "activity:verify:VER-100",
      objectId: "entity:release:v1.0.0",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:verify:VER-100",
      objectId: "agent:github:carol-qa",
      role: "QA",
      attributes: {},
    },
    {
      relationType: "wasGeneratedBy",
      subjectId: "entity:evidence:EVD-100",
      objectId: "activity:verify:VER-100",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:evidence:EVD-100",
      objectId: "entity:release:v1.0.0",
      role: "provtrace:verifiesRelease",
      attributes: {},
    },

    {
      relationType: "used",
      subjectId: "activity:verify:VER-101",
      objectId: "entity:release:v1.0.1",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:verify:VER-101",
      objectId: "agent:github:carol-qa",
      role: "QA",
      attributes: {},
    },
    {
      relationType: "wasGeneratedBy",
      subjectId: "entity:evidence:EVD-101",
      objectId: "activity:verify:VER-101",
      attributes: {},
    },
    {
      relationType: "wasDerivedFrom",
      subjectId: "entity:evidence:EVD-101",
      objectId: "entity:release:v1.0.1",
      role: "provtrace:verifiesRelease",
      attributes: {},
    },

    // QA Release Approval (v1.0.0 only; intentionally absent for v1.0.1)
    {
      relationType: "used",
      subjectId: "activity:approval:APP-100",
      objectId: "entity:release:v1.0.0",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:approval:APP-100",
      objectId: "entity:evidence:EVD-100",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:approval:APP-100",
      objectId: "agent:github:carol-qa",
      role: "QA",
      attributes: {},
    },

    // Deployments
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-100",
      objectId: "entity:release:v1.0.0",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-100",
      objectId: "entity:env:staging",
      role: "targetEnvironment",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:deploy:DEP-100",
      objectId: "agent:github:dave-ops",
      role: "Ops",
      attributes: {},
    },

    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-101",
      objectId: "entity:release:v1.0.0",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-101",
      objectId: "entity:env:prod-tenant-a",
      role: "targetEnvironment",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:deploy:DEP-101",
      objectId: "agent:github:dave-ops",
      role: "Ops",
      attributes: {},
    },

    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-102",
      objectId: "entity:release:v1.0.0",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-102",
      objectId: "entity:env:prod-tenant-b",
      role: "targetEnvironment",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:deploy:DEP-102",
      objectId: "agent:github:dave-ops",
      role: "Ops",
      attributes: {},
    },

    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-103",
      objectId: "entity:release:v1.0.1",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-103",
      objectId: "entity:env:prod-tenant-a",
      role: "targetEnvironment",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:deploy:DEP-103",
      objectId: "agent:github:dave-ops",
      role: "Ops",
      attributes: {},
    },

    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-104",
      objectId: "entity:release:v1.1.0-rc1",
      attributes: {},
    },
    {
      relationType: "used",
      subjectId: "activity:deploy:DEP-104",
      objectId: "entity:env:staging",
      role: "targetEnvironment",
      attributes: {},
    },
    {
      relationType: "wasAssociatedWith",
      subjectId: "activity:deploy:DEP-104",
      objectId: "agent:github:dave-ops",
      role: "Ops",
      attributes: {},
    },
  ];

  return {
    workspace: {
      slug: PYLEDGER_SHOWCASE_SLUG,
      name: "PyLedger Public Showcase",
      description:
        "Canonical read-only W3C PROV dataset spanning v1.0.0 (clean), v1.0.1 (hotfix shortcuts), and v1.1.0-rc1 (AI velocity).",
      isPublicShowcase: true,
    },
    entities,
    activities,
    agents,
    relations,
  };
}

/**
 * Validates referential and structural integrity of any seed bundle so broken
 * node IDs or duplicate keys fail fast in unit tests before touching Convex.
 */
export function validateSeedBundle(bundle: SeedWorkspaceBundle): string[] {
  const errors: string[] = [];
  const allNodeIds = new Set<string>();

  const register = (kind: string, nodeId: string) => {
    if (allNodeIds.has(nodeId)) {
      errors.push(`Duplicate nodeId across graph (${kind}): ${nodeId}`);
    }
    allNodeIds.add(nodeId);
  };

  for (const e of bundle.entities) register("Entity", e.nodeId);
  for (const a of bundle.activities) register("Activity", a.nodeId);
  for (const ag of bundle.agents) register("Agent", ag.nodeId);

  const relKeys = new Set<string>();
  for (const r of bundle.relations) {
    if (!allNodeIds.has(r.subjectId)) {
      errors.push(`Relation ${r.relationType} has unknown subjectId: ${r.subjectId}`);
    }
    if (!allNodeIds.has(r.objectId)) {
      errors.push(`Relation ${r.relationType} has unknown objectId: ${r.objectId}`);
    }
    const key = `${r.relationType}|${r.subjectId}|${r.objectId}|${r.role ?? ""}`;
    if (relKeys.has(key)) {
      errors.push(`Duplicate relation: ${key}`);
    }
    relKeys.add(key);
  }

  return errors;
}
