import { generateKeyPairSync, sign } from 'node:crypto';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendSpecTemplateToAdf,
  buildAdfContextCoachComment,
  buildAdfShipReportComment,
  extractAdfText,
} from '../src/adf.js';
import { analyzeIssueRisk, extractJiraKeysFromText } from '../src/risk-engine.js';
import {
  buildConfluencePageAri,
  buildJiraIssueAri,
  buildUserAri,
  isAuthOrConsentError,
  normalizeConfluenceGraphData,
  normalizeDevArtifact,
  normalizeIssueGraphData,
} from '../src/twg-helpers.js';
import {
  buildVelageistPrompt,
  computeReadiness,
  DEFAULT_WORKFLOW_POLICY,
  currentSession,
  evidenceBytes,
  evaluateShipConfidence,
  selectTransitionTarget,
  slugifyBranch,
  summarizeProjectReadiness,
} from '../src/readiness.js';

describe('Velageist Forge v3 — Context Readiness Engine', () => {
  test('slugifyBranch normalizes Jira key and long summary cleanly', () => {
    assert.equal(
      slugifyBranch('KAN-1', 'Add Health Check Endpoint!'),
      'kan-1-add-health-check-endpoint'
    );
    const longSlug = slugifyBranch('PROJ-42', 'A'.repeat(60));
    assert.ok(longSlug.startsWith('proj-42-'));
    assert.ok(longSlug.length <= 46);
  });

  test('computeReadiness scores 6 dimensions (including Confluence specs) accurately', () => {
    const rich = computeReadiness({
      summary: 'Add health check endpoint for API',
      description:
        'Expose GET /health returning 200 OK with uptime JSON.\nAcceptance criteria: unit tests must pass.',
      confluenceDocs: [{ title: 'API Spec', url: 'https://velageist.atlassian.net/wiki/1' }],
      labels: ['backend'],
      priority: 'High',
      assignee: 'Alwan',
    });
    assert.equal(rich.score, 100);
    assert.equal(rich.level, 'ready');
    assert.equal(rich.missing.length, 0);

    const sparse = computeReadiness({
      summary: 'Fix',
      description: 'broken',
      confluenceDocs: [],
      remoteLinks: [],
      labels: [],
      priority: 'None',
      assignee: 'Unassigned',
    });
    assert.equal(sparse.score, 0);
    assert.equal(sparse.level, 'needs-context');
    assert.equal(sparse.missing.length, 6);
  });

  test('selectTransitionTarget matches workflow names and falls back to status category', () => {
    const transitions = [
      { id: '11', name: 'To Do', to: { name: 'To Do', statusCategory: { key: 'new' } } },
      { id: '21', name: 'In Progress', to: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } },
      { id: '31', name: 'In Review', to: { name: 'In Review', statusCategory: { key: 'indeterminate' } } },
      { id: '41', name: 'Done', to: { name: 'Done', statusCategory: { key: 'done' } } },
    ];
    assert.equal(selectTransitionTarget(transitions, 'in-progress')?.id, '21');
    assert.equal(selectTransitionTarget(transitions, 'in-review')?.id, '31');

    const minimalBoard = [
      { id: '1', name: 'Active Work', to: { name: 'Active Work', statusCategory: { key: 'indeterminate' } } },
      { id: '2', name: 'Shipped', to: { name: 'Shipped', statusCategory: { key: 'done' } } },
    ];
    assert.equal(selectTransitionTarget(minimalBoard, 'in-progress')?.id, '1');
    assert.equal(selectTransitionTarget(minimalBoard, 'in-review')?.id, '2');
  });

  test('summarizeProjectReadiness computes averages and Verified Ship Rate', () => {
    const summary = summarizeProjectReadiness(
      [
        { issueKey: 'KAN-1', summary: 'Ready task', readiness: { score: 90, missing: [] } },
        { issueKey: 'KAN-2', summary: 'Sparse', readiness: { score: 30, missing: ['Description'] } },
      ],
      [
        { issueKey: 'KAN-1', stage: 'pr-ready', confidence: { verified: true } },
        { issueKey: 'KAN-2', stage: 'pr-ready', confidence: { verified: false } },
      ]
    );
    assert.equal(summary.avgScore, 60);
    assert.equal(summary.readyCount, 1);
    assert.equal(summary.needsContextCount, 1);
    assert.equal(summary.verifiedShipRate, 50);
  });
});

