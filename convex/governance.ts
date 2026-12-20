import { query } from "./_generated/server";
import { PYLEDGER_SHOWCASE_SLUG } from "./lib/pyledgerSeed";
import { evaluateGovernanceRules } from "./lib/ruleEngine";

/** Read-only reactive governance evaluation for the canonical public showcase (REQ-003, REQ-007). */
export const evaluateShowcase = query({
  args: {},
  handler: async (ctx) => {
    const workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_slug", (q) => q.eq("slug", PYLEDGER_SHOWCASE_SLUG))
      .unique();

    if (!workspace || !workspace.isPublicShowcase) {
      return null;
    }

    const [entities, activities, agents, relations, rules] = await Promise.all([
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
      ctx.db
        .query("governanceRules")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
        .collect(),
    ]);

    const evaluation = evaluateGovernanceRules(
      { entities, activities, agents, relations },
      rules,
    );

    const publicRules = rules.map((rule) => ({
      _id: rule._id,
      workspaceId: rule.workspaceId,
      code: rule.code,
      name: rule.name,
      category: rule.category,
      description: rule.description,
      severity: rule.severity,
      status: rule.status,
      version: rule.version,
      target: rule.target,
      where: rule.where,
      matchMode: rule.matchMode,
      must: rule.must,
      updatedAt: rule.updatedAt,
    }));

    return {
      workspace: {
        _id: workspace._id,
        slug: workspace.slug,
        name: workspace.name,
        updatedAt: workspace.updatedAt,
      },
      rules: publicRules,
      ...evaluation,
    };
  },
});
