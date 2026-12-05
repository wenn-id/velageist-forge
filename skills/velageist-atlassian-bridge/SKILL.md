---
name: velageist-atlassian-bridge
description: >
  Workflow skill for external AI coding agents (Claude Code, Codex, Gemini CLI,
  or any ACP agent inside Velageist) to discover Jira tasks, audit context
  readiness, execute inside isolated git worktrees, and report verified progress
  and PR readiness back to Atlassian via the Velageist Forge rovo:mcp server.
---

# Velageist Atlassian Context Bridge Skill

Use this skill whenever a developer dispatches a Jira issue to a local coding agent or asks you to discover, implement, debug, or verify work tracked in Atlassian Jira.

## Available Atlassian MCP Tools (`rovo:mcp`)

1. **`get-issue-context-bundle`** (`issueKey: string`)
   - Fetches full Jira issue metadata (summary, description, status, priority, labels, linked issues, recent comments), computes a **0–100 Context Readiness Score** with missing-spec warnings, and returns any active Velageist session.
2. **`search-project-issues`** (`projectKey?: string`, `jql?: string`, `maxResults?: number`)
   - Lists open issues in a Jira project along with their readiness scores and active agent sessions.
3. **`register-agent-session`** (`issueKey: string`, `agentName: string`, `branchName: string`, `planSummary?: string`)
   - Registers your local coding session on both the Jira Issue Panel and **Velageist Mission Control** so the whole team has live visibility.
4. **`post-agent-progress`** (`issueKey: string`, `stage: "planning" | "coding" | "testing" | "pr-ready" | "blocked"`, `summary: string`, `prUrl?: string`, `testResults?: string`, `addComment?: boolean`)
   - Updates the Forge session stage, records verification evidence and PR URL, and optionally appends a structured progress comment on the Jira ticket.
5. **`get-team-agent-activity`** (`projectKey?: string`)
   - Lists all active and recent Velageist agent sessions across the project.

## Standard Workflow for Coding Agents

1. **Pull full context first**: Call `get-issue-context-bundle` with the Jira `issueKey` (e.g. `KAN-1`) before writing code. Check the `readiness.missing` array — if critical acceptance criteria are missing, flag them clearly before making risky assumptions.
2. **Isolate work in a worktree**: Use the suggested branch name (`chat/<issueKey>-<slug>`, e.g. `chat/kan-1-add-health-check`) inside an isolated Git worktree.
3. **Register your session**: Call `register-agent-session` immediately after forming your implementation plan.
4. **Verify before reporting**: Run unit tests, typechecks, and linters locally and capture exact output.
5. **Report back with evidence**: Call `post-agent-progress` with `stage: "pr-ready"` (or `"blocked"`), `testResults`, `prUrl`, and `addComment: true`.
