import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { env, internalMutation, mutation } from "./_generated/server";
import { isAdminEmail } from "./lib/authPolicy";
import { buildDefaultGovernanceRules } from "./lib/defaultRules";
import {
  buildPyLedgerShowcaseSeed,
  PYLEDGER_SHOWCASE_SLUG,
  validateSeedBundle,
} from "./lib/pyledgerSeed";

async function runSeedPyLedgerShowcase(ctx: MutationCtx) {
  const bundle = buildPyLedgerShowcaseSeed();
  const errors = validateSeedBundle(bundle);
  if (errors.length > 0) {
    throw new Error(`Invalid PyLedger seed bundle: ${errors.join("; ")}`);
  }

  const now = new Date().toISOString();
  const existing = await ctx.db
    .query("workspaces")
    .withIndex("by_slug", (q) => q.eq("slug", PYLEDGER_SHOWCASE_SLUG))
    .unique();

  let workspaceId = existing?._id;
  if (workspaceId) {
    await ctx.db.patch("workspaces", workspaceId, {
      name: bundle.workspace.name,
      description: bundle.workspace.description,
      isPublicShowcase: true,
      updatedAt: now,
    });

    const oldEntities = await ctx.db
      .query("provEntities")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldEntities) await ctx.db.delete("provEntities", doc._id);

    const oldActivities = await ctx.db
      .query("provActivities")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldActivities) await ctx.db.delete("provActivities", doc._id);

    const oldAgents = await ctx.db
      .query("provAgents")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldAgents) await ctx.db.delete("provAgents", doc._id);

    const oldRelations = await ctx.db
      .query("provRelations")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldRelations) await ctx.db.delete("provRelations", doc._id);

    const oldRules = await ctx.db
      .query("governanceRules")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldRules) await ctx.db.delete("governanceRules", doc._id);

    const oldRevisions = await ctx.db
      .query("ruleRevisions")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
      .collect();
    for (const doc of oldRevisions) await ctx.db.delete("ruleRevisions", doc._id);
  } else {
    workspaceId = await ctx.db.insert("workspaces", {
      slug: bundle.workspace.slug,
      name: bundle.workspace.name,
      description: bundle.workspace.description,
      isPublicShowcase: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const entity of bundle.entities) {
    await ctx.db.insert("provEntities", { workspaceId, ...entity });
  }
  for (const activity of bundle.activities) {
    await ctx.db.insert("provActivities", { workspaceId, ...activity });
  }
  for (const agent of bundle.agents) {
    await ctx.db.insert("provAgents", { workspaceId, ...agent });
  }
  for (const relation of bundle.relations) {
    await ctx.db.insert("provRelations", { workspaceId, ...relation });
  }
  const defaultRules = buildDefaultGovernanceRules();
  for (const rule of defaultRules) {
    await ctx.db.insert("governanceRules", {
      workspaceId,
      ...rule,
      updatedAt: now,
    });
  }

  return {
    workspaceId,
    slug: bundle.workspace.slug,
    counts: {
      entities: bundle.entities.length,
      activities: bundle.activities.length,
      agents: bundle.agents.length,
      relations: bundle.relations.length,
      rules: defaultRules.length,
    },
  };
}

/**
 * Idempotent internal seed for the canonical public PyLedger showcase (REQ-002).
 * Run via `npx convex run seed:seedPyLedgerShowcase`.
 */
export const seedPyLedgerShowcase = internalMutation({
  args: {},
  handler: async (ctx) => runSeedPyLedgerShowcase(ctx),
});

/** Admin-only public mutation to re-seed the canonical PyLedger showcase (REQ-002, REQ-004). */
export const reseedShowcase = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError("Unauthenticated.");
    }
    const user = await ctx.db.get("users", userId);
    if (
      user === null ||
      !isAdminEmail(user.email, user.emailVerified, env.ADMIN_EMAILS)
    ) {
      throw new ConvexError("Admin access required.");
    }
    return await runSeedPyLedgerShowcase(ctx);
  },
});