describe('Velageist Forge v3 — ADF Builders & Spec Enrichment', () => {
  test('appendSpecTemplateToAdf lifts a sparse ticket above 50+ readiness when extracted', () => {
    const enriched = appendSpecTemplateToAdf(null, {
      issueKey: 'KAN-9',
      summary: 'Implement OAuth refresh flow',
    });
    const text = extractAdfText(enriched);
    assert.match(text, /Velageist Engineering Spec/);
    assert.match(text, /Acceptance Criteria:/);
    assert.match(text, /Verification Plan:/);

    const readiness = computeReadiness({
      summary: 'Implement OAuth refresh flow',
      description: text,
      priority: 'High',
      labels: ['auth'],
      confluenceDocs: [],
      remoteLinks: [],
    });
    assert.ok(readiness.score >= 80, `Expected >= 80, got ${readiness.score}`);
  });

  test('buildAdfShipReportComment renders verification block, PR link, and transition note', () => {
    const doc = buildAdfShipReportComment({
      stage: 'pr-ready',
      agentName: 'Claude Code',
      branchName: 'chat/kan-1-health',
      summary: 'Added /health route',
      testResults: '7 passed, 0 failed',
      prUrl: 'https://github.com/wenn-id/velageist-forge/pull/1',
      confidenceStatus: 'verified',
      transitionedTo: 'In Review',
    });
    const text = extractAdfText(doc);
    assert.match(text, /Velageist Ship Report — \[PR-READY\]/);
    assert.match(text, /VERIFIED/);
    assert.match(text, /7 passed, 0 failed/);
    assert.match(text, /In Review/);
  });

  test('buildVelageistPrompt includes Confluence specs when discovered', () => {
    const prompt = buildVelageistPrompt({
      issueKey: 'KAN-1',
      summary: 'Add health check endpoint',
      issueType: 'Task',
      priority: 'High',
      status: 'To Do',
      suggestedBranchName: 'chat/kan-1-add-health-check-endpoint',
      readiness: { score: 90, level: 'ready', missing: [] },
      labels: ['api'],
      description: 'Return 200 OK',
      confluenceDocs: [
        { title: 'Health API RFC', url: 'https://velageist.atlassian.net/wiki/rfc', excerpt: 'JSON schema' },
      ],
      remoteLinks: [],
      linkedIssues: [],
      recentComments: [],
    });
    assert.match(prompt, /Matched Confluence Specs:/);
    assert.match(prompt, /Health API RFC/);
  });

  test('buildAdfContextCoachComment lists missing context gaps clearly', () => {
    const doc = buildAdfContextCoachComment({
      issueKey: 'KAN-5',
      score: 25,
      missing: ['Detailed description', 'Acceptance criteria'],
    });
    const text = extractAdfText(doc);
    assert.match(text, /Velageist Autonomous Context Coach — 25\/100/);
    assert.match(text, /Acceptance criteria/);
  });
});

describe('Velageist Forge v4 — Pre-Flight Risk & Confluence Key Extraction', () => {
  test('extractJiraKeysFromText finds unique Jira keys inside Confluence page text', () => {
    const keys = extractJiraKeysFromText('Architecture RFC for KAN-1, KAN-12, and KAN-1 follow-up (PROJ-99)');
    assert.deepEqual(keys, ['KAN-1', 'KAN-12', 'PROJ-99']);
  });

  test('analyzeIssueRisk flags high blast radius on auth + schema + open blocker + low readiness', () => {
    const highRisk = analyzeIssueRisk({
      issueKey: 'KAN-10',
      summary: 'Migrate OAuth token table schema in production',
      description: 'Alter database schema for auth session tokens.',
      labels: ['security'],
      linkedIssues: [{ relation: 'is blocked by', key: 'KAN-8', status: 'To Do' }],
      readiness: { score: 40 },
    });
    assert.equal(highRisk.riskLevel, 'high');
    assert.equal(highRisk.strategy, 'decompose-first');
    assert.ok(highRisk.riskScore >= 55);
    assert.equal(highRisk.suggestedSubtasks.length, 3);
    assert.match(highRisk.suggestedSubtasks[2].summary, /Security \/ rollback safety/);
  });

  test('analyzeIssueRisk marks well-scoped, high-readiness task as low risk', () => {
    const lowRisk = analyzeIssueRisk({
      issueKey: 'KAN-11',
      summary: 'Update footer copyright year label',
      description: 'Change 2025 to 2026 in footer component. Acceptance criteria: snapshot passes.',
      labels: ['ui'],
      linkedIssues: [],
      readiness: { score: 90 },
    });
    assert.equal(lowRisk.riskLevel, 'low');
    assert.equal(lowRisk.strategy, 'single-worktree');
    assert.equal(lowRisk.riskScore, 0);
  });
});

