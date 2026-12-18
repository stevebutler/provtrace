export type AuthMode = "allowlist" | "open";

export const MAX_FEEDBACK_LENGTH = 2000;
export const DEFAULT_LOCAL_ORIGIN = "http://localhost:5173";

export function parseEmailList(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

export function parseAuthMode(raw: string | undefined): AuthMode {
  return raw?.trim().toLowerCase() === "open" ? "open" : "allowlist";
}

export function isAdminEmail(
  email: string | undefined,
  emailVerified: boolean,
  adminEmailsRaw: string | undefined,
): boolean {
  if (!email || !emailVerified) return false;
  return parseEmailList(adminEmailsRaw).has(email.trim().toLowerCase());
}

/** Evaluates AUTH_MODE ("allowlist" | "open") using a verified OAuth email. */
export function canSignIn(
  profile: { email?: string; emailVerified: boolean },
  config: { authMode?: string; adminEmails?: string; allowedEmails?: string },
): { allowed: boolean; reason?: string } {
  const mode = parseAuthMode(config.authMode);
  if (mode === "open") {
    return { allowed: true };
  }

  if (!profile.email || !profile.emailVerified) {
    return {
      allowed: false,
      reason: "A verified email address is required while sign-in is allowlist-only.",
    };
  }

  const normalized = profile.email.trim().toLowerCase();
  const admins = parseEmailList(config.adminEmails);
  const allowed = parseEmailList(config.allowedEmails);

  if (admins.has(normalized) || allowed.has(normalized)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: "This email is not on the allowlist yet.",
  };
}

/** Normalizes SITE_URL (which may include a GitHub Pages subpath) to an OAuth redirect origin. */
export function resolveAllowedOrigins(siteUrl: string | undefined): string[] {
  if (!siteUrl || siteUrl.trim() === "") {
    return [DEFAULT_LOCAL_ORIGIN];
  }
  try {
    const parsed = new URL(siteUrl.trim());
    return [parsed.origin];
  } catch {
    return [DEFAULT_LOCAL_ORIGIN];
  }
}

export function validateFeedbackMessage(
  rawMessage: string,
): { ok: true; message: string } | { ok: false; error: string } {
  const message = rawMessage.trim();
  if (message.length === 0) {
    return { ok: false, error: "Feedback message cannot be empty." };
  }
  if (message.length > MAX_FEEDBACK_LENGTH) {
    return {
      ok: false,
      error: `Feedback message must be at most ${MAX_FEEDBACK_LENGTH} characters.`,
    };
  }
  return { ok: true, message };
}
