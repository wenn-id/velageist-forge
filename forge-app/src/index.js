import crypto from 'node:crypto';
import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { extractAdfText } from './adf';
import {
  enrichJiraIssueSpec,
  fetchIssueDetails,
  postShipReportComment,
  searchJiraIssuesViaJql,
  transitionJiraIssue,
} from './jira-client';
import {
  buildVelageistPrompt,
  computeReadiness,
  DEFAULT_WORKFLOW_POLICY,
  evaluateShipConfidence,
  projectKeyFromIssue,
  slugifyBranch,
  summarizeProjectReadiness,
  VALID_STAGES,
} from './readiness';

const panelResolver = new Resolver();
const missionResolver = new Resolver();

const BRIDGE_TOKEN_SECRET_KEY = 'velageist-bridge-token';
const ALL_SESSIONS_INDEX_KEY = 'velageist-sessions-index';
const WORKFLOW_POLICY_KEY = 'velageist-workflow-policy';

function sessionKey(issueKey) {
  return `velageist-session:${String(issueKey).trim().toUpperCase()}`;
}

async function getWorkflowPolicy() {
  const saved = await kvs.get(WORKFLOW_POLICY_KEY);
  return { ...DEFAULT_WORKFLOW_POLICY, ...(saved || {}) };
}

async function saveWorkflowPolicy(patch) {
  const next = { ...(await getWorkflowPolicy()), ...(patch || {}) };
  await kvs.set(WORKFLOW_POLICY_KEY, next);
  return next;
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
      confidence: session.confidence || null,
      transitionedTo: session.transitionedTo || '',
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

function stripRawAdf(issue) {
  const { rawDescriptionAdf: _raw, ...clean } = issue;
  return clean;
}

// --- 1. MCP / Rovo Tool: get-issue-context-bundle ---
export async function getIssueContextBundle(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const policy = await getWorkflowPolicy();
  const [rawIssue, activeSession] = await Promise.all([
    fetchIssueDetails(issueKey, {
      useAppAuth: Boolean(options.useAppAuth),
      discoverConfluence: policy.discoverConfluenceSpecs,
    }),
    kvs.get(sessionKey(issueKey)),
  ]);

  const issue = stripRawAdf(rawIssue);
  return {
    issue,
    activeSession: activeSession || null,
    policy,
    velageistDispatchPrompt: buildVelageistPrompt(issue),
  };
}

// --- 2. MCP / Rovo Tool: search-project-issues ---
export async function searchProjectIssues(payload, options = {}) {
  const projectKey = payload?.projectKey ? String(payload.projectKey).trim().toUpperCase() : '';
  const maxResults = Math.min(Math.max(Number(payload?.maxResults) || 25, 1), 50);
  const minReadiness = Number(payload?.minReadiness) || 0;
  const jql =
    payload?.jql?.trim() ||
    (projectKey
      ? `project = "${projectKey}" ORDER BY updated DESC`
      : 'updated >= -30d ORDER BY updated DESC');

  const data = await searchJiraIssuesViaJql({
    jql,
    maxResults,
    useAppAuth: Boolean(options.useAppAuth),
  });

  const sessionIndex = (await kvs.get(ALL_SESSIONS_INDEX_KEY)) || [];
  const sessionByKey = new Map(sessionIndex.map((s) => [s.issueKey, s]));

  const allIssues = (data.issues || []).map((raw) => {
    const fields = raw.fields || {};
    const description = extractAdfText(fields.description).trim();
    const slug = slugifyBranch(raw.key, fields.summary);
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
      remoteLinks: [],
      confluenceDocs: [],
      recentComments: [],
      suggestedBranchSlug: slug,
      suggestedBranchName: `chat/${slug}`,
    };
    return {
      ...base,
      readiness: computeReadiness(base),
      activeSession: sessionByKey.get(raw.key) || null,
    };
  });

  const issues =
    minReadiness > 0
      ? allIssues.filter((i) => (i.readiness?.score ?? 0) >= minReadiness)
      : allIssues;

  return {
    total: issues.length,
    jql,
    issues,
  };
}