describe('Velageist Forge v5 — Atlassian Teamwork Graph Helpers', () => {
  test('ARI builders produce valid Atlassian Resource Identifiers and reject empty inputs', () => {
    assert.equal(
      buildJiraIssueAri('cloud-123', '10001'),
      'ari:cloud:jira:cloud-123:issue/10001'
    );
    assert.equal(buildJiraIssueAri('', '10001'), null);
    assert.equal(buildJiraIssueAri('cloud-123', ''), null);

    assert.equal(
      buildUserAri('712020:abc'),
      'ari:cloud:identity::user/712020:abc'
    );
    assert.equal(
      buildUserAri('ari:cloud:identity::user/712020:abc'),
      'ari:cloud:identity::user/712020:abc'
    );
    assert.equal(buildUserAri('   '), null);

    assert.equal(
      buildConfluencePageAri('cloud-123', '98765'),
      'ari:cloud:confluence:cloud-123:page/98765'
    );
    assert.equal(buildConfluencePageAri('cloud-123', null), null);
  });

  test('normalizeDevArtifact normalizes PR, branch, commit, build, deployment, and repo nodes', () => {
    const pr = normalizeDevArtifact({
      __typename: 'ExternalPullRequest',
      id: 'pr-1',
      title: 'feat: add twg',
      status: 'OPEN',
      url: 'https://github.com/wenn-id/velageist-forge/pull/2',
    });
    assert.deepEqual(pr, {
      kind: 'pull-request',
      id: 'pr-1',
      title: 'feat: add twg',
      status: 'OPEN',
      url: 'https://github.com/wenn-id/velageist-forge/pull/2',
    });

    const branch = normalizeDevArtifact({
      __typename: 'ExternalBranch',
      id: 'br-1',
      name: 'chat/kan-1-twg',
      url: 'https://github.com/wenn-id/velageist-forge/tree/chat/kan-1-twg',
    });
    assert.equal(branch.kind, 'branch');
    assert.equal(branch.title, 'chat/kan-1-twg');
    assert.equal(branch.status, 'UNKNOWN');

    const commit = normalizeDevArtifact({
      __typename: 'ExternalCommit',
      id: 'cm-1',
      hash: 'abcdef1234567890',
      message: 'First line summary\n\nLong body',
      url: 'https://github.com/wenn-id/velageist-forge/commit/abcdef1',
    });
    assert.equal(commit.kind, 'commit');
    assert.equal(commit.title, 'First line summary');
    assert.equal(commit.status, 'abcdef1');

    const build = normalizeDevArtifact({
      __typename: 'ExternalBuild',
      id: 'bd-1',
      buildNumber: 42,
      state: 'SUCCESSFUL',
      url: 'https://ci.example.com/builds/42',
    });
    assert.deepEqual(build, {
      kind: 'build',
      id: 'bd-1',
      title: 'Build #42',
      status: 'SUCCESSFUL',
      url: 'https://ci.example.com/builds/42',
    });

    const deploy = normalizeDevArtifact({
      __typename: 'ExternalDeployment',
      id: 'dp-1',
      label: 'prod-us-east',
      state: 'SUCCESSFUL',
      url: 'https://ci.example.com/deploys/1',
    });
    assert.deepEqual(deploy, {
      kind: 'deployment',
      id: 'dp-1',
      title: 'prod-us-east',
      status: 'SUCCESSFUL',
      url: 'https://ci.example.com/deploys/1',
    });

    assert.equal(normalizeDevArtifact({ __typename: 'ExternalDesign', id: 'ds-1' }), null);
    assert.equal(normalizeDevArtifact(null), null);
  });

  test('normalizeIssueGraphData computes connected, partial, consent-needed, and unavailable states', () => {
    const connected = normalizeIssueGraphData({
      echoOk: true,
      issueData: {
        jiraWorkItemGoals: {
          edges: [{ node: { __typename: 'AtlassianGoal', id: 'g1', key: 'GOAL-1', name: 'Ship Codegeist', url: 'https://x/g1' } }],
        },
        jiraWorkItemHierarchy: {
          edges: [{ node: { __typename: 'JiraWorkItem', id: 'i1', key: 'KAN-0', summary: 'Parent Epic', status: { name: 'In Progress' }, webUrl: 'https://x/i1' } }],
        },
        jiraWorkItemDevelopmentArtifacts: {
          edges: [{ node: { __typename: 'ExternalPullRequest', id: 'p1', title: 'PR #1', status: 'MERGED', url: 'https://x/p1' } }],
        },
      },
      userData: {
        atlassianUserInTeams: {
          edges: [{ node: { __typename: 'AtlassianTeam', id: 't1', displayName: 'Core Platform', description: 'Infra', profileUrl: 'https://x/t1' } }],
        },
        atlassianUserAssignedJiraWorkItems: {
          edges: [{ node: { __typename: 'JiraWorkItem', id: 'i2', key: 'KAN-1', summary: 'Health check', status: { name: 'To Do' }, webUrl: 'https://x/i2' } }],
        },
        atlassianUserContent: {
          edges: [
            { node: { __typename: 'ConfluencePage', id: 'c1', title: 'RFC 1', status: 'CURRENT', webUrl: 'https://x/c1' } },
            { node: { __typename: 'JiraWorkItem', id: 'ignored', key: 'KAN-2', summary: 'Not a page' } },
          ],
        },
      },
      errors: [],
    });
    assert.equal(connected.status, 'connected');
    assert.equal(connected.echoOk, true);
    assert.equal(connected.counts.totalConnectedNodes, 6);
    assert.equal(connected.userPages.length, 1);

    const consent = normalizeIssueGraphData({
      echoOk: true,
      issueData: {},
      userData: {},
      errors: ['velageist_issueGoals: HTTP 403 Missing required scope read:graph:goal:atlassian'],
    });
    assert.equal(consent.status, 'consent-needed');
    assert.equal(isAuthOrConsentError(consent.errors), true);

    const partial = normalizeIssueGraphData({
      echoOk: true,
      issueData: {},
      userData: {},
      errors: ['velageist_issueGoals: timeout contacting upstream service'],
    });
    assert.equal(partial.status, 'unavailable');

    const unavailable = normalizeIssueGraphData({
      echoOk: false,
      issueData: {},
      userData: {},
      errors: ['velageist_twgEcho: network error'],
    });
    assert.equal(unavailable.status, 'unavailable');
  });

  test('normalizeConfluenceGraphData extracts linked Confluence pages cleanly', () => {
    const pages = normalizeConfluenceGraphData({
      confluencePageLinkedConfluencePages: {
        edges: [
          { node: { __typename: 'ConfluencePage', id: 'p10', title: 'API Architecture', status: 'CURRENT', webUrl: 'https://x/p10' } },
          { node: null },
        ],
      },
    });
    assert.deepEqual(pages, [
      { id: 'p10', title: 'API Architecture', status: 'CURRENT', url: 'https://x/p10' },
    ]);
    assert.deepEqual(normalizeConfluenceGraphData(null), []);
  });
});

