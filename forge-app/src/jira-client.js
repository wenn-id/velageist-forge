import api, { route } from '@forge/api';
import { appendSpecTemplateToAdf, buildAdfShipReportComment, extractAdfText } from './adf';
import { discoverConfluenceDocs } from './confluence-client';
import {
  computeReadiness,
  projectKeyFromIssue,
  selectTransitionTarget,
  slugifyBranch,
} from './readiness';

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
    issueKey: data.key,
    projectKey: projectKeyFromIssue(data.key),
    issueType: fields.issuetype?.name || 'Task',
    summary: fields.summary || '',
    description: descriptionText,
    rawDescriptionAdf: fields.description || null,
    status: fields.status?.name || 'Unknown',
    priority: fields.priority?.name || 'Medium',
    assignee: fields.assignee?.displayName || 'Unassigned',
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

  return {
    ...issue,
    readiness: computeReadiness(issue),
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
