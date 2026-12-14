# Velageist — Codegeist 2026 Submission Pack (v5.0)

> Ready-to-use Devpost submission copy, live production deployment details, and 4-minute demo video script.

---

## Live Deployment Snapshot

- **Forge App Name:** `Velageist` (package `v5.0.0`, Forge production build `4.0.0`, installation v4)
- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Installed Atlassian Site:** `https://velageist.atlassian.net` (`production` on **Jira + Confluence**)
- **Distribution Console Checklist:** Confirm the **Confluence** checkbox is ticked on `https://developer.atlassian.com/console/myapps/1a672820-e143-4725-82a6-b66ebc07ad91/manage/distribution` if regenerating the shareable link after major version `4`. For Teamwork Graph scopes (`read:graph:*`), admins can review consent under **Atlassian Administration → Apps → Connected apps → Velageist → Permissions**.
- **Production Forge Web Trigger URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rIwoeE0Lei1Z3_2c_22JCpM8tRM`
- [Install Velageist for Jira and Confluence](https://developer.atlassian.com/console/install/1a672820-e143-4725-82a6-b66ebc07ad91?signature=AYABeNXSfzURy1Cf4bNzM5bDIbcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBClMAmkR2XTTixmaDNOhQgwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKWp1L1pwUmNJWXE1wIBEIA7deh6jmwG1Bpnw%2FW0FoqN335yhaeojh74uyUfAEw%2BnhBx9oMAW66f7CUVNDNuy0Ojcy%2FQ2Rkqf%2FNEGj4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEOs%2FYNpIBoiH%2BWaOMnUn%2FpAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMXK4%2BN2I%2BybPba10fAgEQgDufvjbo0ooAvm0ubfLEAQ2gV%2FtWjqhfXyTk5T7idDcc555ab0K0fIs777jeEJgQRmRamu6LL0yhJTxewQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAcFzClltWnoX5ZsaYb%2FPiAMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxtU3lnYDqd%2F0y8X94CARCAO7Df5DeZajecrPIhoaI3wETedIy6HX%2FTgdQZsYivLTvI7D6TWhTtUqprzPZP7Bq4%2Fn1GfQi0kuhLSYXRAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIw5AJ37KhO26EMMS4H1HY3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLXZIZtUR0wsA0U7QjCDVaVBOAAbN3pHzlKAFyOgdGHl3zds4kRSSFlZyYApFme1hdCtXOg6E%2FnFN%2Bt%2BGq2Xyl8lC0%3D&product=jira&product=confluence)
  Select the same site for both products. If Jira is already installed, select Confluence to enable page links and spec discovery.
- **Public GitHub Repos:**
  - Forge App + `SKILL.md` (100% original): `https://github.com/wenn-id/velageist-forge`
  - Desktop Client (MIT fork): `https://github.com/wenn-id/velageist-client` (`feat/velageist-codegeist`)
- **Primary Category:** Apps for Software Teams
- **Target Bonus Prizes:**
  - **Best App with Atlassian MCP** (\$1,500 — `rovo:mcp` exposing **10 typed tools** + open-source `skills/velageist-atlassian-bridge/SKILL.md`)
  - **Best Apps with Teamwork Graph Integration** (\$1,500 — live `api.asUser().requestTeamworkGraph()` curated GraphQL queries with 12 granular `read:graph:*` scopes across Jira Issue Panel, Mission Control, Confluence Byline, `rovo:mcp`, and `rovo:agent`)
  - **Best Agents** (`rovo:agent` *Velageist Context Coordinator* + multi-agent desktop execution)

---

## Devpost Submission Copy

### Tagline
**Audit Jira & Confluence context readiness, enrich missing specs, orchestrate isolated coding-agent worktrees, and ship verified PRs with automated Jira workflow transitions.**

### Inspiration
AI coding agents (Claude Code, Codex, Gemini CLI) can write code fast, but shipping with confidence breaks down in two places:
1. **Garbage-in context:** Developers dispatch half-written Jira tickets missing acceptance criteria or linked Confluence RFCs — so agents guess wrong.
2. **Zero team visibility & unverified AI PRs:** Local coding runs happen in isolated terminals while Jira boards stay stale (`To Do`) and teammates cannot tell whether an AI-authored PR actually ran tests.

**Velageist** closes the entire Jira ↔ Confluence ↔ Local Coding Agent loop: *"Build with context. Ship with confidence."*