describe('Ship Confidence v1', () => {
  const { privateKey, publicKey: key } = generateKeyPairSync('ed25519');
  const publicKey = key.export({ format: 'pem', type: 'spki' });
  const issueKey = 'DEMO-1';
  const branchName = 'demo';
  const headCommit = 'a'.repeat(40);
  const now = Date.now();
  const stage = 'pr-ready';
  const base = { stage, issueKey, branchName, headCommit, now, publicKey };
  function signed(fields = {}) {
    const result = {
      version: 1, source: 'ci', runId: 'demo/7', commit: headCommit,
      completedAt: new Date(now).toISOString(), conclusion: 'success',
      total: 3, passed: 3, failed: 0, skipped: 0, ...fields,
    };
    const signature = sign(null, evidenceBytes(issueKey, branchName, result), privateKey);
    return { ...result, signature: signature.toString('base64') };
  }
  const evidence = signed();
  const failures = [
    ['empty', {}],
    ['ambiguous text', { testResults: 'a long ambiguous description' }],
    ['mixed text', { testResults: '0 failed, 1 error' }],
    ['negated', { testResults: 'not ok' }],
    ['self-report', { testResults: '10 pass, 0 fail', prUrl: 'https://example.org/pull/1' }],
    ['local', { evidence: signed({ source: 'local' }) }],
    ['unknown source', { evidence: signed({ source: 'other' }) }],
    ['unknown version', { evidence: signed({ version: 2 }) }],
    ['empty run', { evidence: signed({ runId: '' }) }],
    ['zero tests', { evidence: signed({ total: 0, passed: 0 }) }],
    ['failed', { evidence: signed({ conclusion: 'failure' }) }],
    ['mixed', { evidence: signed({ failed: 1 }) }],
    ['missing pass', { evidence: signed({ passed: 2 }) }],
    ['skipped', { evidence: signed({ skipped: 1 }) }],
    ['unknown check', { evidence: { ...evidence, errors: 1 } }],
    ['stale', { evidence: signed({ completedAt: new Date(now - 86400001).toISOString() }) }],
    ['future', { evidence: signed({ completedAt: new Date(now + 86400000).toISOString() }) }],
    ['invalid timestamp', { evidence: signed({ completedAt: 'yesterday' }) }],
    ['wrong head', { evidence: signed({ commit: 'b'.repeat(40) }) }],
    ['wrong branch', { evidence, branchName: 'other' }],
    ['tampered', { evidence: { ...evidence, runId: 'demo/8' } }],
    ['unsigned', { evidence: { ...evidence, signature: '' } }],
    ['contradictory report', { evidence, testResults: 'failed' }],
    ['blocked', { stage: 'blocked', evidence }],
  ];

  for (const [name, input] of failures) {
    test(name, () => {
      const result = evaluateShipConfidence({ ...base, ...input });
      assert.equal(result.verified, false);
      assert.equal(result.status, input.stage === 'blocked' ? 'blocked' : 'unverified');
      assert.ok(result.reason);
    });
  }

  test('trusted signer, matching scope and live head are all required', () => {
    const input = { ...base, evidence };
    const confidence = evaluateShipConfidence(input);
    assert.equal(confidence.verified, true);
    assert.equal(confidence.source, 'ci');
    for (const change of [{ publicKey: '' }, { publicKey: 'bad' }, { issueKey: 'DEMO-2' },
      { branchName: 'other' }, { headCommit: '' }]) {
      assert.equal(evaluateShipConfidence({ ...input, ...change }).verified, false);
    }
    const session = { headCommit, confidence };
    assert.equal(currentSession(session, now + 86400000).confidence.verified, true);
    assert.equal(currentSession(session, now + 86400001).confidence.verified, false);
    assert.equal(currentSession({ confidence: { verified: true } }).confidence.verified, false);
    assert.equal(evaluateShipConfidence({ ...base, evidence: { source: 'local' } }).source, 'local');
  });

  test('policy bypass remains visible even with text output', () => {
    const policy = { requireVerificationForShip: false };
    const result = evaluateShipConfidence({ stage, policy });
    assert.equal(result.status, 'policy-bypass');
    assert.equal(result.verified, false);
    assert.equal(evaluateShipConfidence({ stage: 'blocked', policy }).status, 'blocked');
    const text = extractAdfText(buildAdfShipReportComment({
      stage, agentName: 'Demo', branchName, confidenceStatus: result.status,
      confidenceReason: result.reason, testResults: 'text',
    }));
    assert.match(text, /POLICY BYPASS/);
    assert.ok(text.includes(result.reason));
  });

  test('replaying signed progress moves Jira once and never transfers a pass to the other branch', async (t) => {
    const api = await forgeFixture(t);
    const oldKey = process.env.VELAGEIST_CI_PUBLIC_KEY;
    t.after(() => {
      if (oldKey === undefined) delete process.env.VELAGEIST_CI_PUBLIC_KEY;
      else process.env.VELAGEIST_CI_PUBLIC_KEY = oldKey;
    });
    process.env.VELAGEIST_CI_PUBLIC_KEY = publicKey;
    for (const id of ['A', 'B']) {
      await api.registerAgentSession({
        issueKey, sessionId: id, eventId: 'start', headCommit, autoTransition: false,
        branchName: id === 'A' ? branchName : 'other',
      });
    }
    const event = { issueKey, sessionId: 'A', stage, eventId: 'ci', expectedRevision: 1, evidence };
    assert.equal((await api.postAgentProgress(event)).confidence.verified, true);
    assert.equal((await api.postAgentProgress(event)).replayed, true);
    assert.equal((await api.postAgentProgress({ ...event, sessionId: 'B' })).confidence.verified, false);
    const { sessions } = await api.getTeamAgentActivity({ issueKey });
    assert.deepEqual(sessions.map((s) => [s.sessionId, s.confidence.verified, s.history.length]),
      [['B', false, 2], ['A', true, 2]]);
    assert.deepEqual(api.calls, [[issueKey, 'in-review']]);
  });

  test('real progress handler: strict rejects 0, eligible 1, opt-outs 0, bypass 1', async (t) => {
    const { registerAgentSession, postAgentProgress, getTeamAgentActivity, calls, kvs } = await forgeFixture(t);
    const oldKey = process.env.VELAGEIST_CI_PUBLIC_KEY;
    t.after(() => {
      if (oldKey === undefined) delete process.env.VELAGEIST_CI_PUBLIC_KEY;
      else process.env.VELAGEIST_CI_PUBLIC_KEY = oldKey;
    });
    process.env.VELAGEIST_CI_PUBLIC_KEY = publicKey;
    const register = () => {
      kvs.clear();
      return registerAgentSession({ issueKey, branchName, headCommit, autoTransition: false });
    };
    const post = (input) => postAgentProgress({ issueKey, stage, ...input });
    assert.equal((await post({ headCommit, branchName, evidence })).confidence.verified, false);
    for (const [name, input] of failures) {
      await register();
      const result = await post(input);
      assert.equal(result.confidence.verified, false, name);
      assert.deepEqual(calls, [], name);
    }
    await register();
    const changed = 'b'.repeat(40);
    const changedEvidence = signed({ commit: changed });
    await post({ headCommit: changed, evidence: changedEvidence });
    await post({ evidence });
    await post({ stage: 'testing', headCommit: changed });
    await post({ evidence });
    assert.deepEqual(calls, []);
    await post({ stage: 'coding', headCommit, autoTransition: false });
    const pass = await post({ evidence });
    assert.deepEqual(calls.splice(0), [[issueKey, 'in-review']]);
    assert.equal(pass.session.history.at(-1).confidence.runId, evidence.runId);
    assert.equal((await getTeamAgentActivity({})).sessions[0].confidence.verified, true);
    assert.equal((await post({})).confidence.verified, false);
    await post({ evidence, autoTransition: false });
    kvs.set('velageist-workflow-policy', { ...DEFAULT_WORKFLOW_POLICY, autoTransitionOnPrReady: false });
    await post({ evidence });
    assert.deepEqual(calls, []);
    kvs.set('velageist-workflow-policy', { requireVerificationForShip: false });
    await post({ stage: 'blocked' });
    await post({ autoTransition: false });
    assert.deepEqual(calls, []);
    const bypass = await post({});
    assert.equal(bypass.confidence.verified, false);
    assert.equal(bypass.confidence.status, 'policy-bypass');
    assert.deepEqual(calls, [[issueKey, 'in-review']]);
    t.diagnostic(failures.length + ' rejected fixtures: 0 calls. Eligible: 1. Opt-outs: 0. Bypass: 1.');
  });
});

