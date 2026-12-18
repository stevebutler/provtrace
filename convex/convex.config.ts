import authGithub from "@convex-dev/auth/components/github/convex.config.js";
import auth from "@convex-dev/auth/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    AUTH_GITHUB_CLIENT_ID: v.string(),
    AUTH_GITHUB_CLIENT_SECRET: v.string(),
    SITE_URL: v.optional(v.string()),
    AUTH_MODE: v.optional(v.string()),
    ADMIN_EMAILS: v.optional(v.string()),
    ALLOWED_EMAILS: v.optional(v.string()),
  },
});

app.use(auth);
app.use(authGithub, {
  httpPrefix: "/oauth/github",
  env: {
    CLIENT_ID: app.env.AUTH_GITHUB_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GITHUB_CLIENT_SECRET,
  },
});
app.use(rateLimiter);

export default app;
