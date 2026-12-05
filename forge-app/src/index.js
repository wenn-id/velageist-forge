import crypto from 'node:crypto';
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const panelResolver = new Resolver();
const missionResolver = new Resolver();

const VALID_STAGES = new Set(['planning', 'coding', 'testing', 'pr-ready', 'blocked']);
const BRIDGE_TOKEN_SECRET_KEY = 'velageist-bridge-token';
const ALL_SESSIONS_INDEX_KEY = 'velageist-sessions-index';

function sessionKey(issueKey) {
  return `velageist-session:${String(issueKey).trim().toUpperCase()}`;
}

function projectKeyFromIssue(issueKey) {
  const parts = String(issueKey || '').trim().toUpperCase().split('-');
  return parts.length > 1 ? parts[0] : 'GENERAL';
}

function slugifyBranch(issueKey, summary) {
  const cleanKey = String(issueKey || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cleanSummary = String(summary || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/, '');
  return cleanSummary ? `${cleanKey}-${cleanSummary}` : cleanKey;
}

function extractAdfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text' && typeof node.text === 'string') return node.text;
  if (node.type === 'hardBreak') return '\n';
  if (Array.isArray(node.content)) {
    const joined = node.content.map(extractAdfText).join('');
    if (['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock'].includes(node.type)) {
      return `${joined}\n`;
    }
    return joined;
  }
  return '';
}

function buildAdfComment(title, lines) {
  const content = [
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: title }],
    },
    ...lines.filter(Boolean).map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  ];
  return {
    type: 'doc',
    version: 1,
    content,
  };
}

