# Velageist — Codegeist 2026 Submission Pack

> Ready-to-use Devpost submission copy, live deployment details, and 4-minute demo video script.

---

## Live Deployment Snapshot

- **Forge App Name:** `Velageist`
- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Installed Jira Site:** `https://velageist.atlassian.net` (`production` v2.1.0 + `development`, Jira)
- **Production Forge Web Trigger URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rIwoeE0Lei1Z3_2c_22JCpM8tRM`
- **Shareable Install Link (Production Jira):** `https://developer.atlassian.com/console/install/1a672820-e143-4725-82a6-b66ebc07ad91?signature=AYABeImuaQkaTHqho6ikXGMHeF4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBrySwCnPJwXGw7ZGb4ITq%2FAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEDMJvNJs6SxkItrIQIBEIA7RXrPlFATNc8lX5g%2BbLDXuvS%2BS2J6Md2jqy01nyGx6%2F7wjmEu1yPd%2BDurZrLDH6dX%2B%2FVWTvg0ilu%2FfBcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEAHx0ezuMu35toTVpYu0UyAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMmucubnNywFgJW1zsAgEQgDt4fcLAqfZx8Zi0RRKJqL0HD7Q1%2BvNPUjCQll4pNZ81AM%2FDHJe%2Fcsg6EWRnhzBhFpuMGv%2F9Tf5%2F6aSGsgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQ6cwHVQM5LRoe4%2BhgqpbxwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw5xLaiCg9lv2ZMqRoCARCAO2Vzr96UHHD1eTTBSKvxXmobnHraPmynlM7L2Yn4g3sPeRbnI7cPUOwugnuQTzbQmo5ML%2FXwFBj6gNTSAgAAAAAMAAAQAAAAAAAAAAAAAAAAALGWhOuPUVD3SwmYvRrFwNz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLfJJKrcD8h1OqH897SBU7r5rhG5wYsqCwpUGYiVPtpWjBndLNt5dCguNS6F2RUwO5lPiUbN0BPj3PF%2BT0F3m8mEBA%3D&product=jira`
- **Public GitHub Repos:**
  - Forge App + `SKILL.md`: `https://github.com/wenn-id/velageist-forge`
  - Desktop Client (MIT fork): `https://github.com/wenn-id/velageist-client` (`feat/velageist-codegeist`)
- **Primary Category:** Apps for Software Teams
- **Target Bonus Prizes:**
  - **Best App with Atlassian MCP** (`rovo:mcp` exposing 5 typed tools + open-source `skills/velageist-atlassian-bridge/SKILL.md`)
  - **Best Agents** (`rovo:agent` *Velageist Context Coordinator* + multi-agent desktop execution)

---

## Devpost Submission Copy

### Tagline
**Bridge Jira & Rovo context directly into isolated local multi-agent coding worktrees — and ship verified PRs back to Atlassian.**

### Inspiration
Software teams increasingly code with local AI coding agents (Claude Code, Codex, Gemini CLI), yet the *real engineering context* — acceptance criteria, linked tickets, comments, and team visibility — lives inside Atlassian Jira and Rovo. Developers constantly copy-paste ticket text into local terminals, accidentally kick off agents on under-specified issues, and leave teammates blind to which branches or agents are actively running.

We built **Velageist** to close that loop: *"Build with context. Ship with confidence."*

### What It Does
Velageist connects **Atlassian Forge** (`jira:issuePanel`, `jira:projectPage`, `rovo:mcp`, `rovo:agent`, `webtrigger`, `@forge/kvs`) with a **local multi-agent desktop client** (`velageist-client`, built on open-source `gnoviawan/troupe`, MIT):

1. **Context Readiness Audit (0–100 Score):** Before dispatching a Jira issue to a coding agent, Velageist scores the ticket's context completeness (title clarity, detailed description, acceptance criteria signals, labels/links/comments, ownership) and flags missing specs immediately inside the **Velageist Agent Bridge** Jira Issue Panel and Rovo Agent.
2. **Atlassian MCP Server (`rovo:mcp`) + Open `SKILL.md`:** Exposes 5 typed MCP tools (`get-issue-context-bundle`, `search-project-issues`, `register-agent-session`, `post-agent-progress`, `get-team-agent-activity`) paired with an open-source `SKILL.md` so any external coding agent can pull rich Jira context and report verification evidence back cleanly.
3. **Rovo Agent (*Velageist Context Coordinator*):** Available directly inside Jira ("Ask AI") to prepare engineering briefs, audit missing specs, and summarize active coding agent runs across a project.
4. **One-Click Isolated Worktree Launch:** From the **Velageist Desktop Client** (*Jira Bridge* in the navigation rail or `Ctrl+K` → *Jira: Open Velageist Bridge*), developers browse live Jira issues from Forge, inspect Context Readiness, and click **Start Working in Worktree** — automatically spawning an isolated Git worktree (`chat/kan-1-...`), injecting the full Jira context bundle + `SKILL.md` workflow into Claude Code / Codex / Gemini CLI, and registering the active run back to Jira.
5. **Velageist Mission Control (`jira:projectPage`):** Gives the entire software team real-time visibility across every active local agent session (issue key, agent, git branch, stage badge: `planning` / `coding` / `testing` / `pr-ready` / `blocked`, test verification output, and PR URL), plus structured ADF progress comments posted directly to Jira issues.

