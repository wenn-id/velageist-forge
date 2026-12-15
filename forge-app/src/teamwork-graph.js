import api from '@forge/api';
import {
  buildConfluencePageAri,
  buildJiraIssueAri,
  buildUserAri,
  isAuthOrConsentError,
  normalizeConfluenceGraphData,
  normalizeIssueGraphData,
} from './twg-helpers';

const ECHO_QUERY = `
  query velageist_twgEcho {
    echo(myString: "velageist-twg-ok")
  }
`;

const ISSUE_GOALS_QUERY = `
  query velageist_issueGoals($issueAri: ID!) {
    jiraWorkItemGoals(id: $issueAri, first: 10) {
      edges {
        node {
          __typename
          ... on AtlassianGoal {
            id
            key
            name
            url
          }
        }
      }
    }
  }
`;

const ISSUE_HIERARCHY_QUERY = `
  query velageist_issueHierarchy($issueAri: ID!) {
    jiraWorkItemHierarchy(id: $issueAri, first: 12) {
      edges {
        node {
          __typename
          ... on JiraWorkItem {
            id
            key
            summary
            webUrl
            status {
              name
            }
          }
        }
      }
    }
  }
`;

const ISSUE_DEV_ARTIFACTS_QUERY = `
  query velageist_issueDevArtifacts($issueAri: ID!) {
    jiraWorkItemDevelopmentArtifacts(id: $issueAri, first: 15) {
      edges {
        node {
          __typename
          ... on ExternalPullRequest {
            id
            title
            displayName
            status
            url
          }
          ... on ExternalBranch {
            id
            name
            displayName
            url
          }
          ... on ExternalCommit {
            id
            hash
            message
            displayName
            url
          }
          ... on ExternalBuild {
            id
            buildNumber
            displayName
            buildState: state
            url
          }
          ... on ExternalDeployment {
            id
            displayName
            label
            deploymentState: state
            url
          }
          ... on ExternalRepository {
            id
            name
            displayName
            url
          }
        }
      }
    }
  }
`;

const USER_TEAMS_QUERY = `
  query velageist_userTeams($userAri: ID!) {
    atlassianUserInTeams(userId: $userAri, first: 10) {
      edges {
        node {
          __typename
          ... on AtlassianTeam {
            id
            displayName
            description
            profileUrl
          }
        }
      }
    }
  }
`;

const USER_ASSIGNED_WORK_QUERY = `
  query velageist_userAssignedWork($userAri: ID!) {
    atlassianUserAssignedJiraWorkItems(userId: $userAri, first: 12) {
      edges {
        node {
          __typename
          ... on JiraWorkItem {
            id
            key
            summary
            webUrl
            status {
              name
            }
          }
        }
      }
    }
  }
`;

const USER_CONTENT_QUERY = `
  query velageist_userContent($userAri: ID!) {
    atlassianUserContent(userId: $userAri, first: 10) {
      edges {
        node {
          __typename
          ... on ConfluencePage {
            id
            title
            status
            webUrl
          }
        }
      }
    }
  }
`;

const PAGE_LINKED_PAGES_QUERY = `
  query velageist_pageLinkedPages($pageAri: ID!) {
    confluencePageLinkedConfluencePages(id: $pageAri, first: 10) {
      edges {
        node {
          __typename
          ... on ConfluencePage {
            id
            title
            status
            webUrl
          }
        }
      }
    }
  }
`;

async function runUserGraphQuery(query, variables, operationName) {
  try {
    const res = await api.asUser().requestTeamworkGraph(query, variables, operationName);
    if (!res.ok) {
      return {
        ok: false,
        data: null,
        error: `${operationName}: HTTP ${res.status}`,
      };
    }
    const json = await res.json();
    const gqlErrors = Array.isArray(json?.errors)
      ? json.errors.map(e => `${operationName}: ${isAuthOrConsentError([e.message, e.extensions?.code]) ? 'permission required' : 'GraphQL error'}`)
      : [];
    return {
      ok: gqlErrors.length === 0,
      data: json?.data || null,
      error: gqlErrors[0] || null,
    };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: `${operationName}: ${isAuthOrConsentError([err?.message, err?.status]) ? 'permission required' : 'Teamwork Graph call failed'}`,
    };
  }
}

/**
 * Fetches live Teamwork Graph context for a Jira issue and/or Atlassian user.
 * Note: Atlassian Teamwork Graph requires user context (`api.asUser()`).
 */
export async function fetchTeamworkGraphContext({ cloudId, issueId, accountId }) {
  const issueAri = buildJiraIssueAri(cloudId, issueId);
  const userAri = buildUserAri(accountId);
  const errors = [];

  const echoRes = await runUserGraphQuery(ECHO_QUERY, {}, 'velageist_twgEcho');
  const echoOk = Boolean(echoRes.ok && echoRes.data?.echo === 'velageist-twg-ok');
  if (echoRes.error) errors.push(echoRes.error);

  const issueData = {};
  const userData = {};

  const jobs = [];
  function collect(query, variables, operation, field, target) {
    jobs.push(runUserGraphQuery(query, variables, operation).then(result => {
      const connection = result.data?.[field];
      if (result.ok && Array.isArray(connection?.edges)) {
        target[field] = connection;
      } else {
        errors.push(result.error || operation + ': missing connection');
      }
    }));
  }
  if (issueAri) {
    collect(ISSUE_GOALS_QUERY, { issueAri }, 'velageist_issueGoals', 'jiraWorkItemGoals', issueData);
    collect(ISSUE_HIERARCHY_QUERY, { issueAri }, 'velageist_issueHierarchy', 'jiraWorkItemHierarchy', issueData);
    collect(ISSUE_DEV_ARTIFACTS_QUERY, { issueAri }, 'velageist_issueDevArtifacts', 'jiraWorkItemDevelopmentArtifacts', issueData);
  } else if (issueId) {
    errors.push('Missing Jira site context');
  }
  if (userAri) {
    collect(USER_TEAMS_QUERY, { userAri }, 'velageist_userTeams', 'atlassianUserInTeams', userData);
    collect(USER_ASSIGNED_WORK_QUERY, { userAri }, 'velageist_userAssignedWork', 'atlassianUserAssignedJiraWorkItems', userData);
    collect(USER_CONTENT_QUERY, { userAri }, 'velageist_userContent', 'atlassianUserContent', userData);
  }
  await Promise.all(jobs);

  return {
    issueAri,
    userAri,
    ...normalizeIssueGraphData({ echoOk, issueData, userData, errors }),
  };
}

/**
 * Queries Teamwork Graph for linked Confluence pages from a Confluence page ARI.
 */
export async function fetchConfluenceLinkedGraph({ cloudId, pageId }) {
  const pageAri = buildConfluencePageAri(cloudId, pageId);
  if (!pageAri) return { status: 'skipped', pageAri: null, linkedPages: [], error: null };

  const res = await runUserGraphQuery(
    PAGE_LINKED_PAGES_QUERY,
    { pageAri },
    'velageist_pageLinkedPages'
  );
  const valid = res.ok && Array.isArray(res.data?.confluencePageLinkedConfluencePages?.edges);
  const linkedPages = valid ? normalizeConfluenceGraphData(res.data) : [];
  const status = valid
    ? (linkedPages.length ? 'connected' : 'empty')
    : res.error && isAuthOrConsentError([res.error])
      ? 'consent-needed'
      : 'unavailable';
  return {
    status,
    pageAri,
    linkedPages,
    error: res.error,
  };
}