function computeReadiness(issue) {
  const desc = (issue.description || '').trim();
  const hasMeaningfulSummary = (issue.summary || '').trim().length >= 8;
  const hasDescription = desc.length >= 40;
  const hasAcceptanceCriteria =
    /acceptance|criteria|given\s|when\s|then\s|expected|checklist|-\s*\[|should\s|must\s/i.test(
      desc
    );
  const hasScopeSignals =
    (issue.labels?.length || 0) > 0 ||
    (issue.linkedIssues?.length || 0) > 0 ||
    (issue.recentComments?.length || 0) > 0;
  const hasPriorityOrAssignee =
    Boolean(issue.priority && issue.priority !== 'None') ||
    Boolean(issue.assignee && issue.assignee !== 'Unassigned');

  const checks = [
    { id: 'summary', label: 'Clear issue title', passed: hasMeaningfulSummary, weight: 20 },
    { id: 'description', label: 'Detailed description (>= 40 chars)', passed: hasDescription, weight: 30 },
    {
      id: 'acceptance',
      label: 'Acceptance criteria or expected behavior',
      passed: hasAcceptanceCriteria,
      weight: 30,
    },
    { id: 'signals', label: 'Labels, linked issues, or discussion context', passed: hasScopeSignals, weight: 10 },
    { id: 'ownership', label: 'Priority or assignee set', passed: hasPriorityOrAssignee, weight: 10 },
  ];

  const score = checks.reduce((sum, item) => sum + (item.passed ? item.weight : 0), 0);
  const level = score >= 80 ? 'ready' : score >= 50 ? 'partial' : 'needs-context';
  const missing = checks.filter((c) => !c.passed).map((c) => c.label);

  return { score, level, checks, missing };
}

function jiraClient(useAppAuth) {
  return useAppAuth ? api.asApp() : api.asUser();
}

async function fetchIssueDetails(issueKey, { useAppAuth = false } = {}) {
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

  const descriptionText = extractAdfText(fields.description).trim();
  const branchSlug = slugifyBranch(data.key, fields.summary);

  const issue = {
    issueKey: data.key,
    projectKey: projectKeyFromIssue(data.key),
    issueType: fields.issuetype?.name || 'Task',
    summary: fields.summary || '',
    description: descriptionText,
    status: fields.status?.name || 'Unknown',
    priority: fields.priority?.name || 'Medium',
    assignee: fields.assignee?.displayName || 'Unassigned',
    labels: fields.labels || [],
    updated: fields.updated || null,
    linkedIssues,
    recentComments: comments,
    suggestedBranchSlug: branchSlug,
    suggestedBranchName: `chat/${branchSlug}`,
  };

  return {
    ...issue,
    readiness: computeReadiness(issue),
  };
}

async function upsertSessionIndex(session) {
  const index = (await kvs.get(ALL_SESSIONS_INDEX_KEY)) || [];
  const filtered = index.filter((entry) => entry.issueKey !== session.issueKey);
  const next = [
    {
      issueKey: session.issueKey,
      projectKey: session.projectKey || projectKeyFromIssue(session.issueKey),
      agentName: session.agentName,
      branchName: session.branchName,
      stage: session.stage,
      summary: session.summary,
      prUrl: session.prUrl || '',
      testResults: session.testResults || '',
      updatedAt: session.updatedAt,
    },
    ...filtered,
  ].slice(0, 50);

  await kvs.set(ALL_SESSIONS_INDEX_KEY, next);
  return next;
}

async function removeFromSessionIndex(issueKey) {
  const normalized = String(issueKey).trim().toUpperCase();
  const index = (await kvs.get(ALL_SESSIONS_INDEX_KEY)) || [];
  const next = index.filter((entry) => entry.issueKey !== normalized);
  await kvs.set(ALL_SESSIONS_INDEX_KEY, next);
  return next;
}

async function getOrCreateBridgeToken() {
  let token = await kvs.getSecret(BRIDGE_TOKEN_SECRET_KEY);
  if (!token) {
    token = `vlg_${crypto.randomBytes(24).toString('hex')}`;
    await kvs.setSecret(BRIDGE_TOKEN_SECRET_KEY, token);
  }
  return token;
}

async function rotateBridgeToken() {
  const token = `vlg_${crypto.randomBytes(24).toString('hex')}`;
  await kvs.setSecret(BRIDGE_TOKEN_SECRET_KEY, token);
  return token;
}

function buildVelageistPrompt(issue) {
  const lines = [
    `Implement Jira issue ${issue.issueKey}: ${issue.summary}`,
    `Type: ${issue.issueType} | Priority: ${issue.priority} | Status: ${issue.status}`,
    `Suggested isolated worktree branch: ${issue.suggestedBranchName}`,
    `Context Readiness Score: ${issue.readiness.score}/100 (${issue.readiness.level})`,
  ];

  if (issue.labels?.length) {
    lines.push(`Labels: ${issue.labels.join(', ')}`);
  }
  if (issue.description) {
    lines.push(`\nDescription & Acceptance Criteria:\n${issue.description}`);
  }
  if (issue.linkedIssues?.length) {
    lines.push(
      `\nLinked Issues:\n${issue.linkedIssues
        .map((l) => `- [${l.relation}] ${l.key}: ${l.summary} (${l.status})`)
        .join('\n')}`
    );
  }
  if (issue.recentComments?.length) {
    lines.push(
      `\nRecent Jira Comments:\n${issue.recentComments
        .map((c) => `- ${c.author}: ${c.body}`)
        .join('\n')}`
    );
  }
  lines.push(
    `\nWorkflow (velageist-atlassian-bridge):\n1. Review the requirements and inspect the codebase before editing.\n2. Implement cleanly on branch ${issue.suggestedBranchName}.\n3. Run tests/typecheck and capture verification evidence.\n4. Report final stage, test output, and PR URL back to Jira via Velageist.`
  );
  return lines.join('\n');
}

export async function getIssueContextBundle(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const [issue, activeSession] = await Promise.all([
    fetchIssueDetails(issueKey, options),
    kvs.get(sessionKey(issueKey)),
  ]);

  return {
    issue,
    activeSession: activeSession || null,
    velageistDispatchPrompt: buildVelageistPrompt(issue),
  };
}

export async function searchProjectIssues(payload, options = {}) {
  const projectKey = payload?.projectKey ? String(payload.projectKey).trim().toUpperCase() : '';
  const maxResults = Math.min(Math.max(Number(payload?.maxResults) || 20, 1), 50);
  const jql =
    payload?.jql?.trim() ||
    (projectKey
      ? `project = "${projectKey}" ORDER BY updated DESC`
      : 'updated >= -30d ORDER BY updated DESC');

  const client = jiraClient(Boolean(options.useAppAuth));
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

  const data = await response.json();
  const sessionIndex = (await kvs.get(ALL_SESSIONS_INDEX_KEY)) || [];
  const sessionByKey = new Map(sessionIndex.map((s) => [s.issueKey, s]));

  const issues = (data.issues || []).map((raw) => {
    const fields = raw.fields || {};
    const description = extractAdfText(fields.description).trim();
    const base = {
      issueKey: raw.key,
      projectKey: projectKeyFromIssue(raw.key),
      issueType: fields.issuetype?.name || 'Task',
      summary: fields.summary || '',
      description,
      status: fields.status?.name || 'Unknown',
      priority: fields.priority?.name || 'Medium',
      assignee: fields.assignee?.displayName || 'Unassigned',
      labels: fields.labels || [],
      updated: fields.updated || null,
      linkedIssues: [],
      recentComments: [],
      suggestedBranchSlug: slugifyBranch(raw.key, fields.summary),
      suggestedBranchName: `chat/${slugifyBranch(raw.key, fields.summary)}`,
    };
    return {
      ...base,
      readiness: computeReadiness(base),
      activeSession: sessionByKey.get(raw.key) || null,
    };
  });

  return {
    total: issues.length,
    jql,
    issues,
  };
}

export async function registerAgentSession(payload) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const normalizedKey = String(issueKey).trim().toUpperCase();
  const now = new Date().toISOString();
  const session = {
    issueKey: normalizedKey,
    projectKey: projectKeyFromIssue(normalizedKey),
    agentName: payload.agentName || 'Velageist ACP Agent',
    branchName: payload.branchName || `chat/${normalizedKey.toLowerCase()}`,
    planSummary: payload.planSummary || '',
    stage: 'planning',
    summary: payload.planSummary || 'Agent session registered from Velageist workspace.',
    prUrl: '',
    testResults: '',
    startedAt: now,
    updatedAt: now,
    history: [
      {
        stage: 'planning',
        summary: payload.planSummary || 'Session started in isolated worktree',
        at: now,
      },
    ],
  };

  await kvs.set(sessionKey(normalizedKey), session);
  await upsertSessionIndex(session);
  return { ok: true, session };
}