// --- 3. MCP / Rovo Tool: enrich-issue-spec ---
export async function enrichIssueSpec(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const splitLines = (val) =>
    Array.isArray(val)
      ? val.map(String).filter(Boolean)
      : typeof val === 'string'
        ? val
            .split('\n')
            .map((s) => s.replace(/^[-*\s]+/, '').trim())
            .filter(Boolean)
        : undefined;

  const enriched = await enrichJiraIssueSpec(issueKey, {
    acceptanceCriteria: splitLines(payload?.acceptanceCriteria),
    testPlan: splitLines(payload?.testPlan),
    useAppAuth: Boolean(options.useAppAuth),
  });

  const issue = stripRawAdf(enriched);
  return {
    ok: true,
    issue,
    newReadinessScore: issue.readiness.score,
    newReadinessLevel: issue.readiness.level,
  };
}

// --- 4. MCP / Rovo Tool: register-agent-session ---
export async function registerAgentSession(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const normalizedKey = String(issueKey).trim().toUpperCase();
  const policy = await getWorkflowPolicy();
  const now = new Date().toISOString();

  let transitionResult = { transitioned: false };
  if (policy.autoTransitionOnStart && payload?.autoTransition !== false) {
    transitionResult = await transitionJiraIssue(normalizedKey, 'in-progress', {
      useAppAuth: Boolean(options.useAppAuth),
    });
  }

  const confidence = evaluateShipConfidence({ stage: 'planning', policy });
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
    confidence,
    transitionedTo: transitionResult.transitioned ? transitionResult.toStatus : '',
    startedAt: now,
    updatedAt: now,
    history: [
      {
        stage: 'planning',
        summary: transitionResult.transitioned
          ? `${payload.planSummary || 'Session started'} (Jira moved to ${transitionResult.toStatus})`
          : payload.planSummary || 'Session started in isolated worktree',
        at: now,
      },
    ],
  };

  await kvs.set(sessionKey(normalizedKey), session);
  await upsertSessionIndex(session);
  return { ok: true, session, transition: transitionResult };
}

// --- 5. MCP / Rovo Tool: post-agent-progress ---
export async function postAgentProgress(payload, options = {}) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'issueKey is required' };
  }

  const normalizedKey = String(issueKey).trim().toUpperCase();
  const policy = await getWorkflowPolicy();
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
  const prUrl = payload.prUrl !== undefined ? payload.prUrl : existing.prUrl || '';
  const testResults =
    payload.testResults !== undefined ? payload.testResults : existing.testResults || '';

  const confidence = evaluateShipConfidence({ stage, testResults, prUrl, policy });

  let transitionResult = { transitioned: false };
  if (
    stage === 'pr-ready' &&
    policy.autoTransitionOnPrReady &&
    payload?.autoTransition !== false &&
    (!policy.requireVerificationForShip || confidence.verified)
  ) {
    transitionResult = await transitionJiraIssue(normalizedKey, 'in-review', {
      useAppAuth: Boolean(options.useAppAuth),
    });
  } else if (stage === 'coding' && policy.autoTransitionOnStart && payload?.autoTransition !== false) {
    transitionResult = await transitionJiraIssue(normalizedKey, 'in-progress', {
      useAppAuth: Boolean(options.useAppAuth),
    });
  }

  const updated = {
    ...existing,
    agentName: payload.agentName || existing.agentName,
    branchName: payload.branchName || existing.branchName,
    stage,
    summary,
    prUrl,
    testResults,
    confidence,
    transitionedTo: transitionResult.transitioned
      ? transitionResult.toStatus
      : existing.transitionedTo || '',
    updatedAt: now,
    history: [
      ...(existing.history || []).slice(-11),
      {
        stage,
        summary: transitionResult.transitioned
          ? `${summary} (Jira -> ${transitionResult.toStatus})`
          : summary,
        at: now,
      },
    ],
  };

  await kvs.set(sessionKey(normalizedKey), updated);
  await upsertSessionIndex(updated);

  let commentPosted = false;
  if (payload.addComment) {
    commentPosted = await postShipReportComment(
      normalizedKey,
      {
        stage,
        agentName: updated.agentName,
        branchName: updated.branchName,
        summary,
        testResults,
        prUrl,
        confidenceStatus: confidence.status,
        confidenceReason: confidence.reason,
        transitionedTo: transitionResult.transitioned ? transitionResult.toStatus : '',
      },
      { useAppAuth: Boolean(options.useAppAuth) }
    );
  }

  return {
    ok: true,
    session: updated,
    confidence,
    transition: transitionResult,
    commentPosted,
  };
}

