---
name: velageist-atlassian-bridge
description: >
  Workflow skill for external AI coding agents (Claude Code, Codex, Gemini CLI,
  or any ACP agent inside Velageist) to audit Jira + Confluence context
  readiness, enrich missing specs, execute inside isolated git worktrees with
  auto-transitioned Jira tickets, and pass the Velageist Ship Confidence Gate
  via the Velageist Forge rovo:mcp server.
---

# Velageist Atlassian Context & Ship Bridge Skill (v3)

Use this skill whenever a developer dispatches a Jira issue to a local coding agent or asks you to audit, enrich, implement, verify, or report work tracked in Atlassian Jira & Confluence.

## Available Atlassian MCP Tools (`rovo:mcp`)

1. **`get-issue-context-bundle`** (`issueKey: string`)
   - Fetches full Jira issue context, remote links, and matching **Confluence specs** (discovered via CQL), computes a **6-dimension 0–100 Context Readiness Score**, and returns any active Velageist session.
2. **`search-project-issues`** (`projectKey?: string`, `jql?: string`, `minReadiness?: number`, `maxResults?: number`)
   - Finds Jira issues in a project, optionally filtering to tickets with `readiness.score >= minReadiness`.
3. **`enrich-issue-spec`** (`issueKey: string`, `acceptanceCriteria?: string`, `testPlan?: string`)
   - Appends a structured ADF **Velageist Engineering Spec** (Acceptance Criteria + Verification Plan) directly to the Jira issue description to lift its Context Readiness Score before coding starts.
4. **`register-agent-session`** (`issueKey: string`, `agentName: string`, `branchName: string`, `planSummary?: string`)
   - Registers your local coding session on Jira Issue Panel & Mission Control and automatically transitions the Jira ticket to **In Progress** (when enabled by project policy).
5. **`post-agent-progress`** (`issueKey: string`, `stage: "planning" | "coding" | "testing" | "pr-ready" | "blocked"`, `summary: string`, `prUrl?: string`, `testResults?: string`, `addComment?: boolean`)
   - Updates stage, evaluates the **Ship Confidence Verification Gate** (flags `UNVERIFIED` if `pr-ready` lacks passing test output), auto-transitions Jira to **In Review** when verified, and posts a structured ADF **Velageist Ship Report** comment.
6. **`get-team-agent-activity`** (`projectKey?: string`)
   - Lists all active and recent coding agent sessions, branches, verification status, and PR links across the project.
7. **`audit-project-readiness`** (`projectKey?: string`)
   - Audits average Context Readiness Score, agent-ready vs under-specified tickets, and **Verified Ship Rate (%)** across the project.

## Standard Agent Execution Protocol

1. **Pull cross-product context first**: Call `get-issue-context-bundle` (`issueKey`) and inspect both `readiness.missing` and `confluenceDocs`.
2. **Close context gaps before coding**: If `readiness.score < 80` and acceptance criteria are missing, propose concrete acceptance criteria and call `enrich-issue-spec` (or confirm with the developer) before editing code.
3. **Isolate & transition**: Start work in an isolated Git worktree (`chat/<issueKey>-<slug>`) and call `register-agent-session` so Jira automatically moves to **In Progress**.
4. **Verify with real evidence**: Run unit tests, typecheck, and linter locally. Capture exact pass/fail counts.
5. **Pass the Ship Confidence Gate**: Call `post-agent-progress` with `stage: "pr-ready"`, exact `testResults`, `prUrl`, and `addComment: true` so Jira posts a verified Ship Report and transitions to **In Review**.
