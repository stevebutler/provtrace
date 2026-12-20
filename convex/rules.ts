import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { env, mutation, query } from "./_generated/server";
import { isAdminEmail } from "./lib/authPolicy";
import {
  ruleCheckValidator,
  ruleFilterValidator,
  ruleSeverityValidator,
  ruleStatusValidator,
  type RuleRevisionAction,
} from "./lib/provTypes";
import { PYLEDGER_SHOWCASE_SLUG } from "./lib/pyledgerSeed";
import {
  formatRevisionSummary,
  MAX_RULE_CODE_LENGTH,
  MAX_RULES_PER_WORKSPACE,
  validateChangeNote,
  validateRulePayload,
  validateWorkspaceRuleCount,
} from "./lib/ruleValidation";

const rateLimiter = new RateLimiter(components.rateLimiter, {
  mutateRule: { kind: "fixed window", rate: 30, period: HOUR },
});

const rulePayloadArgs = {
  code: v.string(),
  name: v.string(),
  category: v.string(),
  description: v.string(),
  severity: ruleSeverityValidator,
  status: ruleStatusValidator,
  target: v.string(),
  where: v.array(ruleFilterValidator),
  matchMode: v.union(v.literal("all"), v.literal("any")),
  must: v.array(ruleCheckValidator),
  changeNote: v.optional(v.string()),
};

async function requireVerifiedAdmin(ctx: MutationCtx) {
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
  return { userId, actorLogin: user.githubLogin };
}

async function getCanonicalShowcaseWorkspace(ctx: MutationCtx | QueryCtx) {
  const workspace = await ctx.db
    .query("workspaces")
    .withIndex("by_slug", (q) => q.eq("slug", PYLEDGER_SHOWCASE_SLUG))
    .unique();

  if (!workspace || !workspace.isPublicShowcase) {
    return null;
  }
  return workspace;
}

async function recordRuleRevision(
  ctx: MutationCtx,
  input: {
    workspaceId: Id<"workspaces">;
    ruleCode: string;
    action: RuleRevisionAction;
    version: number;
    actorLogin: string;
    summary: string;
    now: string;
  },
) {
  const activityId = await ctx.db.insert("provActivities", {
    workspaceId: input.workspaceId,
    nodeId: "pending",
    activityType: "RuleRevision",
    label: `${input.ruleCode} v${input.version} (${input.action})`,
    source: "provtrace-rules",
    startedAt: input.now,
    endedAt: input.now,
    attributes: {
      ruleCode: input.ruleCode,
      action: input.action,
      version: input.version,
      actorLogin: input.actorLogin,
      summary: input.summary,
    },
  });
  const activityNodeId = `activity:rule-revision:${input.ruleCode}:v${input.version}:${activityId}`;
  await ctx.db.patch("provActivities", activityId, { nodeId: activityNodeId });

  await ctx.db.insert("ruleRevisions", {
    workspaceId: input.workspaceId,
    ruleCode: input.ruleCode,
    action: input.action,
    version: input.version,
    actorLogin: input.actorLogin,
    activityNodeId,
    summary: input.summary,
    createdAt: input.now,
  });
}

