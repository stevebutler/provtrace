---
name: "ProvTrace — Calm Schematic Light"
description: "Airy, technical-notebook light-mode design system for W3C PROV software provenance and risk-based governance, inspired by iximiuz Labs schematic diagrams."
---

## Overview

ProvTrace is a W3C PROV software provenance and risk-based governance web application for pharmaceutical and regulated SaaS engineering, QA, and release auditors, also shared publicly as a read-only interactive showcase. Because most visitors will be new to the PROV data model, the interface should feel calm and legible on the first visit.

The visual direction draws from **iximiuz Labs technical challenge diagrams**: an airy, warm paper-white light-mode canvas (`#FFF8F2` / `#FFFFFF`), crisp flat 2D schematic clarity, generous whitespace, and restrained warm hairline borders instead of heavy shadows or dark-mode neon. Every color, shape, and edge carries clear semantic meaning without visual clutter.

### Browser Tab Icon / Favicon Mark Concept (PT)

The **ProvTrace (`PT`)** favicon mark is a crisp 32x32 geometric monogram built from a rounded square technical-notebook badge (`#2F6A4F` warm sage fill, `6px` radius) housing an interlocking `P` and `T` whose crossbar doubles as a directed provenance edge (a small hollow node circle on the left connected by a horizontal vector line to the `T` stem on the right). At `16x16` browser-tab scale, the soft mint-white (`#E6FFEE`) geometry against warm sage remains crisp and immediately recognizable as a provenance graph tool.

## Colors

The system is **light-mode-first**, structured cleanly with `light:` and `dark:` semantic surface/text groups so an optional dark mode can be added later without refactoring components.

- **Primary & Warm Neutral Surfaces:** Muted warm sage (`#2F6A4F` with `#E6FFEE` text) anchors primary actions and active states with comfortable, lower-contrast legibility, paired with warm parchment-tinted paper surfaces (`#FFF8F2` ground, `#FFFFFF` cards, `#FCF2E6` / `#F7ECDE` containers) and warm charcoal-umber ink (`#383226`).
- **W3C PROV Node Types:** Three distinct, calm pastel-tinted schematic node families:
  - **Entity** (artifacts, commits, PRs, releases, requirements): Cobalt-sky (`#0369A1` stroke/text on `#F0F9FF` fill).
  - **Activity** (reviews, builds, checks, deployments): Calm teal (`#0F766E` stroke/text on `#F0FDFA` fill).
  - **Agent** (engineers, auditors, AI assistants): Structured violet (`#6D28D9` stroke/text on `#F5F3FF` fill).
- **Unified W3C PROV Relation Colors:** Each of the 8 W3C PROV relation types (`used`, `wasGeneratedBy`, `wasDerivedFrom`, `wasInvalidatedBy`, `wasAssociatedWith`, `wasAttributedTo`, `actedOnBehalfOf`, `hadMember`) uses one exact hex value for both graph edges/labels and inspector relation badges so users can visually trace relationships 1:1.

