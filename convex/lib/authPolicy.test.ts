import { describe, expect, it } from "vitest";
import {
  canSignIn,
  DEFAULT_LOCAL_ORIGIN,
  isAdminEmail,
  MAX_FEEDBACK_LENGTH,
  parseAuthMode,
  resolveAllowedOrigins,
  validateFeedbackMessage,
} from "./authPolicy";

describe("Convex Auth & Feedback Policy Guardrails (REQ-004, REQ-005)", () => {
  it("defaults AUTH_MODE safely to allowlist unless explicitly set to open", () => {
    expect(parseAuthMode(undefined)).toBe("allowlist");
    expect(parseAuthMode("")).toBe("allowlist");
    expect(parseAuthMode("strict")).toBe("allowlist");
    expect(parseAuthMode("OPEN")).toBe("open");
  });

  it("requires verified emails for admin privileges", () => {
    expect(isAdminEmail("Steve@Example.com", true, "steve@example.com, qa@example.com")).toBe(true);
    expect(isAdminEmail("steve@example.com", false, "steve@example.com")).toBe(false);
    expect(isAdminEmail("other@example.com", true, "steve@example.com")).toBe(false);
    expect(isAdminEmail(undefined, true, "steve@example.com")).toBe(false);
  });

  it("enforces allowlist mode while allowing self-signup in open mode", () => {
    const cfg = {
      authMode: "allowlist",
      adminEmails: "admin@acme.dev",
      allowedEmails: "reviewer@acme.dev",
    };

    expect(canSignIn({ email: "ADMIN@acme.dev", emailVerified: true }, cfg).allowed).toBe(true);
    expect(canSignIn({ email: "reviewer@acme.dev", emailVerified: true }, cfg).allowed).toBe(true);
    expect(canSignIn({ email: "reviewer@acme.dev", emailVerified: false }, cfg).allowed).toBe(
      false,
    );
    expect(canSignIn({ email: "stranger@example.com", emailVerified: true }, cfg).allowed).toBe(
      false,
    );

    expect(
      canSignIn(
        { email: "stranger@example.com", emailVerified: false },
        { ...cfg, authMode: "open" },
      ).allowed,
    ).toBe(true);
  });

  it("normalizes GitHub Pages subpath SITE_URL to an exact origin", () => {
    expect(resolveAllowedOrigins(undefined)).toEqual([DEFAULT_LOCAL_ORIGIN]);
    expect(resolveAllowedOrigins("https://stevebutler.github.io/provtrace/")).toEqual([
      "https://stevebutler.github.io",
    ]);
    expect(resolveAllowedOrigins("http://localhost:5173")).toEqual(["http://localhost:5173"]);
    expect(resolveAllowedOrigins("not-a-url")).toEqual([DEFAULT_LOCAL_ORIGIN]);
  });

  it("enforces non-empty trimmed feedback bounded to MAX_FEEDBACK_LENGTH", () => {
    expect(validateFeedbackMessage("   \n\t  ").ok).toBe(false);
    expect(validateFeedbackMessage("a".repeat(MAX_FEEDBACK_LENGTH + 1)).ok).toBe(false);

    const valid = validateFeedbackMessage("  Love the edge inspector!  ");
    expect(valid).toEqual({ ok: true, message: "Love the edge inspector!" });
  });
});
