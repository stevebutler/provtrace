import {
  useOauth,
  useSignInWithGithub,
} from "@convex-dev/auth/methods/github/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";

function formatFlowError(error: NonNullable<ReturnType<typeof useOauth>["flowError"]>): string {
  switch (error.error) {
    case "ACCESS_DENIED":
      return "GitHub sign-in was cancelled.";
    case "EXPIRED":
      return "Sign-in session expired. Please try again.";
    case "INVALID_FLOW":
      return "Sign-in could not be completed here. Please try again.";
    case "OTHER_ERROR":
      return "Sign-in failed (account may not be on the allowlist yet).";
    default: {
      const exhaustive: never = error;
      return `Sign-in error: ${JSON.stringify(exhaustive)}`;
    }
  }
}

export function AuthControls() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const { signIn } = useSignInWithGithub(api.auth);
  const { flowError } = useOauth();
  const currentUser = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
  const [startError, setStartError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSignIn = async () => {
    setStartError(null);
    setPending(true);
    try {
      const result = await signIn();
      if (result.status === "redirect") return;
      switch (result.userError.error) {
        case "OTHER_ERROR":
          setStartError("Could not start GitHub sign-in. Please try again.");
          return;
        default: {
          const exhaustive: never = result.userError.error;
          setStartError(`Sign-in error: ${String(exhaustive)}`);
        }
      }
    } finally {
      setPending(false);
    }
  };

  const errorText = startError ?? (flowError ? formatFlowError(flowError) : null);

  if (isLoading) {
    return <span className="text-label text-ink-muted">Checking session…</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-label font-medium text-ink-muted">
          Public Showcase · Read-Only
        </span>

        {isAuthenticated ? (
          <div className="flex items-center gap-2">
            <span className="text-label font-medium text-ink">
              @{currentUser?.githubLogin ?? "user"}
            </span>
            {currentUser?.isAdmin && (
              <span className="text-label font-medium px-2.5 py-0.5 rounded-full border border-primary/30 bg-primary-container text-on-primary-container">
                Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-label font-medium px-3 py-1.5 rounded-[6px] border border-outline bg-surface-card text-ink hover:bg-surface-low transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => void handleSignIn()}
            className="inline-flex items-center gap-2 text-label font-medium px-4 py-2 rounded-[6px] bg-primary text-on-primary hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {pending ? "Redirecting…" : "Sign in with GitHub"}
          </button>
        )}
      </div>

      {errorText && (
        <p role="alert" className="text-label font-medium text-error">
          {errorText}
        </p>
      )}
    </div>
  );
}