/** Creates a validated governance rule on the canonical showcase (Admin only, REQ-011, REQ-012). */
export const createRule = mutation({
  args: rulePayloadArgs,
  handler: async (ctx, args) => {
    const { userId, actorLogin } = await requireVerifiedAdmin(ctx);
    await rateLimiter.limit(ctx, "mutateRule", { key: userId, throws: true });

    const workspace = await getCanonicalShowcaseWorkspace(ctx);
    if (!workspace) {
      throw new ConvexError("Showcase workspace not found.");
    }

    const validated = validateRulePayload(args);
    if (!validated.ok) {
      throw new ConvexError(validated.error);
    }

    const duplicate = await ctx.db
      .query("governanceRules")
      .withIndex("by_workspace_code", (q) =>
        q.eq("workspaceId", workspace._id).eq("code", validated.value.code),
      )
      .unique();
    if (duplicate !== null) {
      throw new ConvexError(`Rule code "${validated.value.code}" already exists.`);
    }

    const existingRules = await ctx.db
      .query("governanceRules")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
      .take(MAX_RULES_PER_WORKSPACE);
    const countCheck = validateWorkspaceRuleCount(existingRules.length);
    if (!countCheck.ok) {
      throw new ConvexError(countCheck.error);
    }

    const now = new Date().toISOString();
    const { changeNote, ...ruleFields } = validated.value;
    const ruleId = await ctx.db.insert("governanceRules", {
      workspaceId: workspace._id,
      ...ruleFields,
      version: 1,
      updatedBy: userId,
      updatedAt: now,
    });

    const summary = formatRevisionSummary({
      action: "created",
      ruleCode: ruleFields.code,
      version: 1,
      detail: `${ruleFields.status}, ${ruleFields.severity} severity`,
      changeNote,
    });
    await recordRuleRevision(ctx, {
      workspaceId: workspace._id,
      ruleCode: ruleFields.code,
      action: "created",
      version: 1,
      actorLogin,
      summary,
      now,
    });

    return { ruleId, code: ruleFields.code, version: 1 };
  },
});

/** Updates a governance rule with validation and monotonic version bump (Admin only, REQ-011, REQ-012). */
export const updateRule = mutation({
  args: {
    ruleId: v.id("governanceRules"),
    ...rulePayloadArgs,
  },
  handler: async (ctx, args) => {
    const { userId, actorLogin } = await requireVerifiedAdmin(ctx);
    await rateLimiter.limit(ctx, "mutateRule", { key: userId, throws: true });

    const workspace = await getCanonicalShowcaseWorkspace(ctx);
    if (!workspace) {
      throw new ConvexError("Showcase workspace not found.");
    }

    const existing = await ctx.db.get("governanceRules", args.ruleId);
    if (!existing || existing.workspaceId !== workspace._id) {
      throw new ConvexError("Governance rule not found.");
    }

    const validated = validateRulePayload(args);
    if (!validated.ok) {
      throw new ConvexError(validated.error);
    }

    if (validated.value.code !== existing.code) {
      const duplicate = await ctx.db
        .query("governanceRules")
        .withIndex("by_workspace_code", (q) =>
          q.eq("workspaceId", workspace._id).eq("code", validated.value.code),
        )
        .unique();
      if (duplicate !== null && duplicate._id !== existing._id) {
        throw new ConvexError(`Rule code "${validated.value.code}" already exists.`);
      }
    }

    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    const { changeNote, ...ruleFields } = validated.value;

    await ctx.db.patch("governanceRules", existing._id, {
      ...ruleFields,
      version: nextVersion,
      updatedBy: userId,
      updatedAt: now,
    });

    const renameNote =
      ruleFields.code !== existing.code ? `renamed from ${existing.code}, ` : "";
    const summary = formatRevisionSummary({
      action: "updated",
      ruleCode: ruleFields.code,
      version: nextVersion,
      detail: `${renameNote}${ruleFields.status}, ${ruleFields.severity} severity`,
      changeNote,
    });
    await recordRuleRevision(ctx, {
      workspaceId: workspace._id,
      ruleCode: ruleFields.code,
      action: "updated",
      version: nextVersion,
      actorLogin,
      summary,
      now,
    });

    return { ruleId: existing._id, code: ruleFields.code, version: nextVersion };
  },
});