// --- 6. MCP / Rovo Tool: get-team-agent-activity ---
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

// --- 7. MCP / Rovo Tool: audit-project-readiness ---
export async function auditProjectReadiness(payload, options = {}) {
  const projectKey = payload?.projectKey ? String(payload.projectKey).trim().toUpperCase() : '';
  const [issuesRes, activity] = await Promise.all([
    searchProjectIssues({ projectKey, maxResults: 30 }, options),
    getTeamAgentActivity({ projectKey }),
  ]);

  const metrics = summarizeProjectReadiness(issuesRes.issues || [], activity.sessions || []);
  return {
    projectKey: projectKey || 'ALL',
    ...metrics,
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
    agentName: payload?.agentName || 'Velageist Multi-Agent Workspace',
    branchName: payload?.branchName,
    planSummary: payload?.planSummary || 'Dispatched from Jira Issue Panel',
  });
});

panelResolver.define('enrichFromPanel', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  return enrichIssueSpec({ issueKey });
});

panelResolver.define('updateStageFromPanel', async ({ payload, context }) => {
  const issueKey = context?.extension?.issue?.key;
  return postAgentProgress({
    issueKey,
    stage: payload?.stage || 'coding',
    summary: payload?.summary || 'Status updated from Jira panel',
    testResults: payload?.testResults,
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
  const [activity, issuesResult, bridgeToken, policy] = await Promise.all([
    getTeamAgentActivity({ projectKey }),
    searchProjectIssues({ projectKey, maxResults: 30 }),
    getOrCreateBridgeToken(),
    getWorkflowPolicy(),
  ]);

  const issues = issuesResult.issues || [];
  const sessions = activity.sessions || [];
  const metrics = summarizeProjectReadiness(issues, sessions);

  return {
    projectKey,
    activity,
    issues,
    metrics,
    policy,
    bridgeToken,
  };
});

missionResolver.define('updatePolicy', async ({ payload }) => {
  const policy = await saveWorkflowPolicy(payload);
  return { ok: true, policy };
});

missionResolver.define('rotateToken', async () => {
  const bridgeToken = await rotateBridgeToken();
  return { bridgeToken };
});

missionResolver.define('enrichProjectIssue', async ({ payload }) => {
  if (!payload?.issueKey) return { error: 'issueKey required' };
  return enrichIssueSpec({ issueKey: payload.issueKey });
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
          version: '3.0.0',
          capabilities: [
            'confluence-discovery',
            'spec-enrichment',
            'auto-transitions',
            'ship-confidence-gate',
          ],
          timestamp: new Date().toISOString(),
        });

      case 'listIssues':
        return jsonResponse(200, await searchProjectIssues(body, { useAppAuth: true }));

      case 'getContextBundle':
        return jsonResponse(200, await getIssueContextBundle(body, { useAppAuth: true }));

      case 'enrichSpec':
        return jsonResponse(200, await enrichIssueSpec(body, { useAppAuth: true }));

      case 'registerSession':
        return jsonResponse(200, await registerAgentSession(body, { useAppAuth: true }));

      case 'postProgress':
        return jsonResponse(200, await postAgentProgress(body, { useAppAuth: true }));

      case 'listSessions':
        return jsonResponse(200, await getTeamAgentActivity(body));

      case 'auditReadiness':
        return jsonResponse(200, await auditProjectReadiness(body, { useAppAuth: true }));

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