async function forgeFixture(t) {
  // Replace only external boundaries. Load the actual registration, storage
  // index, policy and transition paths from the Forge entry point.
  const stubs = {
    '@forge/resolver': 'export default class Resolver { define(){} getDefinitions(){} }',

    './confluence-client': 'export function fetchConfluencePage(){}',
    './teamwork-graph': 'export let fetchConfluenceLinkedGraph, fetchTeamworkGraphContext',
    './jira-client': [
      'export let attachRemoteLinkToJira, createLinkedChildTasks, enrichJiraIssueSpec,',
      ' fetchIssueDetails, postContextCoachComment,',
      ' searchJiraIssuesViaJql, updateReadinessLabels;',
      'export const calls = [], comments = [];',
      'export function postShipReportComment(key) { comments.push(key); return true; }',
      'export function transitionJiraIssue(key, intent) { calls.push([key, intent]);',
      'return { transitioned: true, toStatus: "In Review" }; }',
    ].join(''),
  };
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === '@forge/kvs') {
        return { url: new URL('./memory-kvs.mjs', import.meta.url).href, shortCircuit: true };
      }
      if (Object.hasOwn(stubs, name)) {
        return { url: 'data:text/javascript,' + encodeURIComponent(stubs[name]), shortCircuit: true };
      }
      if (context.parentURL?.endsWith('/src/index.js') && name.startsWith('./')) {
        return next(name + '.js', context);
      }
      return next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const api = await import('../src/index.js');
  const { calls, comments } = await import('./jira-client');
  const { kvs } = await import('@forge/kvs');
  kvs.clear();
  calls.length = comments.length = 0;
  return { ...api, kvs, calls, comments };
}

