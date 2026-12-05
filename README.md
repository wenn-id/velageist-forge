# Velageist — Codegeist 2026 (Atlassian Forge + MCP Multi-Agent Workspace)

> **Build with context. Ship with confidence.**
> Velageist bridges Atlassian Jira & Rovo context directly into isolated local multi-agent coding workspaces using **Atlassian Forge (`jira:issuePanel`, `jira:projectPage`, `rovo:mcp`, `rovo:agent`, `webtrigger`, `@forge/kvs`)**, an open-source **`SKILL.md`**, and the **Velageist Desktop Client**.

## Live Deployment

- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Installed Jira Site:** `https://velageist.atlassian.net`
- **Forge Web Trigger Bridge URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rkpKgSdwfRKyNEG2JeC6kvXoW3c`

## Architecture

```text
Atlassian Cloud (Jira + Rovo)
  └── forge-app/ (100% original Codegeist 2026 Forge App)
        ├── jira:issuePanel ("Velageist Agent Bridge") — 0–100 Context Readiness Score, Live Session Card, Dispatch Payload
        ├── jira:projectPage ("Velageist Mission Control") — Team-Wide Active Agents Dashboard + Encrypted Bridge Token
        ├── rovo:mcp ("Velageist Context Bridge MCP") — 5 typed tools for external coding agents
        ├── rovo:agent ("Velageist Context Coordinator") — Prepares dev briefs & audits missing specs inside Jira
        ├── webtrigger ("velageist-bridge-api") — Token-authenticated HTTPS bridge for Velageist Desktop
        └── @forge/kvs — Encrypted bridge token (setSecret) + per-issue & project-wide session state
               ▲
               │ Atlassian MCP (rovo:mcp) / Authenticated Forge Web Trigger + SKILL.md
               ▼
skills/velageist-atlassian-bridge/SKILL.md (Open Agent Skill)
               │
               ▼
velageist-client/ (Fork of gnoviawan/troupe, MIT License)
  └── Rebranded Velageist Desktop Client + Native Jira Worktree Bridge
      ├── Rail button ("Jira Bridge") + Command Palette ("Jira: Open Velageist Bridge")
      ├── Live Jira issue list with Context Readiness Score & missing-context checklist
      ├── One-click "Start Working in Worktree" -> spawns chat/<issue-key>-<slug> + ACP agent
      └── "Sync Progress to Jira" -> updates Mission Control & posts structured ADF comment
```

## Directory Layout

- `forge-app/` — Core Atlassian Forge application (`manifest.yml`, `src/index.js`, `src/frontend/index.jsx`, `src/frontend/mission-control.jsx`, `test/forge-logic.test.mjs`). **100% new code built for Codegeist 2026.**
- `skills/velageist-atlassian-bridge/SKILL.md` — Open-source Agent Skill teaching external ACP/MCP coding agents how to pull Jira context, work in isolated worktrees, and post verified progress back to Jira.
- `velageist-client/` — Fork of open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) (MIT License), rebranded to **Velageist** and extended with `src/renderer/lib/velageist-jira/`, `src/renderer/stores/jira-bridge-store.ts`, and `src/renderer/components/jira/JiraBridgeModal.tsx`.
- `CODEGEIST_SUBMISSION.md` — Complete Devpost submission copy & 4-minute demo video script.

## Attribution & Originality

Velageist transparently builds its local multi-agent desktop companion on top of the open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) workspace runtime (MIT License). All Atlassian Forge modules (`forge-app/`), MCP tools (`rovo:mcp`), Rovo Agent definitions, Agent Skills (`skills/`), and the Atlassian Jira Bridge modules inside `velageist-client/` are newly authored for Codegeist 2026.

## Quick Start (Test Live in 3 Minutes)

1. Open your Jira project at `https://velageist.atlassian.net` and create a sample issue (e.g. `KAN-1`) with a description and acceptance criteria.
2. Open **Velageist Mission Control** in the Jira project sidebar → click **Reveal Bridge Token** → copy the `vlg_...` token.
3. Launch the Velageist Desktop Client locally:
   ```powershell
   cd velageist-client
   bun run dev
   ```
4. Click **Jira Bridge** in the left rail (or press `Ctrl+K` → `Jira: Open Velageist Bridge`), paste your Bridge Token in **Bridge Setup**, and click **Test & Sync Issues**.
5. Pick `KAN-1` and click **Start Working in Worktree** — watch the isolated Git worktree spawn and your live session appear immediately in Jira!
