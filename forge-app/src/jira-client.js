import api, { route } from '@forge/api';
import {
  appendSpecTemplateToAdf,
  buildAdfContextCoachComment,
  buildAdfShipReportComment,
  extractAdfText,
} from './adf';
import { discoverConfluenceDocs } from './confluence-client';
import {
  computeReadiness,
  projectKeyFromIssue,
  selectTransitionTarget,
  slugifyBranch,
} from './readiness';
import { analyzeIssueRisk } from './risk-engine';

function jiraClient(useAppAuth) {
  return useAppAuth ? api.asApp() : api.asUser();
}

async function fetchRemoteLinks(issueKey, useAppAuth) {
  try {
    const res = await jiraClient(useAppAuth).requestJira(
      route`/rest/api/3/issue/${issueKey}/remotelink`
    );
    if (!res.ok) return [];
    const links = await res.json();
    if (!Array.isArray(links)) return [];
    return links.slice(0, 6).map((l) => ({
      title: l.object?.title || l.object?.url || 'Reference',
      url: l.object?.url || '',
    }));
  } catch {
    return [];
  }
}

export async function fetchIssueDetails(
  issueKey,
  { useAppAuth = false, discoverConfluence = true } = {}
) {
  const client = jiraClient(useAppAuth);
  const response = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,priority,labels,issuelinks,comment,assignee,issuetype,updated`
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Failed to fetch Jira issue ${issueKey} (${response.status}): ${body}`);
  }

  const data = await response.json();
  const fields = data.fields || {};
  const comments = (fields.comment?.comments || []).slice(-5).map((c) => ({
    author: c.author?.displayName || 'Unknown',
    created: c.created,
    body: extractAdfText(c.body).trim(),
  }));

  const linkedIssues = (fields.issuelinks || []).map((link) => {
    const target = link.outwardIssue || link.inwardIssue;
    return {
      relation: link.outwardIssue ? link.type?.outward : link.type?.inward,
      key: target?.key,
      summary: target?.fields?.summary,
      status: target?.fields?.status?.name,
    };
  });

  const [remoteLinks, confluenceRes] = await Promise.all([
    fetchRemoteLinks(data.key, useAppAuth),
    discoverConfluence
      ? discoverConfluenceDocs(data.key, fields.summary || '', { useAppAuth })
      : Promise.resolve({ status: 'disabled', docs: [] }),
  ]);

  const descriptionText = extractAdfText(fields.description).trim();
  const branchSlug = slugifyBranch(data.key, fields.summary);

  const issue = {
    issueId: String(data.id || ''),
    issueKey: data.key,
    projectKey: projectKeyFromIssue(data.key),
    issueType: fields.issuetype?.name || 'Task',
    summary: fields.summary || '',
    description: descriptionText,
    rawDescriptionAdf: fields.description || null,
    status: fields.status?.name || 'Unknown',
    priority: fields.priority?.name || 'Medium',
    assignee: fields.assignee?.displayName || 'Unassigned',
    assigneeAccountId: fields.assignee?.accountId || null,
    labels: fields.labels || [],
    updated: fields.updated || null,
    linkedIssues,
    remoteLinks,
    confluenceDocs: confluenceRes.docs,
    confluenceStatus: confluenceRes.status,
    recentComments: comments,
    suggestedBranchSlug: branchSlug,
    suggestedBranchName: `chat/${branchSlug}`,
  };

  const readiness = computeReadiness(issue);
  const issueWithReadiness = { ...issue, readiness };
  return {
    ...issueWithReadiness,
    risk: analyzeIssueRisk(issueWithReadiness),
  };
}

