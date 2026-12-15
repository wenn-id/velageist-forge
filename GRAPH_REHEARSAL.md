# Teamwork Graph rehearsal for Forge #8

15 December 2026 · Synthetic Jira issues only

**Bonus decision** — Include the Jira hierarchy example in the Teamwork Graph submission for the staging candidate. The reviewer can see a real subtask and a specific reason to inspect it before creating more work. External pull requests, builds, deployments, goals and linked pages remain unproven on this fixture.

## Live staging test on velageist-qa

Open KAN-4 and use the Velageist panel marked STG (2.1.0). The site also has a production panel. Refresh after changing a subtask.

| Step | Graph | Pre-Flight Risk |
| --- | --- | --- |
| Create KAN-4 with no children | CONNECTED, zero related items | No related work returned. Continue with the Jira risk assessment. |
| Add the Jira subtask KAN-5, then reload KAN-4 | CONNECTED, one related item matching the key, title and Idea status | Check KAN-5 for overlapping work before creating tasks. |

The displayed risk stayed Medium. The guidance asks for human review. It neither changes the score nor blocks task creation. The Graph tab counts issue nodes. The overall count inside the panel includes viewer context, so three total nodes here correspond to one issue relationship.

![Staging result](docs/graph/Forge-8-graph.png)
![Staging recommendation](docs/graph/Forge-8-risk.png)

### Trace

The issue panel loads Jira independently. Its getGraphContext resolver passes the site and issue IDs to fetchTeamworkGraphContext. The user-scoped request in forge-app/src/teamwork-graph.js includes this selection (identifiers and URLs omitted).

~~~graphql
query velageist_issueHierarchy($issueAri: ID!) {
  jiraWorkItemHierarchy(id: $issueAri, first: 12) {
    edges { node { ... on JiraWorkItem { key summary status { name } } } }
  }
}
~~~

Sanitized reconstruction of the visible result, using the query shape. No raw response was recorded.

~~~json
{"jiraWorkItemHierarchy":{"edges":[{"node":{"key":"KAN-5","summary":"QA8 synthetic delivery window validation","status":{"name":"Idea"}}}]}}
~~~

In forge-app/src/twg-helpers.js, graphPreflight takes unique hierarchy keys and labels the source “Teamwork Graph · jiraWorkItemHierarchy”. A hierarchy row alone does not establish direction. Jira independently showed KAN-5 as a subtask. The query is limited to 12 edges visible to the caller. An empty result cannot rule out other related work.

Pre-Flight Risk and Dispatch JSON use the same review. With site and issue IDs, the user-scoped getIssueContextBundle also returns graphReview. The app-authenticated webtrigger skips Graph. Bundle and dispatch behavior were verified locally.

## Live production baseline on velageist-clean

Keys are site-specific. Here KAN-5 is a separate parent. The seeded KAN-10 matched the title “QA8 synthetic parcel hierarchy check” in a four-item hierarchy. Control KAN-9 returned zero. Both panels displayed PARTIAL on 4.1.0 because build and deployment state fields had conflicting GraphQL types. Staging uses separate aliases and returned an empty development-artifact list without that error. Production was unchanged.

![Linked baseline](docs/graph/Forge-8-linked.png)
![Unlinked baseline](docs/graph/Forge-8-control.png)

## Local tests and limits

Run npm test and bun --no-install test/ui-check.mjs from forge-app. All 58 tests passed and the UI check exited successfully. The following cases use simulated responses. The live account already had access, so a real consent decline remains untested.

| Input | Expected behavior with Jira still available |
| --- | --- |
| Successful empty edges | Show empty guidance and no related keys. |
| Permission denial (403) | Request a permissions check and continue with Jira. |
| Service unavailable (503) | State that the check failed and recommend manual review. |
| One failed connection | Keep successful sections and identify the failed section. |

Forge lint for staging reported zero errors and one app.rovo manifest warning. Resolve that separate compatibility warning before 5 January 2027.