```yaml
colors:
  # W3C PROV Node Type Semantic Tokens (mode-agnostic)
  prov-entity: "#0369A1"
  prov-entity-surface: "#F0F9FF"
  prov-entity-border: "#7DD3FC"
  on-prov-entity: "#D8E2E7"

  prov-activity: "#0F766E"
  prov-activity-surface: "#F0FDFA"
  prov-activity-border: "#5EEAD4"
  on-prov-activity: "#E4EBEA"

  prov-agent: "#6D28D9"
  prov-agent-surface: "#F5F3FF"
  prov-agent-border: "#C4B5FD"
  on-prov-agent: "#D5C9E6"

  # W3C PROV Relation Tokens (shared 1:1 between graph edges and inspector pills)
  rel-used: "#0F766E"
  rel-used-surface: "#F0FDFA"
  rel-was-generated-by: "#0369A1"
  rel-was-generated-by-surface: "#F0F9FF"
  rel-was-derived-from: "#1D4ED8"
  rel-was-derived-from-surface: "#EFF6FF"
  rel-was-invalidated-by: "#B91C1C"
  rel-was-invalidated-by-surface: "#FEF2F2"
  rel-was-associated-with: "#0F766E"
  rel-was-associated-with-surface: "#F0FDFA"
  rel-was-attributed-to: "#0369A1"
  rel-was-attributed-to-surface: "#F0F9FF"
  rel-acted-on-behalf-of: "#A21CAF"
  rel-acted-on-behalf-of-surface: "#FDF4FF"
  rel-had-member: "#334155"
  rel-had-member-surface: "#F1F5F9"

  # Governance Finding & Verification Tokens
  finding-high: "#B91C1C"
  finding-high-surface: "#FEF2F2"
  on-finding-high: "#F6F2EF"
  status-pass: "#047857"
  status-pass-surface: "#ECFDF5"
  on-status-pass: "#E2EBE8"

  light:
    primary: "#2F6A4F"
    on-primary: "#E6FFEE"
    primary-container: "#B2F0CE"
    on-primary-container: "#205C42"
    secondary: "#7D563F"
    on-secondary: "#FFF7F5"
    secondary-container: "#FFDBC8"
    on-secondary-container: "#6E4933"
    tertiary: "#695975"
    on-tertiary: "#FFF6FE"
    tertiary-container: "#E8D2F5"
    on-tertiary-container: "#564662"
    error: "#A83836"
    on-error: "#FFF7F6"
    error-container: "#FA746F"
    on-error-container: "#6E0A12"
    background: "#FFF8F2"
    on-background: "#383226"
    surface: "#FFF8F2"
    surface-dim: "#E4D8C8"
    surface-bright: "#FFF8F2"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FCF2E6"
    surface-container: "#F7ECDE"
    surface-container-high: "#F2E7D8"
    surface-container-highest: "#EDE1D0"
    on-surface: "#383226"
    surface-variant: "#EDE1D0"
    on-surface-variant: "#665E51"
    outline: "#83796B"
    outline-variant: "#BBB0A1"
    inverse-surface: "#110E08"
    inverse-on-surface: "#A39C93"
    inverse-primary: "#C0FFDC"

  dark:
    primary: "#A3D1B7"
    on-primary: "#1D4834"
    primary-container: "#305B46"
    on-primary-container: "#BFEED3"
    secondary: "#EEBC9F"
    on-secondary: "#5A3823"
    secondary-container: "#54341F"
    on-secondary-container: "#E6B599"
    tertiary: "#F5E1FF"
    on-tertiary: "#5F4F6B"
    tertiary-container: "#E8D2F5"
    on-tertiary-container: "#564662"
    error: "#FA746F"
    on-error: "#490006"
    error-container: "#871F21"
    on-error-container: "#FF9993"
    background: "#110E08"
    on-background: "#F0E4D3"
    surface: "#110E08"
    surface-dim: "#110E08"
    surface-bright: "#322B20"
    surface-container-lowest: "#000000"
    surface-container-low: "#17130C"
    surface-container: "#1E1911"
    surface-container-high: "#241F16"
    surface-container-highest: "#2B251A"
    on-surface: "#F0E4D3"
    surface-variant: "#2B251A"
    on-surface-variant: "#B4AA9A"
    outline: "#7D7466"
    outline-variant: "#4E473B"
    inverse-surface: "#FFF8F2"
    inverse-on-surface: "#59544D"
    inverse-primary: "#3D6852"
```

## Typography

A **strict 4-size typographic scale** (`24px`, `18px`, `15px`, `13px`) ensures comfortable, scannable reading for first-time auditors and engineers with zero tiny micro-text. **Afacad Flux** gives headings crisp geometric clarity, **Commissioner** provides an open, high-legibility humanist body, and **Source Code Pro** renders commit SHAs, rule codes, and W3C PROV identifiers with `tabular-nums`.

```yaml
typography:
  headline-md:
    fontFamily: "Afacad Flux"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  title-md:
    fontFamily: "Afacad Flux"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-md:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.1px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop web screens target `1440x900` frames with a **12-column fluid workspace** and generous `8px`-grid spacing. The graph canvas maximizes horizontal span for left-to-right orthogonal routing, while the rule builder uses a flat, left-aligned vertical flow with minimal indentation.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Following the flat 2D schematic aesthetic of technical notebooks, hierarchy is conveyed through **tonal surface steps** (`surface` -> `surface-container-lowest` `#FFFFFF` cards) and **1px hairline borders** (`outline-variant`), rather than heavy drop shadows. Only floating controls (such as zoom/fit controls over the diagram canvas) use a subtle, crisp border + minimal shadow.

## Shapes

Clean, approachable corners (`8px` default for cards and graph nodes, `6px` for buttons and inputs, `9999px` pill badges for relation tags and status indicators) keep the schematic aesthetic friendly without feeling toy-like.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and understated—hovering a graph node or switching a rule toggle responds within `120ms` using `ease-out` on color, opacity, and transform only.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  panel-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is plain-spoken, calm, and transparent—written for QA leads and release auditors who did not build the tool. Use sentence case for descriptions, title case for navigation tabs and rule names, and concrete identifiers (`PR #12`, `GOV-004`, `v1.1.0-rc1`) with `tabular-nums`. Avoid jargon-heavy marketing buzzwords.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