export async function searchJiraIssuesViaJql({ jql, maxResults = 25, useAppAuth = false }) {
  const client = jiraClient(useAppAuth);
  const response = await client.requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      jql,
      maxResults,
      fields: ['summary', 'description', 'status', 'priority', 'labels', 'assignee', 'issuetype', 'updated'],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Jira JQL search failed (${response.status}): ${body}`);
  }

  return response.json();
}

export async function transitionJiraIssue(issueKey, targetIntent, { useAppAuth = false } = {}) {
  try {
    const client = jiraClient(useAppAuth);
    const listRes = await client.requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
    if (!listRes.ok) {
      return { transitioned: false, reason: `transitions HTTP ${listRes.status}` };
    }
    const { transitions = [] } = await listRes.json();
    const chosen = selectTransitionTarget(transitions, targetIntent);
    if (!chosen) {
      return { transitioned: false, reason: `No matching workflow transition for ${targetIntent}` };
    }

    const postRes = await client.requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transition: { id: chosen.id } }),
    });

    if (!postRes.ok) {
      return { transitioned: false, reason: `transition POST HTTP ${postRes.status}` };
    }

    return {
      transitioned: true,
      toStatus: chosen.to?.name || chosen.name,
    };
  } catch (err) {
    return { transitioned: false, reason: err?.message || 'Transition error' };
  }
}

export async function postShipReportComment(issueKey, reportFields, { useAppAuth = false } = {}) {
  const adf = buildAdfShipReportComment(reportFields);
  const res = await jiraClient(useAppAuth).requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adf }),
  });
  return res.ok;
}

export async function enrichJiraIssueSpec(
  issueKey,
  { acceptanceCriteria, testPlan, useAppAuth = false } = {}
) {
  const details = await fetchIssueDetails(issueKey, { useAppAuth, discoverConfluence: false });
  const updatedAdf = appendSpecTemplateToAdf(details.rawDescriptionAdf, {
    issueKey: details.issueKey,
    summary: details.summary,
    acceptanceCriteria,
    testPlan,
  });

  const res = await jiraClient(useAppAuth).requestJira(route`/rest/api/3/issue/${details.issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { description: updatedAdf } }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to enrich Jira issue ${details.issueKey} (${res.status}): ${body}`);
  }

  return fetchIssueDetails(details.issueKey, { useAppAuth, discoverConfluence: true });
}

export async function updateReadinessLabels(issueKey, score, { useAppAuth = false } = {}) {
  const details = await fetchIssueDetails(issueKey, { useAppAuth, discoverConfluence: false });
  const existing = details.labels || [];
  const stripped = existing.filter(
    (l) => l !== 'velageist-ready' && l !== 'velageist-needs-context'
  );
  const targetLabel =
    score >= 80 ? 'velageist-ready' : score < 50 ? 'velageist-needs-context' : null;
  const nextLabels = targetLabel ? [...stripped, targetLabel] : stripped;

  const unchanged =
    nextLabels.length === existing.length && nextLabels.every((l) => existing.includes(l));
  if (unchanged) {
    return { updated: false, label: targetLabel };
  }

  const res = await jiraClient(useAppAuth).requestJira(route`/rest/api/3/issue/${details.issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { labels: nextLabels } }),
  });

  return { updated: res.ok, label: targetLabel };
}

export async function postContextCoachComment(issueKey, { score, missing }, { useAppAuth = false } = {}) {
  const adf = buildAdfContextCoachComment({ issueKey, score, missing });
  const res = await jiraClient(useAppAuth).requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adf }),
  });
  return res.ok;
}

export async function attachRemoteLinkToJira(issueKey, { title, url }, { useAppAuth = false } = {}) {
  const res = await jiraClient(useAppAuth).requestJira(
    route`/rest/api/3/issue/${issueKey}/remotelink`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        globalId: `velageist-confluence:${url}`,
        object: {
          url,
          title: `Confluence Spec: ${title}`,
        },
      }),
    }
  );
  return res.ok;
}

export async function createLinkedChildTasks(
  parentIssueKey,
  subtasks,
  { useAppAuth = false } = {}
) {
  const projectKey = projectKeyFromIssue(parentIssueKey);
  const client = jiraClient(useAppAuth);
  const created = [];

  for (const item of (subtasks || []).slice(0, 5)) {
    const body = {
      fields: {
        project: { key: projectKey },
        summary: String(item.summary || 'Velageist follow-up task').slice(0, 200),
        issuetype: { name: 'Task' },
        labels: ['velageist-decomposed'],
        description: {
          type: 'doc',
          version: 1,
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: String(item.description || '') }],
            },
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: `Acceptance criteria: Complete cleanly in an isolated worktree and verify tests pass for parent issue ${parentIssueKey}.`,
                },
              ],
            },
          ],
        },
      },
    };

    const res = await client.requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const data = await res.json();
      created.push({ key: data.key, summary: body.fields.summary });

      // Link the newly created task back to the parent issue cleanly
      await client
        .requestJira(route`/rest/api/3/issueLink`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: { name: 'Relates' },
            inwardIssue: { key: data.key },
            outwardIssue: { key: parentIssueKey },
          }),
        })
        .catch(() => null);
    }
  }

  return created;
}