describe('Parallel issue sessions', () => {
  const issueKey = 'DEMO-4';
  const worker = (sessionId) => ({
    issueKey, sessionId, eventId: 'start', branchName: 'chat/' + sessionId,
    headCommit: sessionId.toLowerCase().repeat(40),
  });
  const update = (sessionId, stage) => ({
    issueKey, sessionId, eventId: 'update', expectedRevision: 1, stage, addComment: true,
  });

  test('interleaving, retries, conflicts and targeted cleanup preserve sibling state', async (t) => {
    const api = await forgeFixture(t);
    const list = async () => (await api.getTeamAgentActivity({ issueKey })).sessions;
    const [a, b] = await Promise.all(['A', 'B'].map((id) => api.registerAgentSession(worker(id))));
    assert.ok(a.ok && b.ok);
    assert.equal((await api.registerAgentSession(worker('A'))).replayed, true);
    assert.equal(api.calls.length, 2);
    assert.equal((await api.postAgentProgress({ issueKey, stage: 'testing' })).code, 'AMBIGUOUS');
    const event = { ...update('A', 'coding'), testResults: 'A only' };
    const [first, retry] = await Promise.all([api.postAgentProgress(event), api.postAgentProgress(event)]);
    assert.ok(first.ok && retry.ok && retry.replayed);
    assert.equal(api.calls.length, 3);
    assert.equal(api.comments.length, 1);
    assert.equal((await api.postAgentProgress({ ...event, stage: 'blocked' })).code, 'EVENT_CONFLICT');
    assert.equal((await api.postAgentProgress({ ...event, eventId: 'older' })).code, 'STALE');
    await api.postAgentProgress({ ...update('B', 'pr-ready'), evidence: { source: 'local' } });
    const before = await list();
    const A = before.find((s) => s.sessionId === 'A');
    const B = before.find((s) => s.sessionId === 'B');
    assert.deepEqual(A.history.map((h) => h.stage), ['planning', 'coding']);
    assert.deepEqual(B.history.map((h) => h.stage), ['planning', 'pr-ready']);
    assert.equal(A.testResults, 'A only');
    assert.equal(B.testResults, '');
    assert.equal(B.confidence.source, 'local');
    assert.equal(A.headCommit, 'a'.repeat(40));
    assert.equal(B.headCommit, 'b'.repeat(40));
    assert.equal((await api.getTeamAgentActivity({ projectKey: 'DEMO' })).count, 2);
    const clear = { issueKey, sessionId: 'A', expectedRevision: 2, eventId: 'clear' };
    assert.equal((await api.clearAgentSession({ ...clear, expectedRevision: 1 })).code, 'STALE');
    assert.ok((await api.clearAgentSession(clear)).ok);
    assert.ok((await api.clearAgentSession(clear)).replayed);
    assert.equal((await api.registerAgentSession(worker('A'))).session, null);
    assert.equal((await api.postAgentProgress({ issueKey, stage: 'coding' })).code, 'SESSION_REQUIRED');
    assert.deepEqual(await list(), [B]);
    assert.equal((await api.getTeamAgentActivity({})).count, 1);
    assert.equal(api.comments.length, 2);
    assert.equal(api.calls.length, 3);
    t.diagnostic('Before: A coding r2, B pr-ready r2. After clear A: B unchanged, including history and confidence.');
  });

  test('legacy read and first scoped write migrate once without resetting history', async (t) => {
    const api = await forgeFixture(t);
    const key = 'velageist-session:' + issueKey;
    const old = { issueKey, projectKey: 'DEMO', branchName: 'original', stage: 'testing',
      history: [{ stage: 'testing', summary: 'keep this' }] };
    api.kvs.set(key, old);
    api.kvs.set('velageist-sessions-index', [old]);
    for (let i = 0; i < 2; i++) {
      const { sessions } = await api.getTeamAgentActivity({ issueKey });
      assert.equal(sessions[0].sessionId, 'legacy');
      assert.equal(sessions[0].revision, 0);
    }
    await api.registerAgentSession(worker('B'));
    await api.registerAgentSession(worker('B'));
    assert.equal(api.kvs.has(key), false);
    const event = { ...update('legacy', 'blocked'), expectedRevision: '0' };
    await api.postAgentProgress(event);
    await api.postAgentProgress(event);
    const { sessions } = await api.getTeamAgentActivity({ issueKey, sessionId: 'legacy' });
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].history.length, 2);
    assert.equal(sessions[0].history[0].summary, 'keep this');
    assert.equal((await api.getTeamAgentActivity({})).count, 2);
  });

  test('different issues race for the recent index without losing either worker', async (t) => {
    const api = await forgeFixture(t);
    const results = await Promise.all(['DEMO-1', 'DEMO-2'].map((key) =>
      api.registerAgentSession({ ...worker('A'), issueKey: key })));
    assert.ok(results.every((r) => r.ok));
    const { sessions } = await api.getTeamAgentActivity({});
    assert.deepEqual(sessions.map((s) => s.issueKey).sort(), ['DEMO-1', 'DEMO-2']);
  });

  test('bridge registration, lookup, revision conflicts and scoped MCP cleanup', async (t) => {
    const api = await forgeFixture(t);
    const request = async (action, input) => {
      const res = await api.bridgeHandler({
        method: 'POST', headers: { 'X-Velageist-Token': 'synthetic' },
        body: JSON.stringify({ action, ...input }),
      });
      return [res.statusCode, JSON.parse(res.body)];
    };
    assert.equal((await request('registerSession', { issueKey, sessionId: 'A' }))[0], 400);
    for (const id of ['A', 'B']) assert.equal((await request('registerSession', worker(id)))[0], 200);
    const query = { issueKey, sessionId: 'B' };
    assert.equal((await request('listSessions', query))[1].sessions[0].sessionId, 'B');
    assert.equal((await request('postProgress', { issueKey, stage: 'testing' }))[0], 409);
    assert.equal((await request('clearSession', { ...query, eventId: 'clear' }))[1].code, 'STALE');
    assert.equal((await request('clearSession', { ...query, eventId: 'clear', expectedRevision: 1 }))[0], 200);
    assert.equal((await request('listSessions', { issueKey }))[1].count, 1);
    assert.ok((await api.postAgentProgress(update('A', 'clear'))).ok);
    assert.equal((await request('listSessions', { issueKey }))[1].count, 0);
  });

  test('competing updates at one revision produce one winner and one stale result', async (t) => {
    const api = await forgeFixture(t);
    await api.registerAgentSession(worker('A'));
    const results = await Promise.all(['testing', 'blocked'].map((stage) =>
      api.postAgentProgress({ ...update('A', stage), eventId: stage })));
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(results.filter((r) => r.code === 'STALE').length, 1);
    assert.equal(api.comments.length, 1);
    assert.equal((await api.getTeamAgentActivity({ issueKey })).sessions[0].revision, 2);
  });

  test('lost storage confirmation cannot repeat the Jira side effect', async (t) => {
    const api = await forgeFixture(t);
    api.kvs.failNext = true;
    const request = {
      method: 'POST', headers: { 'X-Velageist-Token': 'synthetic' },
      body: JSON.stringify({ ...worker('A'), action: 'registerSession' }),
    };
    for (let i = 0; i < 2; i++) {
      const response = await api.bridgeHandler(request);
      assert.equal(response.statusCode, 409);
      assert.equal(JSON.parse(response.body).code, 'UNCERTAIN');
    }

    assert.equal(api.calls.length, 1);
    assert.equal((await api.getTeamAgentActivity({ issueKey })).count, 0);
  });
});

