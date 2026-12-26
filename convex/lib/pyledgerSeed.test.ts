import { describe, expect, it } from "vitest";
import { buildPyLedgerShowcaseSeed, validateSeedBundle } from "./pyledgerSeed";

describe("Extended PyLedger Showcase Seed (REQ-001, REQ-002)", () => {
  const bundle = buildPyLedgerShowcaseSeed();

  it("passes full referential and duplicate-key integrity checks", () => {
    expect(validateSeedBundle(bundle)).toEqual([]);
    expect(bundle.workspace.isPublicShowcase).toBe(true);
    expect(bundle.entities.length).toBeGreaterThanOrEqual(20);
    expect(bundle.activities.length).toBeGreaterThanOrEqual(15);
    expect(bundle.agents.length).toBe(6);
  });

  it("models the multi-release wasRevisionOf chain across v1.0.0 -> v1.0.1 -> v1.1.0-rc1", () => {
    const revisions = bundle.relations.filter((r) => r.relationType === "wasRevisionOf");
    expect(revisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subjectId: "entity:release:v1.0.1",
          objectId: "entity:release:v1.0.0",
        }),
        expect.objectContaining({
          subjectId: "entity:release:v1.1.0-rc1",
          objectId: "entity:release:v1.0.1",
        }),
      ]),
    );
  });

  it("includes activity-scoped AI delegation via actedOnBehalfOf (REQ-001)", () => {
    const aiDelegation = bundle.relations.find(
      (r) =>
        r.relationType === "actedOnBehalfOf" &&
        r.subjectId === "agent:ai:coder" &&
        r.objectId === "agent:github:bob-dev",
    );
    expect(aiDelegation).toBeDefined();
    expect(aiDelegation?.attributes.activityId).toBe("activity:commit:d4e5f61");
  });

  it("encodes v1.0.0 clean baseline and v1.0.1 late-verification + untracked-commit shortcuts", () => {
    const ver100 = bundle.activities.find((a) => a.nodeId === "activity:verify:VER-100");
    const dep101 = bundle.activities.find((a) => a.nodeId === "activity:deploy:DEP-101");
    expect(ver100?.endedAt && dep101?.startedAt && ver100.endedAt < dep101.startedAt).toBe(true);

    const ver101 = bundle.activities.find((a) => a.nodeId === "activity:verify:VER-101");
    const dep103 = bundle.activities.find((a) => a.nodeId === "activity:deploy:DEP-103");
    expect(ver101?.endedAt && dep103?.startedAt && ver101.endedAt > dep103.startedAt).toBe(true);

    // c3hot99 intentionally lacks any `used` relation to an Issue or Requirement
    const untrackedUsed = bundle.relations.filter(
      (r) => r.relationType === "used" && r.subjectId === "activity:commit:c3hot99",
    );
    expect(untrackedUsed).toHaveLength(0);

    // v1.0.1 intentionally has no ReleaseApproval activity
    const v101Approvals = bundle.relations.filter(
      (r) =>
        r.relationType === "used" &&
        r.objectId === "entity:release:v1.0.1" &&
        r.subjectId.startsWith("activity:approval:"),
    );
    expect(v101Approvals).toHaveLength(0);
  });

  it("keeps REQ-004 unimplemented and DEP-104 scoped to staging only", () => {
    const req4Commits = bundle.relations.filter(
      (r) =>
        r.relationType === "used" &&
        r.objectId === "entity:req:REQ-004" &&
        r.subjectId.startsWith("activity:commit:"),
    );
    expect(req4Commits).toHaveLength(0);

    const dep104 = bundle.activities.find((a) => a.nodeId === "activity:deploy:DEP-104");
    expect(dep104?.attributes.envTier).toBe("staging");
  });

  it("classifies defect #3 as Issue with a bug label rather than a separate Bug type (REQ-001)", () => {
    const issue3 = bundle.entities.find((e) => e.nodeId === "entity:issue:3");
    expect(issue3?.entityType).toBe("Issue");
    expect(issue3?.attributes.labels).toContain("bug");
    expect(
      bundle.entities.filter((e) => (e.entityType as string) === "Bug"),
    ).toHaveLength(0);
  });
});
