# Velageist — Codegeist 2026 (Atlassian Forge + MCP Multi-Agent Workspace)

> **Build with context. Ship with confidence.**
> Velageist bridges Atlassian Jira & Rovo context directly into isolated local multi-agent coding workspaces using **Atlassian Forge (`jira:issuePanel`, `jira:projectPage`, `rovo:mcp`, `rovo:agent`, `webtrigger`, `@forge/kvs`)**, an open-source **`SKILL.md`**, and the **Velageist Desktop Client**.

## Repositories & Live Deployment

- **Forge App & Open Skill Repo (100% original Codegeist 2026 code):** https://github.com/wenn-id/velageist-forge
- **Velageist Desktop Client Repo (MIT fork of `gnoviawan/troupe`):** https://github.com/wenn-id/velageist-client (branch `feat/velageist-codegeist`)
- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Deployed Environments:** `production` (v2.1.0, Up-to-date) & `development` on `https://velageist.atlassian.net`
- **Production Forge Web Trigger Bridge URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rIwoeE0Lei1Z3_2c_22JCpM8tRM` *(protected by encrypted `@forge/kvs` workspace token)*
- **One-Click Jira Installation Link (Production, Judges & Testers):** [Install Velageist on Jira](https://developer.atlassian.com/console/install/1a672820-e143-4725-82a6-b66ebc07ad91?signature=AYABeImuaQkaTHqho6ikXGMHeF4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBrySwCnPJwXGw7ZGb4ITq%2FAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEDMJvNJs6SxkItrIQIBEIA7RXrPlFATNc8lX5g%2BbLDXuvS%2BS2J6Md2jqy01nyGx6%2F7wjmEu1yPd%2BDurZrLDH6dX%2B%2FVWTvg0ilu%2FfBcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEAHx0ezuMu35toTVpYu0UyAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMmucubnNywFgJW1zsAgEQgDt4fcLAqfZx8Zi0RRKJqL0HD7Q1%2BvNPUjCQll4pNZ81AM%2FDHJe%2Fcsg6EWRnhzBhFpuMGv%2F9Tf5%2F6aSGsgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQ6cwHVQM5LRoe4%2BhgqpbxwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw5xLaiCg9lv2ZMqRoCARCAO2Vzr96UHHD1eTTBSKvxXmobnHraPmynlM7L2Yn4g3sPeRbnI7cPUOwugnuQTzbQmo5ML%2FXwFBj6gNTSAgAAAAAMAAAQAAAAAAAAAAAAAAAAALGWhOuPUVD3SwmYvRrFwNz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLfJJKrcD8h1OqH897SBU7r5rhG5wYsqCwpUGYiVPtpWjBndLNt5dCguNS6F2RUwO5lPiUbN0BPj3PF%2BT0F3m8mEBA%3D&product=jira)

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
- `CODEGEIST_SUBMISSION.md` — Complete Devpost submission copy & 4-minute demo video script.
- Companion client repo: [`wenn-id/velageist-client`](https://github.com/wenn-id/velageist-client) — Fork of open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) (MIT License), rebranded to **Velageist** and extended with `src/renderer/lib/velageist-jira/`, `src/renderer/stores/jira-bridge-store.ts`, and `src/renderer/components/jira/JiraBridgeModal.tsx`.

## Attribution & Originality

Velageist transparently builds its local multi-agent desktop companion on top of the open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) workspace runtime (MIT License). All Atlassian Forge modules (`forge-app/`), MCP tools (`rovo:mcp`), Rovo Agent definitions, Agent Skills (`skills/`), and the Atlassian Jira Bridge modules inside `velageist-client` are newly authored for Codegeist 2026.

## Quick Start & Verification

### 1. Run Forge App Unit Tests & Lint
```bash
cd forge-app
npm install
npm test
npm run lint
```

### 2. Deploy to Your Own Atlassian Site
```bash
forge login
cd forge-app
forge register "Velageist"
forge deploy -e production
forge install --site <your-site>.atlassian.net --product jira --environment production
forge webtrigger create -f velageist-bridge-api -s <your-site>.atlassian.net -p jira -e production
```

### 3. Pair Velageist Desktop Client
1. Open your Jira project → click **Velageist Mission Control** in the left sidebar → click **Reveal Bridge Token** → copy the `vlg_...` token.
2. Launch the desktop client (`bun run dev` inside `velageist-client`).
3. Click **Jira Bridge** in the left rail (or `Ctrl+K` → `Jira: Open Velageist Bridge`), enter your Forge Web Trigger URL + Bridge Token in **Bridge Setup**, and click **Test & Sync Issues**.
4. Select any Jira ticket and click **Start Working in Worktree** — watch the isolated Git worktree spawn and live session status sync back to Jira!