/** Transitions a governance rule between draft, active, and disabled (Admin only, REQ-011, REQ-012). */
export const setRuleStatus = mutation({
  args: {
    ruleId: v.id("governanceRules"),
    status: ruleStatusValidator,
    changeNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId, actorLogin } = await requireVerifiedAdmin(ctx);
    await rateLimiter.limit(ctx, "mutateRule", { key: userId, throws: true });

    const workspace = await getCanonicalShowcaseWorkspace(ctx);
    if (!workspace) {
      throw new ConvexError("Showcase workspace not found.");
    }

    const existing = await ctx.db.get("governanceRules", args.ruleId);
    if (!existing || existing.workspaceId !== workspace._id) {
      throw new ConvexError("Governance rule not found.");
    }

    if (existing.status === args.status) {
      return {
        ruleId: existing._id,
        version: existing.version,
        status: existing.status,
        changed: false,
      };
    }

    const noteRes = validateChangeNote(args.changeNote);
    if (!noteRes.ok) {
      throw new ConvexError(noteRes.error);
    }

    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    await ctx.db.patch("governanceRules", existing._id, {
      status: args.status,
      version: nextVersion,
      updatedBy: userId,
      updatedAt: now,
    });

    const summary = formatRevisionSummary({
      action: "status_changed",
      ruleCode: existing.code,
      version: nextVersion,
      detail: `${existing.status} -> ${args.status}`,
      changeNote: noteRes.value,
    });
    await recordRuleRevision(ctx, {
      workspaceId: workspace._id,
      ruleCode: existing.code,
      action: "status_changed",
      version: nextVersion,
      actorLogin,
      summary,
      now,
    });

    return {
      ruleId: existing._id,
      version: nextVersion,
      status: args.status,
      changed: true,
    };
  },
});

/** Deletes a governance rule while recording its final RuleRevision audit entry (Admin only, REQ-011, REQ-012). */
export const deleteRule = mutation({
  args: {
    ruleId: v.id("governanceRules"),
    changeNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId, actorLogin } = await requireVerifiedAdmin(ctx);
    await rateLimiter.limit(ctx, "mutateRule", { key: userId, throws: true });

    const workspace = await getCanonicalShowcaseWorkspace(ctx);
    if (!workspace) {
      throw new ConvexError("Showcase workspace not found.");
    }

    const existing = await ctx.db.get("governanceRules", args.ruleId);
    if (!existing || existing.workspaceId !== workspace._id) {
      throw new ConvexError("Governance rule not found.");
    }

    const noteRes = validateChangeNote(args.changeNote);
    if (!noteRes.ok) {
      throw new ConvexError(noteRes.error);
    }

    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    await ctx.db.delete("governanceRules", existing._id);

    const summary = formatRevisionSummary({
      action: "deleted",
      ruleCode: existing.code,
      version: nextVersion,
      changeNote: noteRes.value,
    });
    await recordRuleRevision(ctx, {
      workspaceId: workspace._id,
      ruleCode: existing.code,
      action: "deleted",
      version: nextVersion,
      actorLogin,
      summary,
      now,
    });

    return { ruleCode: existing.code, version: nextVersion };
  },
});

/** Read-only public query listing recent non-PII RuleRevision entries (REQ-012). */
export const listRuleRevisions = query({
  args: {
    ruleCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const workspace = await getCanonicalShowcaseWorkspace(ctx);
    if (!workspace) {
      return [];
    }

    const normalizedCode = args.ruleCode?.trim().toUpperCase();
    if (normalizedCode && normalizedCode.length > MAX_RULE_CODE_LENGTH) {
      return [];
    }
    const docs = normalizedCode
      ? await ctx.db
          .query("ruleRevisions")
          .withIndex("by_workspace_code", (q) =>
            q.eq("workspaceId", workspace._id).eq("ruleCode", normalizedCode),
          )
          .order("desc")
          .take(50)
      : await ctx.db
          .query("ruleRevisions")
          .withIndex("by_workspace_created", (q) => q.eq("workspaceId", workspace._id))
          .order("desc")
          .take(50);

    return docs.map((doc) => ({
      _id: doc._id,
      ruleCode: doc.ruleCode,
      action: doc.action,
      version: doc.version,
      actorLogin: doc.actorLogin,
      activityNodeId: doc.activityNodeId,
      summary: doc.summary,
      createdAt: doc.createdAt,
    }));
  },
});
