# Velageist — Codegeist 2026 (Atlassian Forge Context & Ship Engine)

> **Build with context. Ship with confidence.**
> Velageist is a cross-product **Atlassian Forge** application (**Jira + Confluence + Rovo MCP + Rovo Agent**) that audits engineering context readiness, enriches missing specs, orchestrates local isolated coding-agent worktrees, auto-transitions Jira workflow states, and enforces a **Ship Confidence Verification Gate** before code is reviewed.

## Repositories & Live Production Deployment

- **Forge App & Open Skill Repo (100% original Codegeist 2026 code):** https://github.com/wenn-id/velageist-forge
- **Velageist Desktop Client Repo (MIT fork of `gnoviawan/troupe`):** https://github.com/wenn-id/velageist-client (branch `feat/velageist-codegeist`)
- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Deployed Environments:** `production` (v3.0.0) on `https://velageist.atlassian.net` (**Jira + Confluence**)
- **One-Click Jira Installation Link (Production, Judges & Testers):** [Install Velageist on Jira](https://developer.atlassian.com/console/install/1a672820-e143-4725-82a6-b66ebc07ad91?signature=AYABeImuaQkaTHqho6ikXGMHeF4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBrySwCnPJwXGw7ZGb4ITq%2FAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEDMJvNJs6SxkItrIQIBEIA7RXrPlFATNc8lX5g%2BbLDXuvS%2BS2J6Md2jqy01nyGx6%2F7wjmEu1yPd%2BDurZrLDH6dX%2B%2FVWTvg0ilu%2FfBcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEAHx0ezuMu35toTVpYu0UyAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMmucubnNywFgJW1zsAgEQgDt4fcLAqfZx8Zi0RRKJqL0HD7Q1%2BvNPUjCQll4pNZ81AM%2FDHJe%2Fcsg6EWRnhzBhFpuMGv%2F9Tf5%2F6aSGsgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQ6cwHVQM5LRoe4%2BhgqpbxwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw5xLaiCg9lv2ZMqRoCARCAO2Vzr96UHHD1eTTBSKvxXmobnHraPmynlM7L2Yn4g3sPeRbnI7cPUOwugnuQTzbQmo5ML%2FXwFBj6gNTSAgAAAAAMAAAQAAAAAAAAAAAAAAAAALGWhOuPUVD3SwmYvRrFwNz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLfJJKrcD8h1OqH897SBU7r5rhG5wYsqCwpUGYiVPtpWjBndLNt5dCguNS6F2RUwO5lPiUbN0BPj3PF%2BT0F3m8mEBA%3D&product=jira)
- **Production Forge Web Trigger Bridge URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rIwoeE0Lei1Z3_2c_22JCpM8tRM` *(protected by encrypted `@forge/kvs` workspace token)*

## Core Forge v3.0 Capabilities (100% Original)

1. **Cross-Product Context Engine (Jira + Confluence):**
   - Pulls Jira fields, linked issues, remote links, and comments, then automatically discovers matching **Confluence architecture specs & RFCs** via CQL (`search:confluence` / `read:page:confluence`).
   - Computes a **6-Dimension 0–100 Context Readiness Score** (`src/readiness.js`) with granular pass/missing diagnostics.
2. **One-Click Engineering Spec Enrichment (`enrich-issue-spec`):**
   - Appends a structured ADF **Velageist Engineering Spec** (Acceptance Criteria + Verification Plan) directly into under-specified Jira tickets from the Issue Panel, Mission Control, Rovo Agent, or Desktop Client — lifting Readiness Scores before coding starts.
3. **Closed-Loop Jira Workflow Auto-Transitions & Ship Confidence Gate:**
   - Automatically moves Jira tickets to **In Progress** when an agent starts working in a worktree and to **In Review** when marked `pr-ready` with passing verification evidence.
   - Evaluates test verification output (`evaluateShipConfidence`) and flags **`UNVERIFIED`** warnings when an agent attempts to ship without passing test output, posting a formatted ADF **Velageist Ship Report** comment.
4. **7 Typed Atlassian MCP Tools (`rovo:mcp`) + `rovo:agent` + `SKILL.md`:**
   - `get-issue-context-bundle`, `search-project-issues`, `enrich-issue-spec`, `register-agent-session`, `post-agent-progress`, `get-team-agent-activity`, `audit-project-readiness`.
   - Paired with `rovo:agent` (*Velageist Context Coordinator*) and open-source [`skills/velageist-atlassian-bridge/SKILL.md`](skills/velageist-atlassian-bridge/SKILL.md).
5. **Rich Forge UI Kit 2 (`@forge/react`):**
   - **Jira Issue Panel (`src/frontend/index.jsx`):** Tabbed UI with `ProgressBar`, 6-check readiness breakdown, matched Confluence specs tab, Ship Confidence badges, and 1-click Spec Enrichment.
   - **Velageist Mission Control (`src/frontend/mission-control.jsx`):** Project KPI strip (Active Agents, Avg Context Readiness, Agent-Ready Tickets, **Verified Ship Rate %**), `DynamicTable` for live sessions & backlog readiness audit, and persisted **Workflow Policy** `Toggle` controls in `@forge/kvs`.

## Directory Layout

- `forge-app/src/adf.js` — ADF text extraction, Ship Report comment builder, and Engineering Spec template injector
- `forge-app/src/readiness.js` — 6-dimension Context Readiness Engine, Ship Confidence Gate, transition selector, and project analytics
- `forge-app/src/confluence-client.js` — Cross-product Confluence CQL spec auto-discovery with graceful fallback
- `forge-app/src/jira-client.js` — Jira Cloud REST API v3 client (`search/jql`, transitions, remote links, ADF comments/updates)
- `forge-app/src/index.js` — Forge resolvers, 7 `rovo:mcp` / `rovo:agent` handlers, `@forge/kvs` policy & encrypted token store, and `webtrigger` bridge
- `forge-app/src/frontend/index.jsx` & `mission-control.jsx` — Forge UI Kit 2 (`@forge/react`) Issue Panel & Mission Control
- `forge-app/test/forge-logic.test.mjs` — Real-module Node unit test suite (8 tests across 2 suites)
- `skills/velageist-atlassian-bridge/SKILL.md` — Open-source Agent Skill for external MCP/ACP coding agents
- `CODEGEIST_SUBMISSION.md` — Devpost copy & 4-minute demo video script

## Attribution & Originality

All Atlassian Forge modules (`forge-app/`), cross-product Jira/Confluence logic, Context Readiness & Ship Confidence engines, 7 `rovo:mcp` tools, Rovo Agent definitions, and `SKILL.md` are **100% newly authored for Codegeist 2026**. The optional local desktop companion (`wenn-id/velageist-client`) transparently builds on open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) (MIT License) with newly authored Jira Bridge & worktree handoff modules.

## Quick Verification

```bash
cd forge-app
npm install
npm test
npm run lint
```