### How We Built It
- **Atlassian Forge (`forge-app/`, 100% original):** Built on Node.js 24 (`nodejs24.x`) with `@forge/api`, `@forge/kvs` (including encrypted `kvs.setSecret` for workspace bridge tokens), `@forge/resolver`, and `@forge/react` UI Kit 2. Uses Jira Cloud REST API v3 (`/rest/api/3/issue/...`, `POST /rest/api/3/search/jql`, and ADF comment generation).
- **Open Agent Skill (`skills/velageist-atlassian-bridge/SKILL.md`):** Follows the open `SKILL.md` convention to instruct external ACP/MCP coding agents on context-first execution and verification before reporting.
- **Velageist Desktop Client (`velageist-client/`):** Transparently forked from open-source `gnoviawan/troupe` (MIT License), rebranded to **Velageist**, and extended with a native `velageist-jira` Forge API client, Zustand store (`jira-bridge-store.ts`), worktree handoff pipeline (`handoff.ts`), and the 3-tab `JiraBridgeModal` (Issues & Worktree Launch, Sync Progress to Jira, Bridge Setup & Quick Paste).

### Challenges We Ran Into
- Keeping local desktop-to-Forge communication secure without requiring an external third-party backend server (solved using an authenticated Forge `webtrigger` paired with an encrypted rotatable `vlg_...` token stored via `@forge/kvs` `setSecret`, plus an offline Quick-Paste JSON fallback).
- Migrating to Jira Cloud's new `POST /rest/api/3/search/jql` endpoint and `@forge/kvs` with zero `forge lint` errors or deprecation warnings.
- Integrating Jira issue handoff cleanly into Tauri's strict Content Security Policy and isolated Git worktree launcher without breaking existing ACP sessions.

### Accomplishments That We're Proud Of
- Zero-error, zero-warning `forge lint` deployment combining `jira:issuePanel`, `jira:projectPage`, `rovo:mcp`, `rovo:agent`, and `webtrigger` in one cohesive Forge app.
- Seamless end-to-end flow: from Jira ticket → Context Readiness check → isolated local Git worktree + ACP coding agent → verified test evidence + ADF comment synced live back into Jira.

### What's Next for Velageist
- Automatic Confluence spec & Bitbucket PR diff enrichment inside `get-issue-context-bundle`.
- Automatic Jira workflow transitions (e.g., moving `To Do` → `In Progress` → `In Review`) when an agent registers or reaches `pr-ready`.
- Publishing **Velageist** to the Atlassian Marketplace.

---

## 4-Minute Demo Video Script (Record When Ready)

1. **[0:00–0:35] The Problem & Intro**
   - Open `https://velageist.atlassian.net` on ticket `KAN-1` (make sure `KAN-1` has a clear title, description, and acceptance criteria so Readiness shows `80+/100`).
   - Show the **Velageist Agent Bridge** panel right on the Jira issue: Context Readiness Score, checklist, and "Ready for Velageist".
2. **[0:35–1:15] Rovo Agent & Mission Control**
   - Click **Velageist Mission Control** in the left Jira project sidebar.
   - Show the project dashboard (Tracked Issues, Context-Ready count, Active Coding Agent Sessions) and click **Reveal Bridge Token** → copy the `vlg_...` token.
   - Open Jira **Ask AI (Rovo)** and ask *Velageist Context Coordinator*: *"Prepare KAN-1 for a Velageist coding agent."*
3. **[1:15–2:45] Live Worktree Launch in Velageist Desktop**
   - Switch to **Velageist Desktop** (`bun run dev` inside `velageist-client`).
   - Click **Jira Bridge** in the left rail (or press `Ctrl+K` → `Jira: Open Velageist Bridge`).
   - Paste the Bridge Token in **Bridge Setup** → click **Test & Sync Issues** → `KAN-1` loads live with its Readiness badge.
   - Click **Start Working in Worktree** → show Velageist creating the isolated Git worktree (`chat/kan-1-...`) and opening Claude Code / Gemini CLI with the full Jira context bundle & `SKILL.md` protocol pre-loaded.
4. **[2:45–3:45] Live Sync Back to Jira**
   - Switch back to Jira (`KAN-1`) and click **Refresh** on the Issue Panel → show the live `planning` session & branch registered automatically!
   - Back in Velageist Desktop → open **Jira Bridge → Sync Progress to Jira** → select `pr-ready`, enter summary + test results + PR link, toggle **Post structured ADF progress comment**, click **Sync Progress to Jira**.
   - Refresh `KAN-1` and **Velageist Mission Control** → show the green `pr-ready` lozenge, verification evidence, PR link, and formatted Jira comment!
5. **[3:45–4:00] Outro**
   - Highlight `rovo:mcp` + `SKILL.md` + 100% Forge backend. *"Velageist — Build with context, ship with confidence."*
