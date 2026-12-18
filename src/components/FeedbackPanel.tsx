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
    return <p className="text-sm text-slate-400">Loading authentication state…</p>;
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-slate-300">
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
    <div className="space-y-6">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 max-w-2xl">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="feedback-category" className="text-xs font-medium text-slate-300">
            Category
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100"
          >
            <option value="idea">Idea</option>
            <option value="governance">Governance Rule</option>
            <option value="ux">UX / Visualization</option>
            <option value="bug">Bug</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="feedback-message" className="block text-xs font-medium text-slate-300">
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
            className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <div className="text-right text-xs text-slate-400">
            {message.length} / {MAX_FEEDBACK_LENGTH}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={submitting || message.trim().length === 0}
            className="rounded-md bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Submitting…" : "Submit Feedback"}
          </button>
          {status && (
            <span
              role="alert"
              className={`text-xs ${status.kind === "ok" ? "text-emerald-400" : "text-rose-400"}`}
            >
              {status.text}
            </span>
          )}
        </div>
      </form>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Your Submitted Feedback</h3>
        {myFeedback && myFeedback.length > 0 ? (
          <ul className="space-y-2">
            {myFeedback.map((item) => (
              <li
                key={item._id}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between text-slate-400">
                  <span className="uppercase font-mono text-sky-400">{item.category}</span>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-slate-200 whitespace-pre-wrap">{item.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">No feedback submitted yet.</p>
        )}
      </div>

      {currentUser?.isAdmin && (
        <div className="space-y-2 pt-4 border-t border-slate-800">
          <h3 className="text-sm font-semibold text-sky-300">Admin Feedback Inbox</h3>
          {adminFeedback && adminFeedback.length > 0 ? (
            <ul className="space-y-2">
              {adminFeedback.map((item) => (
                <li
                  key={item._id}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400">
                    <span>
                      <strong className="text-slate-200">@{item.githubLogin}</strong>
                      {item.userEmail ? ` (${item.userEmail})` : ""} ·{" "}
                      <span className="uppercase font-mono text-sky-400">{item.category}</span>
                    </span>
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-200 whitespace-pre-wrap">{item.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">Inbox is empty.</p>
          )}
        </div>
      )}
    </div>
  );
}
