import { query } from "./_generated/server";
import { PYLEDGER_SHOWCASE_SLUG } from "./lib/pyledgerSeed";

/**
 * Strictly read-only public query returning the canonical PyLedger showcase workspace.
 * Never returns private user workspaces or feedback (REQ-001, REQ-004).
 */
export const getShowcaseWorkspace = query({
  args: {},
  handler: async (ctx) => {
    const workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_slug", (q) => q.eq("slug", PYLEDGER_SHOWCASE_SLUG))
      .unique();

    if (!workspace || !workspace.isPublicShowcase) {
      return null;
    }

    return {
      _id: workspace._id,
      slug: workspace.slug,
      name: workspace.name,
      description: workspace.description ?? "",
      updatedAt: workspace.updatedAt,
    };
  },
});

/**
 * Strictly read-only public query returning the complete W3C PROV graph for the
 * canonical PyLedger showcase workspace (REQ-001, REQ-002).
 */
export const getShowcaseGraph = query({
  args: {},
  handler: async (ctx) => {
    const workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_slug", (q) => q.eq("slug", PYLEDGER_SHOWCASE_SLUG))
      .unique();

    if (!workspace || !workspace.isPublicShowcase) {
      return null;
    }

    const [entities, activities, agents, relations] = await Promise.all([
      ctx.db
        .query("provEntities")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
        .collect(),
      ctx.db
        .query("provActivities")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
        .collect(),
      ctx.db
        .query("provAgents")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
        .collect(),
      ctx.db
        .query("provRelations")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
        .collect(),
    ]);

    return {
      workspace: {
        _id: workspace._id,
        slug: workspace.slug,
        name: workspace.name,
        description: workspace.description ?? "",
        updatedAt: workspace.updatedAt,
      },
      entities,
      activities,
      agents,
      relations,
      summary: {
        entities: entities.length,
        activities: activities.length,
        agents: agents.length,
        relations: relations.length,
      },
    };
  },
});
