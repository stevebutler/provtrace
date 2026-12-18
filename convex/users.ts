import { vGithubProfile } from "@convex-dev/auth/methods/github/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { env, internalMutation, query } from "./_generated/server";
import { canSignIn, isAdminEmail } from "./lib/authPolicy";

const githubMethodValidator = v.union(
  v.object({
    name: v.literal("github"),
    profile: vGithubProfile,
  }),
);

/** Creates a user row on first GitHub OAuth sign-in after enforcing AUTH_MODE (REQ-004). */
export const createUser = internalMutation({
  args: { method: githubMethodValidator },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const { profile } = args.method;
    const access = canSignIn(profile, {
      authMode: env.AUTH_MODE,
      adminEmails: env.ADMIN_EMAILS,
      allowedEmails: env.ALLOWED_EMAILS,
    });
    if (!access.allowed) {
      throw new ConvexError(access.reason ?? "Sign-in is restricted.");
    }

    const now = new Date().toISOString();
    return await ctx.db.insert("users", {
      githubLogin: profile.login,
      name: profile.name,
      email: profile.email,
      emailVerified: profile.emailVerified,
      avatarUrl: profile.avatarUrl,
      createdAt: now,
      lastSignedInAt: now,
    });
  },
});

/** Re-checks AUTH_MODE and refreshes stored profile fields on each GitHub sign-in (REQ-004). */
export const onSignIn = internalMutation({
  args: {
    method: githubMethodValidator,
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { profile } = args.method;
    const access = canSignIn(profile, {
      authMode: env.AUTH_MODE,
      adminEmails: env.ADMIN_EMAILS,
      allowedEmails: env.ALLOWED_EMAILS,
    });
    if (!access.allowed) {
      throw new ConvexError(access.reason ?? "Sign-in is restricted.");
    }

    const existing = await ctx.db.get("users", args.userId);
    if (existing !== null) {
      await ctx.db.patch("users", args.userId, {
        githubLogin: profile.login,
        name: profile.name,
        email: profile.email,
        emailVerified: profile.emailVerified,
        avatarUrl: profile.avatarUrl,
        lastSignedInAt: new Date().toISOString(),
      });
    }
    return null;
  },
});

/** Returns the signed-in user's profile and admin flag, or null when signed out (REQ-004). */
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return null;
    }
    const user = await ctx.db.get("users", userId);
    if (user === null) {
      return null;
    }
    return {
      id: user._id,
      githubLogin: user.githubLogin,
      name: user.name ?? user.githubLogin,
      email: user.email ?? null,
      avatarUrl: user.avatarUrl ?? null,
      isAdmin: isAdminEmail(user.email, user.emailVerified, env.ADMIN_EMAILS),
    };
  },
});
