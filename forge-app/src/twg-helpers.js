/**
 * Pure ARI builders and Teamwork Graph GraphQL response normalizers.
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
        status: 'UNKNOWN',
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
        status: node.buildState || node.state || 'UNKNOWN',
        url: node.url || '',
      };
    case 'ExternalDeployment':
      return {
        kind: 'deployment',
        id: node.id,
        title: node.displayName || node.label || 'Deployment',
        status: node.deploymentState || node.state || 'UNKNOWN',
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
    .filter((n) => n.key && (!n.__typename || n.__typename === 'JiraWorkItem'))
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

  const available = {
    goals: Array.isArray(issueData?.jiraWorkItemGoals?.edges),
    hierarchy: Array.isArray(issueData?.jiraWorkItemHierarchy?.edges),
    devArtifacts: Array.isArray(issueData?.jiraWorkItemDevelopmentArtifacts?.edges),
    teams: Array.isArray(userData?.atlassianUserInTeams?.edges),
    assignedWork: Array.isArray(userData?.atlassianUserAssignedJiraWorkItems?.edges),
    userPages: Array.isArray(userData?.atlassianUserContent?.edges),
  };
  let status = totalConnectedNodes ? 'connected' : 'empty';
  if (!Object.values(available).some(Boolean)) status = 'unavailable';
  else if (errors.length || !echoOk) status = 'partial';
  if (isAuthOrConsentError(errors)) status = 'consent-needed';

  return {
    status,
    available,
    echoOk: Boolean(echoOk),
    goals,
    hierarchy,
    devArtifacts,
    teams,
    assignedWork,
    userPages,
    counts: {
      totalConnectedNodes,
      issueNodes: available.goals && available.hierarchy && available.devArtifacts
        ? goals.length + hierarchy.length + devArtifacts.length : null,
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

/** Only issue relationships can inform the overlap check. Viewer data stays private. */
export function graphPreflight(graph) {
  const relatedKeys = [...new Set((graph?.hierarchy || []).map(row => row.key).filter(Boolean))];
  const status = graph?.available?.hierarchy
    ? (relatedKeys.length ? 'connected' : 'empty')
    : graph?.status === 'consent-needed' ? 'consent-needed' : 'unavailable';
  const guidance = {
    connected: 'Check ' + relatedKeys.join(', ') + ' for overlapping work before creating tasks.',
    empty: 'No related work returned. Continue with the Jira risk assessment.',
    'consent-needed': 'Check Graph permissions. Continue with Jira while access is pending.',
    unavailable: 'Related work could not be checked. Review Jira links manually.',
  };
  return { source: 'Teamwork Graph · jiraWorkItemHierarchy', status, relatedKeys, guidance: guidance[status] };
}
