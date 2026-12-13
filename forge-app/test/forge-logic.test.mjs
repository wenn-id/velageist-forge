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
    assert.equal(branch.status, 'ACTIVE');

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
    assert.equal(partial.status, 'partial');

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

  test('real progress handler: strict rejects 0, eligible 1, opt-outs 0, bypass 1', async (t) => {
    // Replace only external boundaries. Load the actual registration, storage
    // index, policy and transition paths from the Forge entry point.
    const stubs = {
      '@forge/resolver': 'export default class Resolver { define(){} getDefinitions(){} }',
      '@forge/kvs': 'export const kvs = new Map()',
      './confluence-client': 'export function fetchConfluencePage(){}',
      './teamwork-graph': 'export let fetchConfluenceLinkedGraph, fetchTeamworkGraphContext',
      './jira-client': [
        'export let attachRemoteLinkToJira, createLinkedChildTasks, enrichJiraIssueSpec,',
        ' fetchIssueDetails, postContextCoachComment, postShipReportComment,',
        ' searchJiraIssuesViaJql, updateReadinessLabels;',
        'export const calls = [];',
        'export function transitionJiraIssue(key, intent) { calls.push([key, intent]);',
        'return { transitioned: true, toStatus: "In Review" }; }',
      ].join(''),
    };
    const hooks = registerHooks({
      resolve(name, context, next) {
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
    const { registerAgentSession, postAgentProgress, getTeamAgentActivity } = await import('../src/index.js');
    const { calls } = await import('./jira-client');
    const { kvs } = await import('@forge/kvs');
    const oldKey = process.env.VELAGEIST_CI_PUBLIC_KEY;
    t.after(() => {
      if (oldKey === undefined) delete process.env.VELAGEIST_CI_PUBLIC_KEY;
      else process.env.VELAGEIST_CI_PUBLIC_KEY = oldKey;
    });
    process.env.VELAGEIST_CI_PUBLIC_KEY = publicKey;
    const register = () => registerAgentSession({ issueKey, branchName, headCommit, autoTransition: false });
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
