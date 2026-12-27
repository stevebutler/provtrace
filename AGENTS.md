# AGENTS.md — ProvTrace Development Contract

This file defines the working agreement between the human maintainer and AI coding agents contributing to ProvTrace.

## 1. Human–AI Workflow (Level 2: Branch-per-Slice PRs + Independent Critic)

- **Never commit or push directly to `main`.** All changes happen on short-lived feature branches (`feat/<slug>`, `fix/<slug>`, `docs/<slug>`).
- **Keep PRs small and reviewable.** Target under ~400 changed lines of handwritten code per PR; split larger milestones into vertical slices.
- **Concise, present-tense code comments:** Keep code comments brief and describe current behavior only—avoid forward-looking roadmap or PR references that duplicate or drift from docs and GitHub issues.
- **Human-owned GitHub Issues:** The human maintainer authors and files GitHub Issues defining scope and invariants. Agents do not create issues unprompted; agents reference `#N` in commits/PRs and close them with `Closes #N`.
- **Spec-first traceability (Dogfooding):**
  - Core product requirements live in `docs/requirements.adoc` as `[[REQ-NNN]]` sections.
  - Every PR and commit message MUST reference the implementing `REQ-NNN` code(s) and/or GitHub Issue (`#N`).
  - Update `docs/requirements.adoc` in the same PR whenever behavior or data contracts change.
- **Explicit AI provenance (commits & PRs):**
  - Agent-authored commits MUST include the trailer `Assisted-by: Google Antigravity`.
  - Agent-opened PRs MUST apply the `ai-authored` label, include an **AI Involvement & Verification** section (with exact verification commands run), and end with a machine-parseable provenance footer (`ProvTrace-Origin: agent:ai:antigravity` and `ProvTrace-Delegated-By: stevebutler` on separate plain lines).
  - The human owner reviews, approves, and merges every PR into `main`.
- **Independent Critic pass before PR hand-off:** Before opening or updating a PR for human review, run a separate read-only Critic subagent with fresh context over `git diff main...HEAD` against a 4-point rubric: (1) spec fidelity against `docs/requirements.adoc` and the linked Issue, (2) Convex authz/security guardrails (`convex-authz`), (3) code hygiene (brief present-tense comments, focused diff, no dead code), and (4) test coverage (happy + boundary/negative cases). Fix findings first and include a **Critic Review Summary** in the PR description under **AI Involvement & Verification**.

## 2. Architecture & Hosting Invariants

- **Frontend:** React + Vite + TypeScript + Tailwind CSS + React Flow (`@xyflow/react`) + ELK (`elkjs`), deployed statically to GitHub Pages.
  - Keep Vite `base` configurable via `VITE_BASE_PATH` (defaulting to `/`) so local dev and GitHub Pages subpaths (`/<repo>/`) both work cleanly.
  - Use hash or tab-based client navigation—never rely on server-side path rewrites.
  - Never commit secrets or OAuth client secrets to frontend code or `.env` files.
- **Backend:** Convex (`convex/`) with `@convex-dev/auth` (GitHub OAuth).
  - Keep the declarative governance rule evaluator pure and deterministic in TypeScript (`convex/lib/ruleEngine.ts`) so it executes both reactively inside Convex queries and offline under Vitest unit tests.

## 3. Convex Security & Data Guardrails

- **Never trust the client.** Every Convex `mutation` (and any non-public `query`) MUST check `getAuthUserId(ctx)`.
- **Public showcase protection:** The canonical PyLedger showcase workspace (`isPublicShowcase: true`) is strictly **read-only** for anonymous and regular signed-in users. Only admin users (`ADMIN_EMAILS`) may modify or re-seed it.
- **User isolation & caps:** User-created data (such as private sandboxes) MUST enforce `doc.ownerId === userId`, validate maximum string/item sizes, and apply `@convex-dev/rate-limiter`.
- **Auth mode switch:** Support `AUTH_MODE` (`"allowlist"` | `"open"`) so the owner can launch privately and open self-signup via Convex Dashboard environment variables without code changes.

## 4. Mandatory Verification Gate Before Marking a PR Ready

Before opening or updating a PR for human review, the agent MUST run and report results for:

1. `npm run typecheck`
2. `npm test`
3. `npm run build`
4. `npm run test:e2e` (required whenever UI, graph, routing, or `docs/how-to/` files change)

## 5. Browser Verification, Bug Reproduction & Executable Docs

- **Bug reproduction → regression test:** Reproduce UI bugs in a real browser (Playwright or interactive browser inspection) before fixing, and commit a permanent Playwright regression test under `e2e/`.
- **Feature demo walkthroughs:** Run `npm run docs:screenshots` to generate fixed-viewport (`1280×800`) PNG captures under gitignored `demo-artifacts/`, or download the `walkthrough-demos` CI workflow artifact. Never commit binary screenshots to Git.
- **Executable AsciiDoc how-to docs:** Each guide in `docs/how-to/*.adoc` (no inline binary images) pairs with a spec in `e2e/walkthroughs/` that executes every documented step verbatim in `npm run test:e2e`. Update the guide and spec together whenever UI labels or flows change.
- **Subpath portability:** Keep all `e2e/` navigations relative (`./`, `./#/graph`) and avoid asserting offline-only showcase labels so `PLAYWRIGHT_BASE_URL` runs work against local dev and GitHub Pages (`/provtrace/`).

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
