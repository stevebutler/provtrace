# ProvTrace

An interactive, multi-user software provenance and risk-based governance platform built on **W3C PROV**, **Convex**, **React + Vite + Tailwind**, and **React Flow**.

ProvTrace connects planning, implementation, formal verification, QA approvals, AI-agent delegations (`prov:actedOnBehalfOf`), and deployments into one inspectable provenance graph—turning exhausting manual release-gate audits into explainable, live governance policies.

## Architecture

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + React Flow (`@xyflow/react`) + ELK (`elkjs`), deployed statically to GitHub Pages.
- **Backend:** Convex reactive document database + `@convex-dev/auth` (GitHub OAuth) + deterministic TypeScript governance rule engine.
- **Specification & Workflow:**
  - Product requirements (dogfooded with `REQ-NNN` traceability): [`docs/requirements.adoc`](docs/requirements.adoc)
  - Human–AI PR workflow & security guardrails: [`AGENTS.md`](AGENTS.md)

## Quick Start

```bash
npm install
npm run dev
```

## Verification Gate

Every pull request must pass:

```bash
npm run typecheck
npm test
npm run build
```

## License

Apache-2.0
