---
name: velageist-atlassian-bridge
description: >
  Workflow skill for external AI coding agents (Claude Code, Codex, Gemini CLI,
  or any ACP agent inside Velageist) to audit Jira + Confluence context
  readiness, analyze pre-flight blast-radius risk, decompose high-risk tickets,
  execute inside isolated git worktrees, and pass the Velageist Ship Confidence
  Gate via the Velageist Forge rovo:mcp server.
---

# Velageist Atlassian Context, Risk & Ship Bridge Skill (v5)

Use this skill whenever a developer dispatches a Jira issue to a local coding agent or asks you to audit, enrich, risk-check, decompose, inspect Teamwork Graph relationships, implement, or verify work tracked in Atlassian Jira & Confluence.

## Available Atlassian MCP Tools (`rovo:mcp`)

1. **`get-issue-context-bundle`** (`issueKey: string`)
   - Fetches full Jira issue context, remote links, matching **Confluence specs** (CQL), **6-dimension Context Readiness Score (0–100)**, **Pre-Flight Risk Analysis**, and any active Velageist session.
2. **`search-project-issues`** (`projectKey?: string`, `jql?: string`, `minReadiness?: number`, `maxResults?: number`)
   - Finds Jira issues in a project, optionally filtering to tickets with `readiness.score >= minReadiness`.
3. **`enrich-issue-spec`** (`issueKey: string`, `acceptanceCriteria?: string`, `testPlan?: string`)
   - Appends a structured ADF **Velageist Engineering Spec** (Acceptance Criteria + Verification Plan) directly to the Jira issue description.
4. **`analyze-issue-risk`** (`issueKey: string`)
   - Evaluates blast-radius risk signals (security/auth, DB schema/migrations, production infra, open Jira blockers, low context) and recommends an execution strategy plus concrete sub-tasks.
5. **`decompose-issue-tasks`** (`issueKey: string`)
   - Creates linked Jira follow-up tasks from the Pre-Flight Risk engine's breakdown so high-risk tickets ship in smaller, reviewable PRs.
6. **`register-agent-session`** (`issueKey: string`, `agentName: string`, `branchName: string`, `planSummary?: string`, `sessionId?: string`, `eventId?: string`)
   - Registers your local coding session on Jira Issue Panel, Mission Control, and Confluence Byline, and automatically transitions Jira to **In Progress**.
7. **`post-agent-progress`** (`issueKey: string`, `stage: "planning" | "coding" | "testing" | "pr-ready" | "blocked" | "clear"`, `summary: string`, `prUrl?: string`, `testResults?: string`, `addComment?: boolean`, `sessionId?: string`, `eventId?: string`, `expectedRevision?: string`)
   - Updates stage, evaluates the **Ship Confidence Verification Gate**, auto-transitions verified PRs to **In Review**, and posts an ADF **Velageist Ship Report** comment.
8. **`get-team-agent-activity`** (`projectKey?: string`, `issueKey?: string`, `sessionId?: string`)
   - Lists active and recent Velageist agent sessions, branches, verification status, and PR links across the project.
9. **`audit-project-readiness`** (`projectKey?: string`)
   - Audits average Context Readiness Score, agent-ready vs under-specified tickets, and **Verified Ship Rate (%)** across the project.
10. **`get-teamwork-graph-context`** (`issueKey?: string`, `accountId?: string`)
    - Queries **Atlassian Teamwork Graph** (`api.asUser().requestTeamworkGraph()`) for connected **Atlassian Goals**, **issue hierarchy**, **external dev artifacts** (PRs, branches, commits, builds, deployments, repos), **user teams**, **assigned Jira work**, and **recent Confluence pages**. Requires user context (`rovo:mcp` / `rovo:agent` / UI panels) and granted `read:graph:*` scopes.

## Standard Agent Execution Protocol

1. **Pull context & check risk first**: Call `get-issue-context-bundle` (`issueKey`), and optionally `get-teamwork-graph-context` (`issueKey`) to inspect linked Goals, parent/child hierarchy, external PRs/builds/deployments, and team ownership. Inspect `readiness.missing`, `confluenceDocs`, and `risk.riskLevel`.
2. **Close gaps or decompose before coding**:
   - If `readiness.score < 80`, propose concrete acceptance criteria and call `enrich-issue-spec`.
   - If `risk.riskLevel === "high"`, recommend `decompose-issue-tasks` so changes stay small and safe.
3. **Isolate & transition**: Start work in an isolated Git worktree (`chat/<issueKey>-<slug>`) and call `register-agent-session` so Jira automatically transitions to **In Progress**.
4. **Verify with real evidence**: Run unit tests, typecheck, and linter locally and capture exact output.
5. **Report PR readiness**: Call `post-agent-progress` with `stage: "pr-ready"`, exact `testResults`, `prUrl`, and `addComment: true`. Text remains self-reported. Submit signed CI evidence through the bridge as a separate update for strict verification. A policy bypass never counts as verified.


## Parallel workers

Register each launch with a stable sessionId and a fresh eventId. Read the current revision via get-team-agent-activity with issueKey and sessionId. Include that revision as expectedRevision plus a new eventId on each progress call. Retry an unchanged request with the same eventId. If the result is UNCERTAIN, reconcile Jira and the session before another write. Only use stage "clear" for an explicitly requested cleanup of the selected session. Never infer a worker from the first row.
