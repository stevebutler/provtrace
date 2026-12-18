import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { env, mutation, query } from "./_generated/server";
import { isAdminEmail, validateFeedbackMessage } from "./lib/authPolicy";

const rateLimiter = new RateLimiter(components.rateLimiter, {
  submitFeedback: { kind: "fixed window", rate: 5, period: HOUR },
});

const feedbackCategoryValidator = v.union(
  v.literal("bug"),
  v.literal("idea"),
  v.literal("ux"),
  v.literal("governance"),
);

/** Submits rate-limited, bounded feedback for the authenticated caller (REQ-005). */
export const submitFeedback = mutation({
  args: {
    category: feedbackCategoryValidator,
    message: v.string(),
    workspaceId: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError("Sign in to submit feedback.");
    }
    const user = await ctx.db.get("users", userId);
    if (user === null) {
      throw new ConvexError("Authenticated user profile not found.");
    }

    const validated = validateFeedbackMessage(args.message);
    if (!validated.ok) {
      throw new ConvexError(validated.error);
    }

    if (args.workspaceId !== undefined) {
      const workspace = await ctx.db.get("workspaces", args.workspaceId);
      if (
        workspace === null ||
        (!workspace.isPublicShowcase && workspace.ownerId !== userId)
      ) {
        throw new ConvexError("Workspace not accessible.");
      }
    }

    await rateLimiter.limit(ctx, "submitFeedback", { key: userId, throws: true });

    const createdAt = new Date().toISOString();
    const feedbackId = await ctx.db.insert("feedback", {
      userId,
      userEmail: user.email,
      githubLogin: user.githubLogin,
      workspaceId: args.workspaceId,
      category: args.category,
      message: validated.message,
      createdAt,
    });

    return { feedbackId, createdAt };
  },
});

/** Lists recent feedback submitted by the authenticated caller only (REQ-005). */
export const listMyFeedback = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }
    return await ctx.db
      .query("feedback")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
  },
});

/** Lists recent feedback across all users for ADMIN_EMAILS callers only (REQ-005). */
export const listAllFeedback = query({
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
    return await ctx.db
      .query("feedback")
      .withIndex("by_created")
      .order("desc")
      .take(100);
  },
});
