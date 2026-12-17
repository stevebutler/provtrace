import { internalMutation } from "./_generated/server";
import {
  buildPyLedgerShowcaseSeed,
  PYLEDGER_SHOWCASE_SLUG,
  validateSeedBundle,
} from "./lib/pyledgerSeed";

/**
 * Idempotent internal seed for the canonical public PyLedger showcase (REQ-002).
 *
 * Intentionally exposed as an internalMutation (never callable directly by
 * unauthenticated browser clients). Run via:
 *   npx convex run seed:seedPyLedgerShowcase
 * An admin-authorized public wrapper will be layered on in PR #3 once Convex Auth lands.
 */
export const seedPyLedgerShowcase = internalMutation({
  args: {},
  handler: async (ctx) => {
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
      await ctx.db.patch(workspaceId, {
        name: bundle.workspace.name,
        description: bundle.workspace.description,
        isPublicShowcase: true,
        updatedAt: now,
      });

      const oldEntities = await ctx.db
        .query("provEntities")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
        .collect();
      for (const doc of oldEntities) await ctx.db.delete(doc._id);

      const oldActivities = await ctx.db
        .query("provActivities")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
        .collect();
      for (const doc of oldActivities) await ctx.db.delete(doc._id);

      const oldAgents = await ctx.db
        .query("provAgents")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
        .collect();
      for (const doc of oldAgents) await ctx.db.delete(doc._id);

      const oldRelations = await ctx.db
        .query("provRelations")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId!))
        .collect();
      for (const doc of oldRelations) await ctx.db.delete(doc._id);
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

    return {
      workspaceId,
      slug: bundle.workspace.slug,
      counts: {
        entities: bundle.entities.length,
        activities: bundle.activities.length,
        agents: bundle.agents.length,
        relations: bundle.relations.length,
      },
    };
  },
});
