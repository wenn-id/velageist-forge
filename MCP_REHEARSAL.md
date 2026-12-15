# Forge #6 · External MCP rehearsal

14 December 2026 WIB · Forge production 4.1.0 · disposable Jira and Confluence site · Node 24.18.0 · MCP TypeScript SDK 1.32.2

## Result

A fresh Streamable HTTP client discovered all ten action keys unchanged and invoked all ten through Atlassian MCP. The progress retry had one effect. The MCP demonstration is reproducible with an administrator and OAuth. Demonstrate Graph as partial data only. These calls used an administrator account and do not establish that a non-admin reviewer has identical permissions.

## Sanitized transcript

1. Follow the [bridge skill](skills/velageist-atlassian-bridge/SKILL.md). Without consent the connection returned Unauthorized and an Atlassian OAuth redirect. The SDK did not reach a tool handler. For recovery, check both product entries, reconnect and authorize the intended site.
2. With only the Jira entry enabled, discovery returned -32014. With both entries enabled and a fresh authorization, tools/list returned the ten names below. One later call also returned -32014. The observations do not establish whether propagation or product selection caused it.
3. Create a synthetic Feature about a parcel schema migration and production rollout. Use the assigned issue key in place of KAN-5 and a fresh session ID. No real project data or delivery claims are required.

| Action | Test input | Observed result and Jira effect |
| --- | --- | --- |
| get-issue-context-bundle | issueKey KAN-5 | Idea, score 40, high risk, no sessions. Read only. |
| search-project-issues | jql key = KAN-5, maxResults 1 | One matching issue, score 25 on the search projection. Read only. |
| analyze-issue-risk | issueKey KAN-5 | High risk, readiness 40. Read only. |
| get-teamwork-graph-context | issueKey KAN-5 | Two successful responses with status partial, including counts and errors fields. No complete graph claimed. Read only. |
| enrich-issue-spec | KAN-5, acceptanceCriteria for a preview, testPlan for a disposable fixture | One specification update returned score 90 and medium risk. |
| register-agent-session | KAN-5, sessionId qa6-parcel-01, eventId qa6-start-01, agentName QA6 Local, branchName chat/kan-5-qa6 | Registered planning revision 1. Jira moved to In Progress. |
| get-team-agent-activity | KAN-5 and qa6-parcel-01 | One matching session before and after replay. Read only. |
| post-agent-progress | Payload below, twice | First call recorded coding at revision 2. Second returned replayed=true at revision 2. No comment. |
| audit-project-readiness | projectKey KAN | Returned readiness, session and verified-ship metrics. Read only. |
| decompose-issue-tasks | issueKey KAN-5 | Initial -32014. Verified zero links and no newer issues before retrying. Retry created three tasks. JQL linkedIssues confirmed KAN-6, KAN-7 and KAN-8. |

## Replay evidence

```json
{"issueKey":"KAN-5","sessionId":"qa6-parcel-01","eventId":"qa6-code-01","expectedRevision":"1","stage":"coding","summary":"QA6 synthetic preview rehearsal","addComment":false}
```

Final activity contained exactly planning revision 1 and coding revision 2. The two context scores from search and full fetch differ. Use the same tool before and after enrichment.

Both product entries started disabled and were returned to disabled individually. All three temporary client grants were removed and the local processes stopped. Synthetic tickets and session history remain available for review.