test('Coordinator string revision updates only the selected issue session and project row', async t => {
  const api = await forgeFixture(t);
  const issueKey = 'KAN-9';
  for (const id of ['qa7-a', 'qa7-b']) {
    const result = await api.registerAgentSession({
      issueKey, sessionId: id, eventId: id + '-start', agentName: 'QA7',
      branchName: 'chat/' + id, planSummary: 'Check synthetic parcel sorting',
    });
    assert.ok(result.ok);
  }
  const readWorker = async sessionId => {
    const { sessions } = await api.getTeamAgentActivity({ issueKey, sessionId });
    assert.equal(sessions.length, 1);
    return sessions[0];
  };
  const sibling = structuredClone(await readWorker('qa7-b'));
  const target = await readWorker('qa7-a');
  const event = {
    issueKey, sessionId: target.sessionId, eventId: 'qa7-a-code',
    expectedRevision: String(target.revision), stage: 'coding',
    summary: 'Checking synthetic parcel sorting', addComment: false,
  };
  assert.ok((await api.postAgentProgress(event)).ok);
  const before = await api.getTeamAgentActivity({ projectKey: 'KAN' });
  assert.deepEqual(before.sessions.map(s => [s.sessionId, s.stage, s.revision]).sort(),
    [['qa7-a', 'coding', 2], ['qa7-b', 'planning', 1]]);
  const rejected = await api.postAgentProgress({
    ...event, eventId: 'qa7-a-stale', stage: 'testing', addComment: true,
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, 'STALE');
  assert.deepEqual(await api.getTeamAgentActivity({ projectKey: 'KAN' }), before);
  assert.deepEqual(await readWorker('qa7-b'), sibling);
  assert.equal((await readWorker('qa7-a')).revision, 2);
  assert.deepEqual(api.comments, []);
});
