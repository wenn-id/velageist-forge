/**
 * Pure ARI builders and Teamwork Graph GraphQL response normalizers.
 * Field shapes verified against https://velageist.atlassian.net/gateway/api/graphql/twg/schema.
 */

export function buildJiraIssueAri(cloudId, issueId) {
  const c = String(cloudId || '').trim();
  const i = String(issueId || '').trim();
  if (!c || !i) return null;
  return `ari:cloud:jira:${c}:issue/${i}`;
}

export function buildUserAri(accountId) {
  const a = String(accountId || '').trim();
  if (!a) return null;
  if (a.startsWith('ari:cloud:identity::user/')) return a;
  return `ari:cloud:identity::user/${a}`;
}

export function buildConfluencePageAri(cloudId, pageId) {
  const c = String(cloudId || '').trim();
  const p = String(pageId || '').trim();
  if (!c || !p) return null;
  return `ari:cloud:confluence:${c}:page/${p}`;
}

function edgeNodes(connection) {
  if (!connection || !Array.isArray(connection.edges)) return [];
  return connection.edges.map((e) => e?.node).filter(Boolean);
}

export function normalizeDevArtifact(node) {
  if (!node || !node.__typename) return null;
  switch (node.__typename) {
    case 'ExternalPullRequest':
      return {
        kind: 'pull-request',
        id: node.id,
        title: node.title || node.displayName || 'Pull Request',
        status: node.status || 'UNKNOWN',
        url: node.url || '',
      };
    case 'ExternalBranch':
      return {
        kind: 'branch',
        id: node.id,
        title: node.name || node.displayName || 'Branch',
        status: 'ACTIVE',
        url: node.url || '',
      };
    case 'ExternalCommit':
      return {
        kind: 'commit',
        id: node.id,
        title: (node.message || node.displayName || node.hash || 'Commit').split('\n')[0].slice(0, 100),
        status: node.hash ? String(node.hash).slice(0, 7) : 'COMMIT',
        url: node.url || '',
      };
    case 'ExternalBuild':
      return {
        kind: 'build',
        id: node.id,
        title: node.displayName || (node.buildNumber ? `Build #${node.buildNumber}` : 'Build'),
        status: node.state || 'UNKNOWN',
        url: node.url || '',
      };
    case 'ExternalDeployment':
      return {
        kind: 'deployment',
        id: node.id,
        title: node.displayName || node.label || 'Deployment',
        status: node.state || 'UNKNOWN',
        url: node.url || '',
      };
    case 'ExternalRepository':
      return {
        kind: 'repository',
        id: node.id,
        title: node.name || node.displayName || 'Repository',
        status: 'REPO',
        url: node.url || '',
      };
    default:
      return null;
  }
}

export function isAuthOrConsentError(errors = []) {
  return errors.some((e) =>
    /401|403|unauthori|forbidden|scope|consent|permission/i.test(String(e))
  );
}

export function normalizeIssueGraphData({ echoOk, issueData, userData, errors = [] }) {
  const goals = edgeNodes(issueData?.jiraWorkItemGoals)
    .filter((n) => n.__typename === 'AtlassianGoal' || n.name)
    .map((g) => ({
      id: g.id,
      key: g.key || '',
      name: g.name || 'Goal',
      url: g.url || '',
    }));

  const hierarchy = edgeNodes(issueData?.jiraWorkItemHierarchy)
    .filter((n) => n.__typename === 'JiraWorkItem' || n.key)
    .map((w) => ({
      id: w.id,
      key: w.key || '',
      summary: w.summary || '',
      status: w.status?.name || 'Unknown',
      url: w.webUrl || '',
    }));

  const devArtifacts = edgeNodes(issueData?.jiraWorkItemDevelopmentArtifacts)
    .map(normalizeDevArtifact)
    .filter(Boolean);

  const teams = edgeNodes(userData?.atlassianUserInTeams)
    .filter((n) => n.__typename === 'AtlassianTeam' || n.displayName)
    .map((t) => ({
      id: t.id,
      displayName: t.displayName || 'Team',
      description: t.description || '',
      url: t.profileUrl || '',
    }));

  const assignedWork = edgeNodes(userData?.atlassianUserAssignedJiraWorkItems)
    .filter((n) => n.__typename === 'JiraWorkItem' || n.key)
    .map((w) => ({
      id: w.id,
      key: w.key || '',
      summary: w.summary || '',
      status: w.status?.name || 'Unknown',
      url: w.webUrl || '',
    }));

  const userPages = edgeNodes(userData?.atlassianUserContent)
    .filter((n) => n.__typename === 'ConfluencePage')
    .map((p) => ({
      id: p.id,
      title: p.title || 'Confluence Page',
      status: p.status || 'current',
      url: p.webUrl || '',
    }));

  const totalConnectedNodes =
    goals.length +
    hierarchy.length +
    devArtifacts.length +
    teams.length +
    assignedWork.length +
    userPages.length;

  const hasAuthError = isAuthOrConsentError(errors);
  const status = hasAuthError
    ? 'consent-needed'
    : echoOk && errors.length === 0
      ? 'connected'
      : echoOk || totalConnectedNodes > 0
        ? 'partial'
        : 'unavailable';

  return {
    status,
    echoOk: Boolean(echoOk),
    goals,
    hierarchy,
    devArtifacts,
    teams,
    assignedWork,
    userPages,
    counts: {
      totalConnectedNodes,
      goals: goals.length,
      hierarchy: hierarchy.length,
      devArtifacts: devArtifacts.length,
      teams: teams.length,
      assignedWork: assignedWork.length,
      userPages: userPages.length,
    },
    errors: errors.slice(0, 5),
  };
}

export function normalizeConfluenceGraphData(pageData) {
  return edgeNodes(pageData?.confluencePageLinkedConfluencePages)
    .filter((n) => n.__typename === 'ConfluencePage' || n.title)
    .map((p) => ({
      id: p.id,
      title: p.title || 'Confluence Page',
      status: p.status || 'current',
      url: p.webUrl || '',
    }));
}
