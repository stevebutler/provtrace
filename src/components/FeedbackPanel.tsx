import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { type FormEvent, useState } from "react";
import { api } from "../../convex/_generated/api";
import { MAX_FEEDBACK_LENGTH } from "../../convex/lib/authPolicy";

type FeedbackCategory = "bug" | "idea" | "ux" | "governance";

export function FeedbackPanel() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const currentUser = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
  const myFeedback = useQuery(api.feedback.listMyFeedback, isAuthenticated ? {} : "skip");
  const adminFeedback = useQuery(
    api.feedback.listAllFeedback,
    isAuthenticated && currentUser?.isAdmin ? {} : "skip",
  );
  const submitFeedback = useMutation(api.feedback.submitFeedback);

  const [category, setCategory] = useState<FeedbackCategory>("idea");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) {
    return <p className="text-body text-ink-muted">Loading authentication state…</p>;
  }

  if (!isAuthenticated) {
    return (
      <div className="rounded-[8px] border border-outline-subtle bg-surface-low p-4">
        <p className="text-body text-ink">
          The PyLedger showcase is open for read-only browsing. Sign in with GitHub using the header
          button to submit feedback (rate-limited to 5 notes per hour).
        </p>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(null);
    setSubmitting(true);
    try {
      await submitFeedback({ category, message });
      setMessage("");
      setStatus({ kind: "ok", text: "Feedback saved. Thank you!" });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Unable to submit feedback.";
      setStatus({ kind: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-7 space-y-4"
      >
        <div className="space-y-1">
          <label htmlFor="feedback-category" className="block text-label font-medium text-ink-muted">
            Category
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
            className="w-full max-w-xs rounded-[6px] border border-outline bg-surface-card px-3 py-1.5 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <option value="idea">Idea</option>
            <option value="governance">Governance Rule</option>
            <option value="ux">UX / Visualization</option>
            <option value="bug">Bug</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="feedback-message" className="block text-label font-medium text-ink-muted">
            Message
          </label>
          <textarea
            id="feedback-message"
            required
            rows={4}
            maxLength={MAX_FEEDBACK_LENGTH}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share feedback on the provenance graph, governance model, or UX…"
            className="w-full rounded-[6px] border border-outline bg-surface-card p-3 text-body text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <div className="text-right text-label text-ink-muted font-mono tabular-nums">
            {message.length} / {MAX_FEEDBACK_LENGTH}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting || message.trim().length === 0}
            className="rounded-[6px] bg-primary px-4 py-2 text-label font-medium text-on-primary hover:opacity-90 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {submitting ? "Submitting…" : "Submit Feedback"}
          </button>
          {status && (
            <span
              role="alert"
              className={`text-label font-medium ${
                status.kind === "ok" ? "text-status-pass" : "text-finding-high"
              }`}
            >
              {status.text}
            </span>
          )}
        </div>
      </form>

      <div className="lg:col-span-5 space-y-5">
        <div className="space-y-2.5">
          <h3 className="font-headline text-title font-semibold text-ink">
            Your Submitted Feedback
          </h3>
          {myFeedback && myFeedback.length > 0 ? (
            <ul className="space-y-2.5">
              {myFeedback.map((item) => (
                <li
                  key={item._id}
                  className="rounded-[8px] border border-outline-subtle bg-surface-low p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-prov-entity-border bg-prov-entity-surface px-2 py-0.5 font-mono text-label uppercase text-prov-entity">
                      {item.category}
                    </span>
                    <span className="text-label text-ink-muted tabular-nums">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-body text-ink whitespace-pre-wrap">{item.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-label text-ink-muted">No feedback submitted yet.</p>
          )}
        </div>

        {currentUser?.isAdmin && (
          <div className="space-y-2.5 pt-4 border-t border-outline-subtle">
            <h3 className="font-headline text-title font-semibold text-ink">
              Admin Feedback Inbox
            </h3>
            {adminFeedback && adminFeedback.length > 0 ? (
              <ul className="space-y-2.5">
                {adminFeedback.map((item) => (
                  <li
                    key={item._id}
                    className="rounded-[8px] border border-outline-subtle bg-surface-low p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5 text-label text-ink-muted">
                        <strong className="text-ink">@{item.githubLogin}</strong>
                        {item.userEmail ? ` (${item.userEmail})` : ""}
                        <span className="rounded-full border border-prov-entity-border bg-prov-entity-surface px-2 py-0.5 font-mono text-label uppercase text-prov-entity">
                          {item.category}
                        </span>
                      </span>
                      <span className="text-label text-ink-muted tabular-nums">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-body text-ink whitespace-pre-wrap">{item.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-label text-ink-muted">Inbox is empty.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