export async function postAgentProgress(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const normalizedKey = String(issueKey).trim().toUpperCase();
  const now = new Date().toISOString();
  const existing = (await kvs.get(sessionKey(normalizedKey))) || {
    issueKey: normalizedKey,
    projectKey: projectKeyFromIssue(normalizedKey),
    agentName: payload.agentName || 'Velageist ACP Agent',
    branchName: payload.branchName || `chat/${normalizedKey.toLowerCase()}`,
    startedAt: now,
    history: [],
  };

  const requestedStage = String(payload.stage || 'coding').toLowerCase();
  const stage = VALID_STAGES.has(requestedStage) ? requestedStage : 'coding';
  const summary = payload.summary || `Updated stage to ${stage}`;

  const updated = {
    ...existing,
    agentName: payload.agentName || existing.agentName,
    branchName: payload.branchName || existing.branchName,
    stage,
    summary,
    prUrl: payload.prUrl !== undefined ? payload.prUrl : existing.prUrl || '',
    testResults: payload.testResults !== undefined ? payload.testResults : existing.testResults || '',
    updatedAt: now,
    history: [...(existing.history || []).slice(-11), { stage, summary, at: now }],
  };

  await kvs.set(sessionKey(normalizedKey), updated);
  await upsertSessionIndex(updated);

  let commentPosted = false;
  if (payload.addComment) {
    const adf = buildAdfComment(`Velageist Agent Update — [${stage.toUpperCase()}]`, [
      `Agent: ${updated.agentName} | Branch: ${updated.branchName}`,
      `Summary: ${summary}`,
      updated.testResults ? `Verification: ${updated.testResults}` : '',
      updated.prUrl ? `Pull Request: ${updated.prUrl}` : '',
    ]);

    const client = jiraClient(Boolean(options.useAppAuth));
    const res = await client.requestJira(route`/rest/api/3/issue/${normalizedKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adf }),
    });
    commentPosted = res.ok;
  }

  return { ok: true, session: updated, commentPosted };
}

export async function getTeamAgentActivity(payload) {
  const projectKey = payload?.projectKey ? String(payload.projectKey).trim().toUpperCase() : '';
  const all = (await kvs.get(ALL_SESSIONS_INDEX_KEY)) || [];
  const sessions = projectKey ? all.filter((s) => s.projectKey === projectKey) : all;
  return {
    projectKey: projectKey || 'ALL',
    count: sessions.length,
    sessions,
  };
}

// --- Issue Panel Resolver ---
panelResolver.define('getPanelData', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) {
    return { error: 'No Jira issue context found.' };
  }
  return getIssueContextBundle({ issueKey });
});

panelResolver.define('dispatchFromPanel', async ({ payload, context }) => {
  const issueKey = context?.extension?.issue?.key;
  return registerAgentSession({
    issueKey,
    agentName: payload?.agentName || 'Claude Code (via Velageist)',
    branchName: payload?.branchName,
    planSummary: payload?.planSummary || 'Dispatched from Jira Issue Panel',
  });
});

panelResolver.define('updateStageFromPanel', async ({ payload, context }) => {
  const issueKey = context?.extension?.issue?.key;
  return postAgentProgress({
    issueKey,
    stage: payload?.stage || 'coding',
    summary: payload?.summary || 'Status updated from Jira panel',
    addComment: Boolean(payload?.addComment),
  });
});

panelResolver.define('clearSession', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (issueKey) {
    await kvs.delete(sessionKey(issueKey));
    await removeFromSessionIndex(issueKey);
  }
  return { ok: true };
});

// --- Mission Control Project Page Resolver ---
missionResolver.define('getMissionData', async ({ context }) => {
  const projectKey = context?.extension?.project?.key || '';
  const [activity, issuesResult, bridgeToken] = await Promise.all([
    getTeamAgentActivity({ projectKey }),
    searchProjectIssues({ projectKey, maxResults: 20 }),
    getOrCreateBridgeToken(),
  ]);

  return {
    projectKey,
    activity,
    issues: issuesResult.issues || [],
    bridgeToken,
  };
});

missionResolver.define('rotateToken', async () => {
  const bridgeToken = await rotateBridgeToken();
  return { bridgeToken };
});

missionResolver.define('clearProjectSession', async ({ payload }) => {
  if (payload?.issueKey) {
    await kvs.delete(sessionKey(payload.issueKey));
    await removeFromSessionIndex(payload.issueKey);
  }
  return { ok: true };
});

// --- Authenticated Web Trigger API for Velageist Desktop Client ---
function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': ['application/json'],
      'Access-Control-Allow-Origin': ['*'],
      'Access-Control-Allow-Methods': ['GET, POST, OPTIONS'],
      'Access-Control-Allow-Headers': ['Content-Type, X-Velageist-Token, Authorization'],
    },
    body: JSON.stringify(payload),
  };
}

function readHeader(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

export async function bridgeHandler(request) {
  if (request?.method === 'OPTIONS') {
    return jsonResponse(204, {});
  }

  try {
    const expectedToken = await getOrCreateBridgeToken();
    const authHeader = readHeader(request?.headers, 'authorization');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const providedToken = readHeader(request?.headers, 'x-velageist-token') || bearer;

    if (!providedToken || providedToken !== expectedToken) {
      return jsonResponse(401, {
        error: 'Unauthorized. Copy your Velageist Bridge Token from Jira -> Velageist Mission Control.',
      });
    }

    const body = request?.body ? JSON.parse(request.body) : {};
    const action = body.action || 'ping';

    switch (action) {
      case 'ping':
        return jsonResponse(200, {
          ok: true,
          service: 'Velageist Forge Bridge',
          version: '0.2.0',
          timestamp: new Date().toISOString(),
        });

      case 'listIssues':
        return jsonResponse(200, await searchProjectIssues(body, { useAppAuth: true }));

      case 'getContextBundle':
        return jsonResponse(200, await getIssueContextBundle(body, { useAppAuth: true }));

      case 'registerSession':
        return jsonResponse(200, await registerAgentSession(body));

      case 'postProgress':
        return jsonResponse(200, await postAgentProgress(body, { useAppAuth: true }));

      case 'listSessions':
        return jsonResponse(200, await getTeamAgentActivity(body));

      default:
        return jsonResponse(400, { error: `Unknown bridge action: ${action}` });
    }
  } catch (error) {
    console.error('Velageist bridgeHandler error:', error);
    return jsonResponse(500, {
      error: error?.message || 'Internal bridge error',
    });
  }
}

export const panelHandler = panelResolver.getDefinitions();
export const missionHandler = missionResolver.getDefinitions();