### What It Does
1. **Atlassian Teamwork Graph Integration (`api.asUser().requestTeamworkGraph()`, `get-teamwork-graph-context`):** Queries curated GraphQL fields (`echo`, `jiraWorkItemGoals`, `jiraWorkItemHierarchy`, `jiraWorkItemDevelopmentArtifacts`, `atlassianUserInTeams`, `atlassianUserAssignedJiraWorkItems`, `atlassianUserContent`, `confluencePageLinkedConfluencePages`) with 12 granular `read:graph:*` scopes to surface Goals, issue hierarchy, external PRs/branches/commits/builds/deployments, teams, assigned work, and linked Confluence pages inside Jira, Confluence, and Rovo.
2. **Bi-Directional Cross-Product Context Engine (Jira ↔ Confluence):** Automatically discovers matching **Confluence architecture specs & RFCs** via CQL inside Jira AND surfaces live Jira Context Readiness, Pre-Flight Risk, active local coding-agent status, and Teamwork Graph linked pages directly on **Confluence pages** via a native `confluence:contentBylineItem` (*Velageist Jira Links*) with 1-click **Attach Spec Link to Jira (+15 Context)**.
3. **Pre-Flight Blast-Radius Risk & 1-Click Task Decomposition (`analyze-issue-risk`, `decompose-issue-tasks`):** Flags security/auth, DB schema/migration, production infra, unresolved blockers, and low-context risks before coding starts — and splits complex tickets into real linked Jira child tasks in one click.
4. **Autonomous Serverless Jira Event Triggers (`avi:jira:created:issue` & `avi:jira:updated:issue`):** Automatically audits every newly created or edited Jira ticket in the background, applies `velageist-ready` / `velageist-needs-context` labels, logs events to Mission Control's **Autonomous Guard Feed**, and optionally posts a deduplicated ADF **Context Coach** comment on under-specified tickets.
5. **One-Click Spec Enrichment (`enrich-issue-spec`) + 10 Typed `rovo:mcp` Tools + `rovo:agent` + `SKILL.md`:** Exposes `get-issue-context-bundle`, `search-project-issues`, `enrich-issue-spec`, `analyze-issue-risk`, `decompose-issue-tasks`, `register-agent-session`, `post-agent-progress`, `get-team-agent-activity`, `audit-project-readiness`, and `get-teamwork-graph-context`.
6. **Closed-Loop Jira Auto-Transitions & Ship Confidence Gate:** Moves Jira tickets to **In Progress** when an agent starts and to **In Review** when marked `pr-ready` with passing test output; flags **`UNVERIFIED`** if verification evidence is missing/failing and posts a formatted ADF **Velageist Ship Report** comment.
7. **Velageist Mission Control (`jira:projectPage`) & Desktop Companion:** Forge UI Kit 2 dashboard (`DynamicTable`, `ProgressBar`, `Tabs`, `Toggle`) tracking **Avg Context Readiness**, **Verified Ship Rate %**, **Autonomous Guard Feed**, **Teamwork Graph**, and 6 persisted `@forge/kvs` workflow policies — paired with `wenn-id/velageist-client` (transparent MIT fork of `gnoviawan/troupe`).

### How We Built It
- **Atlassian Forge (`forge-app/`, 100% original):** Modular Node.js 24 backend (`src/adf.js`, `src/readiness.js`, `src/risk-engine.js`, `src/confluence-client.js`, `src/twg-helpers.js`, `src/teamwork-graph.js`, `src/jira-client.js`, `src/index.js`) using `@forge/api` (including `api.asUser().requestTeamworkGraph()`), `@forge/kvs` (encrypted `kvs.setSecret` bridge tokens + workflow policy + autonomous trigger feed), `@forge/resolver`, Jira event `trigger`s, `confluence:contentBylineItem`, and `@forge/react` UI Kit 2 (`ProgressBar`, `DynamicTable`, `Tabs`, `Toggle`, `Lozenge`, `Badge`). Verified with real-module Node unit tests (`npm test`: 16/16 pass across 4 suites) and zero-error `forge lint`.
- **Open Agent Skill (`skills/velageist-atlassian-bridge/SKILL.md`):** Portable `SKILL.md` guiding external MCP/ACP agents through the context-audit → enrich → isolated-worktree → verify → ship workflow.
- **Desktop Companion (`wenn-id/velageist-client`):** Transparent MIT fork of `gnoviawan/troupe` extended with `src/renderer/lib/velageist-jira/` (`7/7` unit tests, `0` TypeScript errors) and `JiraBridgeModal`.

---

## 4-Minute Demo Video Script (High-Impact Story)

1. **[0:00–0:45] The Context Gap → Live 1-Click Spec Enrichment**
   - Open `https://velageist.atlassian.net` on a sparse ticket (e.g. `KAN-2` scoring `35/100`) and a Confluence page mentioning `KAN-1`.
   - Show **Velageist Agent Bridge** panel (`ProgressBar` + `[MISSING]` checks). Click **Enrich Engineering Spec** → watch ADF Acceptance Criteria & Verification Plan get written to Jira and the score jump above `80/100` live!
   - Switch to the **Confluence Specs** tab and **Teamwork Graph** tab on `KAN-1` to show auto-discovered Confluence RFCs alongside live Teamwork Graph Goals, hierarchy, external dev artifacts, teams, and assigned work!
2. **[0:45–1:30] Velageist Mission Control, Teamwork Graph & Rovo Agent**
   - Open **Velageist Mission Control** in the Jira project sidebar → show the KPI strip (**Avg Context Readiness**, **Verified Ship Rate %**), **Backlog Readiness Audit** `DynamicTable`, **Teamwork Graph** tab, and **Workflow Policy** `Toggle` controls.
   - Open Jira **Ask AI (Rovo)** → invoke *Velageist Context Coordinator*: *"Explore Teamwork Graph goals, linked dev artifacts, and prepare KAN-1 for a Velageist coding agent."*
3. **[1:30–2:45] Isolated Worktree Launch + Automatic Jira Board Transition**
   - Switch to **Velageist Desktop** → open **Jira Bridge** → show live `KAN-1` with Readiness Score + matched Confluence specs → click **Start Working in Worktree**.
   - Show the isolated branch (`chat/kan-1-...`) + coding agent opening with full Jira + Confluence context pre-loaded.
   - Glance back at Jira: `KAN-1` **automatically transitioned from `To Do` → `In Progress`**!
4. **[2:45–3:50] Ship Confidence Verification Gate & Live Ship Report**
   - In **Jira Bridge → Sync Progress to Jira**, select `PR Ready`, enter real test output (`npm test: 8 pass, 0 fail | tsc: 0 errors`) + PR URL, keep ADF comment checked → click **Sync Progress to Jira**.
   - Refresh `KAN-1` & **Velageist Mission Control**: show green **`SHIP VERIFIED`** lozenge, formatted ADF **Velageist Ship Report** comment with code block & PR link, and Jira status **automatically moved to `In Review` / `Done`**!
5. **[3:50–4:00] Outro**
   - *"Velageist — Build with context across Jira, Confluence, and Rovo MCP. Ship with confidence."*
