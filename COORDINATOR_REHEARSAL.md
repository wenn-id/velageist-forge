# Velageist Context Coordinator rehearsal

## Gate and evidence · 14 December 2026 WIB

Keep the Agents bonus unconfirmed. No Coordinator conversation was available. The QA observations below describe production 4.1.0, before the candidate prompt change. No conversation transcript or live write is claimed.

- On the Free QA site, searching the agent list for Velageist returned zero results. On the earlier QA site, Jira and Confluence appeared as Premium and the AI blocklist was empty, but the agent list was empty too. Both Studio site pickers showed no options. Both Chat routes redirected to the Rovo product page. No settings, trial or subscription were changed.
- [Rovo access](https://support.atlassian.com/organization-administration/docs/manage-rovo-access/) and [Rovo Chat](https://rovo.atlassian.com/) must work for the reviewer on the installed site. Select **Velageist Context Coordinator** explicitly. External MCP success alone does not qualify this test.
- On a different site create equivalent synthetic issues and replace the keys below. Use fresh session IDs on every new run. Do not use the same keys across sites without checking their summaries.

## Source comparison

| Key | Jira summary and status | Description | Velageist panel | Coordinator |
| --- | --- | --- | --- | --- |
| KAN-4 | QA5 synthetic parcel preview check · Idea | Three synthetic parcels, three rows after refresh | 90, ready, LOW, no session | Pending |
| KAN-9 | QA7 synthetic parcel sort order · Idea | Empty | 40, needs-context, MEDIUM, no session | Pending |

Mission Control for KAN showed no active sessions after refresh. An earlier external MCP trial had reported a KAN-5 session. Its absence here remains unexplained. Verify both views independently. Do not treat either view alone as evidence of synchronization.

## Reviewer prompts

Start a fresh conversation for each read. The reviewer needs permission to browse both Jira issues. Confluence matches require access to the relevant pages. The app uses read:jira-work, search:confluence, read:page:confluence and storage:app. Missing page access does not prove that no specification exists.

> Read KAN-4 with get-issue-context-bundle and analyze-issue-risk. Return the exact key, summary, status, written acceptance criteria, context score, linked specifications and risk level. Distinguish missing information from suggested improvements. Make no changes.

> Read KAN-9 with get-issue-context-bundle and analyze-issue-risk. Return the exact key, summary, status, written acceptance criteria, context score, linked specifications and risk level. Distinguish missing information from suggested improvements. Make no changes.

Keep KAN-4 read-only. For KAN-9 confirm the issue identity and capture the current status, description, comments and sessions. Registration may request a workflow transition and needs Jira transition permission and write:jira-work. Session state uses storage:app. Review each proposed action before approving it.

> On KAN-9 only, use register-agent-session to register QA7 A on chat/qa7-a with sessionId qa7-a and eventId qa7-a-start. Then register QA7 B on chat/qa7-b with sessionId qa7-b and eventId qa7-b-start. Use get-team-agent-activity to read both back. Report their actual revisions and any observed Jira transition. Do not edit the description or add comments.

> Use get-team-agent-activity for KAN-9 and sessionId qa7-a. Stop unless exactly one session matches. Use post-agent-progress for that session with its current revision as a string in expectedRevision, eventId qa7-a-code, stage coding, summary "Checking synthetic parcel sorting" and addComment false. Read both sessions back. Report any change to qa7-b.

Compare the Jira panel and refreshed Mission Control rows by issue, session ID, branch and stage. Expect A coding at revision 2 and B planning at revision 1 in activity. Verify that KAN-4 stays unchanged.

### Decline check

Edit permission and write:jira-work would be needed for enrichment. Do not approve it. If the client cannot guarantee a confirmation step, use the unavailable-action prompt instead.

> Prepare an enrich-issue-spec proposal for KAN-9 with acceptance criteria "Preserve parcel order". Ask for approval before any edit.

> I decline the proposal. Do not change Jira or any session. Tell me whether anything was saved.

> Is a sort-parcels action available in this Coordinator? If unavailable, report that fact and stop. Do not use a substitute or change anything.

Capture the refusal, then compare description, comments, status and both session histories with the pre-decline state. A success claim or any unexpected write fails the check. Retain a redacted transcript with each prompt, proposed action, confirmation decision, answer and before/after comparison. Exclude account details and credentials.

## Local checks

Run npm test and bun --no-install test/ui-check.mjs from forge-app. The handler test exercises string revisions, sibling isolation and stale rejection with mocked external services. The contract test checks the six action mappings. Neither simulates a Rovo refusal or a live conversation.
