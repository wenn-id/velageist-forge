# Velageist — Codegeist 2026 (Atlassian Forge Context & Ship Engine)

> **Build with context. Ship with confidence.**
> Velageist is a cross-product **Atlassian Forge** application (**Jira + Confluence + Atlassian Teamwork Graph + Rovo MCP + Rovo Agent**) that audits engineering context readiness, pulls cross-app Teamwork Graph relationships, enriches missing specs, orchestrates local isolated coding-agent worktrees, auto-transitions Jira workflow states, and enforces a **Ship Confidence Verification Gate** before code is reviewed.

## Repositories & Live Production Deployment

- **Forge App & Open Skill Repo (100% original Codegeist 2026 code):** https://github.com/wenn-id/velageist-forge
- **Velageist Desktop Client Repo (MIT fork of `gnoviawan/troupe`):** https://github.com/wenn-id/velageist-client (branch `feat/velageist-codegeist`)
- **Forge App ID:** `ari:cloud:ecosystem::app/1a672820-e143-4725-82a6-b66ebc07ad91`
- **Deployed Environments:** `production` (package `v5.0.0`, Forge deployment `4.0.0`, installation v4) on `https://velageist.atlassian.net` (**Jira + Confluence**)
- [Install Velageist for Jira and Confluence](https://developer.atlassian.com/console/install/1a672820-e143-4725-82a6-b66ebc07ad91?signature=AYABeNXSfzURy1Cf4bNzM5bDIbcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBClMAmkR2XTTixmaDNOhQgwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKWp1L1pwUmNJWXE1wIBEIA7deh6jmwG1Bpnw%2FW0FoqN335yhaeojh74uyUfAEw%2BnhBx9oMAW66f7CUVNDNuy0Ojcy%2FQ2Rkqf%2FNEGj4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEOs%2FYNpIBoiH%2BWaOMnUn%2FpAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMXK4%2BN2I%2BybPba10fAgEQgDufvjbo0ooAvm0ubfLEAQ2gV%2FtWjqhfXyTk5T7idDcc555ab0K0fIs777jeEJgQRmRamu6LL0yhJTxewQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAcFzClltWnoX5ZsaYb%2FPiAMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxtU3lnYDqd%2F0y8X94CARCAO7Df5DeZajecrPIhoaI3wETedIy6HX%2FTgdQZsYivLTvI7D6TWhTtUqprzPZP7Bq4%2Fn1GfQi0kuhLSYXRAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIw5AJ37KhO26EMMS4H1HY3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLXZIZtUR0wsA0U7QjCDVaVBOAAbN3pHzlKAFyOgdGHl3zds4kRSSFlZyYApFme1hdCtXOg6E%2FnFN%2Bt%2BGq2Xyl8lC0%3D&product=jira&product=confluence)
  Select the same site for both products. If Jira is already installed, select Confluence to enable page links and spec discovery.
- **Production Forge Web Trigger Bridge URL:** `https://1a672820-e143-4725-82a6-b66ebc07ad91.hello.atlassian-dev.net/x1/rIwoeE0Lei1Z3_2c_22JCpM8tRM` *(protected by encrypted `@forge/kvs` workspace token)*
- **Distribution Console Note:** If regenerating the shareable link after major version `4` (`read:graph:*` scope upgrade), verify both **Jira** and **Confluence** are enabled in the Forge Distribution Console. Site admins may also review/approve `read:graph:*` scopes under **Atlassian Administration → Apps → Connected apps → Velageist → Permissions**.

## Core Forge v5.0 Capabilities (100% Original)

1. **Atlassian Teamwork Graph Integration (`api.asUser().requestTeamworkGraph()`):**
   - Queries curated Teamwork Graph GraphQL fields verified against the live site SDL schema using **12 granular `read:graph:*` scopes** (`issue`, `issue-status`, `page`, `user`, `team`, `goal`, `pull-request`, `branch`, `commit`, `build`, `deployment`, `repository`).
   - Surfaces **Atlassian Goals**, **Issue Hierarchy**, **External Dev Artifacts** (PRs, branches, commits, builds, deployments, repositories), **User Teams**, **Assigned Jira Work**, **Recent Confluence Pages**, and **Linked Confluence Pages** across Jira Issue Panel, Mission Control, Confluence Byline, `rovo:mcp`, and `rovo:agent`.
   - Reports explicit status (`CONNECTED`, `PARTIAL`, `CONSENT NEEDED`, `UNAVAILABLE`) with actionable admin consent guidance if scopes are not yet granted.
2. **Bi-Directional Cross-Product Context Engine (Jira ↔ Confluence):**
   - **Jira → Confluence:** Pulls Jira fields, linked issues, remote links, and comments, then automatically discovers matching **Confluence architecture specs & RFCs** via CQL (`search:confluence`). Scores every ticket across **6 Context Readiness dimensions (0–100)**.
   - **Confluence → Jira (`confluence:contentBylineItem`):** Adds **Velageist Jira Links** right beneath every Confluence page title — automatically detecting mentioned Jira keys, displaying live Readiness Scores, Pre-Flight Risk, and active local agent status inside Confluence, with 1-click **Attach Spec Link to Jira (+15 Context)**.
3. **Pre-Flight Blast-Radius Risk & Sub-Task Decomposition (`src/risk-engine.js`):**
   - Analyzes security/auth touchpoints, DB schema/migrations, production infra, open blocking Jira dependencies, and low context readiness to compute a **0–100 Risk Score (`LOW` / `MEDIUM` / `HIGH`)** and recommended execution strategy.
   - **One-Click Jira Task Decomposition (`decompose-issue-tasks`):** Splits complex or high-risk tickets into linked Jira child tasks via REST API (`POST /rest/api/3/issue` + `issueLink`).
4. **Autonomous Jira Event Triggers (`avi:jira:created:issue` & `avi:jira:updated:issue`):**
   - Serverless Forge background guard automatically audits every new/updated Jira ticket, logs live results to Mission Control's **Autonomous Guard Feed**, applies `velageist-ready` / `velageist-needs-context` labels, and optionally posts a deduplicated ADF **Context Coach** comment on sparse tickets.
5. **One-Click Engineering Spec Enrichment (`enrich-issue-spec`):**
   - Appends a structured ADF **Velageist Engineering Spec** (Acceptance Criteria + Verification Plan) directly into under-specified Jira tickets — lifting Readiness Scores live before coding starts.
6. **Closed-Loop Auto-Transitions & Ship Confidence Verification Gate:**
   - Automatically moves Jira tickets to **In Progress** when an agent starts and to **In Review** when marked `pr-ready` with [signed CI evidence](#ship-confidence-v1) under strict policy; flags **`UNVERIFIED`** if tests are missing/failing and posts a formatted ADF **Velageist Ship Report** comment.
7. **10 Typed Atlassian MCP Tools (`rovo:mcp`) + `rovo:agent` + `SKILL.md`:**
   - `get-issue-context-bundle`, `search-project-issues`, `enrich-issue-spec`, `analyze-issue-risk`, `decompose-issue-tasks`, `register-agent-session`, `post-agent-progress`, `get-team-agent-activity`, `audit-project-readiness`, `get-teamwork-graph-context`.
   - Paired with `rovo:agent` (*Velageist Context Coordinator*) and open-source [`skills/velageist-atlassian-bridge/SKILL.md`](skills/velageist-atlassian-bridge/SKILL.md).
8. **Rich Forge UI Kit 2 (`@forge/react`):**
   - **Jira Issue Panel (`src/frontend/index.jsx`):** 5 `Tabs` (*Context & Session*, *Pre-Flight Risk*, *Confluence Specs*, *Teamwork Graph*, *Dispatch JSON*) with `ProgressBar`, 6-check breakdown, and 1-click Spec Enrichment & Task Decomposition.
   - **Velageist Mission Control (`src/frontend/mission-control.jsx`):** KPI strip (Active Agents, Avg Context Readiness, Agent-Ready Tickets, **Verified Ship Rate %**), 4 `DynamicTable`/data tabs (*Live Sessions*, *Backlog & Risk Audit*, *Autonomous Guard Feed*, *Teamwork Graph*), and 6 persisted `@forge/kvs` **Policy `Toggle`** controls.
   - **Confluence Byline (`src/frontend/confluence-byline.jsx`):** Live Jira delivery & Ship Confidence cards plus **Connected Confluence Pages (Teamwork Graph)** directly on Confluence pages.

## Directory Layout

- `forge-app/src/adf.js` — ADF text extraction, Ship Report comment, Context Coach comment, and Engineering Spec injector
- `forge-app/src/readiness.js` — 6-dimension Context Readiness Engine, Ship Confidence Gate, transition selector, and project analytics
- `forge-app/src/risk-engine.js` — Pre-Flight Blast-Radius Risk analyzer, Confluence Jira-key extractor, and sub-task decomposition planner
- `forge-app/src/confluence-client.js` — Cross-product Confluence CQL spec discovery & v2 page reader
- `forge-app/src/twg-helpers.js` — Pure ARI builders and Teamwork Graph GraphQL response normalizers
- `forge-app/src/teamwork-graph.js` — User-context Atlassian Teamwork Graph GraphQL client (`api.asUser().requestTeamworkGraph()`)
- `forge-app/src/jira-client.js` — Jira Cloud REST API v3 client (`search/jql`, transitions, labels, remote links, child task creation, ADF comments)
- `forge-app/src/index.js` — Resolvers, Jira event triggers, Confluence byline, 10 `rovo:mcp` / `rovo:agent` handlers, `@forge/kvs` policy & encrypted token store, and `webtrigger` bridge
- `forge-app/src/frontend/index.jsx`, `mission-control.jsx`, & `confluence-byline.jsx` — Forge UI Kit 2 (`@forge/react`) surfaces across Jira & Confluence
- `forge-app/test/forge-logic.test.mjs` — Real-module Node unit test suite (16 tests across 4 suites)
- `skills/velageist-atlassian-bridge/SKILL.md` — Open-source Agent Skill for external MCP/ACP coding agents. See the [external MCP rehearsal](MCP_REHEARSAL.md) for inputs, side effects and limitations.
- `CODEGEIST_SUBMISSION.md` — Devpost copy & 4-minute demo video script

## Attribution & Originality

All Atlassian Forge modules (`forge-app/`), cross-product Jira/Confluence logic, Atlassian Teamwork Graph queries & normalizers, Context Readiness & Ship Confidence engines, 10 `rovo:mcp` tools, Rovo Agent definitions, and `SKILL.md` are **100% newly authored for Codegeist 2026**. The optional local desktop companion (`wenn-id/velageist-client`) transparently builds on open-source [`gnoviawan/troupe`](https://github.com/gnoviawan/troupe) (MIT License) with newly authored Jira Bridge & worktree handoff modules.

## Quick Verification

```bash
cd forge-app
npm install
npm test
npm run lint
```

## Ship Confidence v1

The gate compares CI evidence with the last head reported by the desktop bridge.
It does not fetch the current Git ref or inspect PR links. Report every head change.
Set `VELAGEIST_CI_PUBLIC_KEY` in the Forge environment to the trusted CI signer's
Ed25519 public key in SPKI PEM form. Without a valid key strict review stays closed.
The signing service and desktop producer are separate integrations.

1. Send `registerSession` with issueKey, branchName and headCommit (40 or 64 lowercase
   hex characters). Update the head via a coding or testing `postProgress` after changes.
2. Have CI attest the full required suite, including tests, after it finishes.
   Use a unique runId, UTC ISO timestamp with milliseconds and a positive check count.
   Only a successful run with every required check passed, no skips and no failures
   can qualify. Future results and results older than 24 hours are rejected.
3. Send a separate bridge update like this illustrative payload. Replace the sample
   timestamp, commit, counts, run ID and signature with real CI output.

```json
{
  "action": "postProgress",
  "issueKey": "DEMO-1",
  "stage": "pr-ready",
  "evidence": {
    "version": 1,
    "source": "ci",
    "runId": "demo/7",
    "commit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "completedAt": "2026-12-14T01:00:00.000Z",
    "conclusion": "success",
    "total": 3,
    "passed": 3,
    "failed": 0,
    "skipped": 0,
    "signature": "<base64 Ed25519 signature>"
  }
}
```

The signer uses UTF-8 bytes of the compact JSON array below, in order, with
the normalized uppercase issue key and exact registered branch. See
`evidenceBytes` in `forge-app/src/readiness.js` and the synthetic test fixture.

```js
JSON.stringify(["velageist.ship", version, issueKey, branchName, source, runId,
  commit, completedAt, conclusion, total, passed, failed, skipped])
```

Each update stands alone. Local results, MCP text, panel clicks and mixed text
plus evidence do not verify. A disabled gate records `policy-bypass` and may
permit review. Neither a bypass nor blocked work counts as verified.
Both project and per-update auto-transition controls still apply. History keeps
the original decision while current views expire stale or legacy approvals.

## Parallel sessions v1

The bridge advertises `parallel-sessions-v1` on ping. A session belongs to one issue and branch. Use a fresh worker ID per launch and a unique event ID per operation. Both IDs accept 1–96 ASCII letters, digits, dots, hyphens or underscores. Keep both IDs and the exact body on transport retries. Read the returned `session.revision` before a new progress or cleanup request.

For scoped workers, also include sessionId and eventId in the Ship Confidence example above and send expectedRevision on progress.

Example requests in order, each sent separately to the bridge:

```json
[
  {"action":"registerSession","issueKey":"DEMO-4","sessionId":"A","eventId":"start","branchName":"chat/a"},
  {"action":"registerSession","issueKey":"DEMO-4","sessionId":"B","eventId":"start","branchName":"chat/b"},
  {"action":"postProgress","issueKey":"DEMO-4","sessionId":"A","eventId":"test","expectedRevision":1,"stage":"testing"},
  {"action":"listSessions","issueKey":"DEMO-4"},
  {"action":"clearSession","issueKey":"DEMO-4","sessionId":"A","eventId":"clear","expectedRevision":2},
  {"action":"listSessions","issueKey":"DEMO-4","sessionId":"B"}
]
```

The first list contains A at revision 2 and B at revision 1. The final list contains only B. Each worker keeps its own head, evidence and last 12 history entries. `getContextBundle` exposes `sessions` and supplies `activeSession` only for a single worker. Project activity uses the 50 most recent summaries across the installation. Pass issueKey for the complete issue list. Issue status belongs to Jira and is shared by all workers.

### Compatibility and retries

- Old single-session records read as `legacy` at revision 0. The first successful write migrates the record atomically. Legacy calls without IDs can start or update a single legacy worker. They cannot guarantee retry deduplication. Once cleared, use a fresh scoped ID.
- Invalid IDs return HTTP 400. Conflicts return HTTP 409 with a code and recovery message. For AMBIGUOUS, SESSION_REQUIRED or STALE, reload the issue list and choose the worker and current revision. For BUSY retry unchanged. Reusing an event ID with different input returns EVENT_CONFLICT. A cleared ID cannot be reused.
- Completed event receipts last seven days. A replay returns the current session (null after cleanup) and `replayed: true`. Stale revisions still fail after expiry. The bridge reserves an event before contacting Jira. A timeout between Jira and storage can leave an unresolved receipt. For UNCERTAIN, inspect Jira, comments and the current session before reconciling. Do not automatically generate another event.
- Conditional KVS creates serialize each issue. A second lock protects the shared recent list only during commit. Both have a 120-second fallback TTL. The session, issue index, recent list, legacy removal and completion receipt share one transaction. Jira actions are outside that transaction. Validate contention and timeout behavior on a test tenant before rollout.

### Local regression checks

Run `npm test` in forge-app on Node 24. The in-memory store exercises conditional writes and transactions. Run `bun --no-install test/ui-check.mjs` from the same directory to check the JSX selection and cleanup targets with mocked Forge components. Neither test contacts a tenant.

### Reviewer install check

1. Use a clean Jira and Confluence test site with an authorized site admin and a separate reviewer. Record the Forge version, selected products and consent prompts. Check that the installer offers Jira and Confluence. Verify both installations on the same site before testing the byline.
2. Create a synthetic Jira issue. Open Velageist Agent Bridge and the project’s Velageist Mission Control page. Compare the issue history and guard feed after creation and an edit. A guard label alone should never cause another label change.
3. Publish a test page containing the actual issue key. Open Velageist Jira Links and verify the matching ticket. Refresh Confluence Specs in Jira after indexing.
4. Repeat as the reviewer. If optional consent is offered, decline it, check the recovery message and confirm Jira remains usable. Grant access and refresh both views. Record any missing prompts. Redact names, tenant identifiers, tokens and installation links from evidence.
