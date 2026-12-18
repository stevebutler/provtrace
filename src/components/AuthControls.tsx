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
    return <span className="text-xs text-slate-400">Checking session…</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-medium">
          Public Showcase · Read-Only
        </span>

        {isAuthenticated ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-200 font-medium">
              @{currentUser?.githubLogin ?? "user"}
            </span>
            {currentUser?.isAdmin && (
              <span className="text-xs px-2 py-0.5 rounded-full border border-sky-500/40 bg-sky-500/15 text-sky-300 font-medium">
                Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-xs px-2.5 py-1 rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => void handleSignIn()}
            className="text-xs px-3 py-1 rounded-md bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
          >
            {pending ? "Redirecting…" : "Sign in with GitHub"}
          </button>
        )}
      </div>

      {errorText && (
        <p role="alert" className="text-xs text-rose-400">
          {errorText}
        </p>
      )}
    </div>
  );
}
