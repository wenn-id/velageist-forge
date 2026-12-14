import { createPublicKey, verify } from 'node:crypto';

/**
 * Pure 6-dimension Context Readiness & Ship Confidence evaluation engine.
 */

export const VALID_STAGES = new Set(['planning', 'coding', 'testing', 'pr-ready', 'blocked']);

export const DEFAULT_WORKFLOW_POLICY = {
  autoTransitionOnStart: true,
  autoTransitionOnPrReady: true,
  requireVerificationForShip: true,
  discoverConfluenceSpecs: true,
  autoLabelReadiness: true,
  autoCoachLowContext: false,
};

// Guard output must not change the score that produced it.
export function isContextLabel(label) {
  return label !== 'velageist-ready' && label !== 'velageist-needs-context';
}

export function projectKeyFromIssue(issueKey) {
  const parts = String(issueKey || '').trim().toUpperCase().split('-');
  return parts.length > 1 ? parts[0] : 'GENERAL';
}

export function slugifyBranch(issueKey, summary) {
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

/**
 * Scores a Jira issue across 6 engineering context dimensions (0–100).
 */
export function computeReadiness(issue) {
  const desc = (issue.description || '').trim();
  const hasMeaningfulSummary = (issue.summary || '').trim().length >= 8;
  const hasDescription = desc.length >= 40;
  const hasAcceptanceCriteria =
    /acceptance|criteria|given\s|when\s|then\s|expected|checklist|-\s*\[|should\s|must\s|verification plan/i.test(
      desc
    );
  const hasDocsOrLinks =
    (issue.confluenceDocs?.length || 0) > 0 || (issue.remoteLinks?.length || 0) > 0;
  const hasGraphSignals =
    issue.labels?.some(isContextLabel) ||
    (issue.linkedIssues?.length || 0) > 0 ||
    (issue.recentComments?.length || 0) > 0;
  const hasOwnership =
    Boolean(issue.priority && issue.priority !== 'None') ||
    Boolean(issue.assignee && issue.assignee !== 'Unassigned');

  const checks = [
    { id: 'summary', label: 'Clear issue title', passed: hasMeaningfulSummary, weight: 15 },
    { id: 'description', label: 'Detailed description (>= 40 chars)', passed: hasDescription, weight: 25 },
    {
      id: 'acceptance',
      label: 'Testable acceptance criteria / verification plan',
      passed: hasAcceptanceCriteria,
      weight: 25,
    },
    {
      id: 'docs',
      label: 'Confluence spec or linked reference doc',
      passed: hasDocsOrLinks,
      weight: 15,
    },
    {
      id: 'signals',
      label: 'Labels, linked issues, or discussion context',
      passed: hasGraphSignals,
      weight: 10,
    },
    { id: 'ownership', label: 'Priority or assignee set', passed: hasOwnership, weight: 10 },
  ];

  const score = checks.reduce((sum, item) => sum + (item.passed ? item.weight : 0), 0);
  const level = score >= 80 ? 'ready' : score >= 50 ? 'partial' : 'needs-context';
  const missing = checks.filter((c) => !c.passed).map((c) => c.label);

  return { score, level, checks, missing };
}

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function isCommit(value) {
  return typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
}

// The signer attests the complete required suite. Reject additions that could
// contradict the signed counts (for example, an extra failed check).
export function evidenceBytes(issueKey, branchName, evidence) {
  const { version, source, runId, commit, completedAt, conclusion, total, passed, failed, skipped } = evidence;
  return Buffer.from(JSON.stringify([
    'velageist.ship', version, issueKey, branchName, source, runId, commit,
    completedAt, conclusion, total, passed, failed, skipped,
  ]));
}

function validateCi({ issueKey, branchName, headCommit, evidence: e, now, publicKey }) {
  if (!isCommit(headCommit) || e.commit !== headCommit || !issueKey || !branchName) {
    return 'CI commit does not match an established session head.';
  }
  if (e.version !== 1 || Object.keys(e).length !== 11 ||
      typeof e.runId !== 'string' || !/^[a-zA-Z0-9._:/-]{1,160}$/.test(e.runId)) {
    return 'Invalid CI evidence version, fields or run reference.';
  }
  if (typeof e.completedAt !== 'string') return 'Missing CI completion time.';
  const end = Date.parse(e.completedAt);
  if (!Number.isFinite(end) || new Date(end).toISOString() !== e.completedAt ||
      end > now || now - end > MAX_AGE_MS) {
    return 'CI completion time must be within the last 24 hours.';
  }
  if (e.conclusion !== 'success' || !Number.isSafeInteger(e.total) || e.total < 1 ||
      e.passed !== e.total || e.failed !== 0 || e.skipped !== 0) {
    return 'All required checks must pass with no failures or skips.';
  }
  if (!publicKey) return 'CI verification key is not configured.';
  try {
    const key = createPublicKey(publicKey);
    if (key.asymmetricKeyType === 'ed25519' && typeof e.signature === 'string' &&
        /^[A-Za-z0-9+/]{86}==$/.test(e.signature) &&
        verify(null, evidenceBytes(issueKey, branchName, e), key, Buffer.from(e.signature, 'base64'))) {
      return null;
    }
  } catch {
    // Invalid configuration and malformed signatures both fail closed.
  }
  return 'CI signature could not be verified for this issue and branch.';
}

export function evaluateShipConfidence({
  stage, testResults, evidence, issueKey, branchName, headCommit,
  policy = DEFAULT_WORKFLOW_POLICY, now = Date.now(), publicKey,
}) {
  const result = (status, source, reason) => ({
    status, source, reason, verified: status === 'verified',
  });
  if (stage === 'blocked') return result('blocked', 'none', 'Agent reported a blocker.');
  if (stage !== 'pr-ready') return result('in-progress', 'none', 'Awaiting PR readiness.');
  if (policy.requireVerificationForShip === false) {
    return result('policy-bypass', 'policy', 'Policy allows review without verification.');
  }
  const reject = (source, reason) => result('unverified', source, reason);
  if (testResults) {
    return reject('self-report', 'Text output cannot verify a run. Submit signed CI evidence separately.');
  }
  if (!evidence) return reject('none', 'Missing CI evidence for this update.');
  if (evidence.source === 'local') return reject('local', 'Local results need CI confirmation.');
  if (evidence.source !== 'ci') return reject('self-report', 'Unrecognized or self-reported result.');
  const error = validateCi({ issueKey, branchName, headCommit, evidence, now, publicKey });
  if (error) return reject('ci-claim', error);
  return {
    ...result('verified', 'ci', `CI ${evidence.runId} passed ${evidence.total} checks on ${headCommit.slice(0, 12)}.`),
    commit: headCommit,
    runId: evidence.runId,
    completedAt: evidence.completedAt,
    total: evidence.total,
  };
}

// Recheck persisted claims on read so legacy approvals and expired runs
// cannot appear as current verified work in the panel or project metrics.
export function currentSession(session, now = Date.now()) {
  const c = session?.confidence;
  if (!c?.verified) return session;
  const age = now - Date.parse(c.completedAt);
  if (c.source === 'ci' && isCommit(c.commit) && c.commit === session.headCommit &&
      age >= 0 && age <= MAX_AGE_MS) return session;
  return {
    ...session,
    confidence: { status: 'unverified', verified: false, source: 'none',
      reason: 'Previous verification expired or lacks commit-specific CI evidence.' },
  };
}

/**
 * Picks the best available Jira workflow transition for a Velageist lifecycle event.
 */
export function selectTransitionTarget(transitions, targetIntent) {
  if (!Array.isArray(transitions) || transitions.length === 0) return null;

  const byIntent = {
    'in-progress': {
      names: ['in progress', 'doing', 'working', 'started', 'selected for development'],
      categoryKey: 'indeterminate',
    },
    'in-review': {
      names: ['in review', 'code review', 'review', 'pr review', 'testing', 'qa', 'done'],
      categoryKey: 'done',
    },
  };

  const rule = byIntent[targetIntent];
  if (!rule) return null;

  for (const preferredName of rule.names) {
    const exact = transitions.find(
      (t) => String(t.name || '').trim().toLowerCase() === preferredName ||
        String(t.to?.name || '').trim().toLowerCase() === preferredName
    );
    if (exact) return exact;
  }

  const byCategory = transitions.find(
    (t) => String(t.to?.statusCategory?.key || '').toLowerCase() === rule.categoryKey
  );
  return byCategory || null;
}

export function buildVelageistPrompt(issue) {
  const lines = [
    `Implement Jira issue ${issue.issueKey}: ${issue.summary}`,
    `Type: ${issue.issueType} | Priority: ${issue.priority} | Status: ${issue.status}`,
    `Suggested isolated worktree branch: ${issue.suggestedBranchName}`,
    `Context Readiness Score: ${issue.readiness.score}/100 (${issue.readiness.level})`,
  ];

  if (issue.labels?.length) {
    lines.push(`Labels: ${issue.labels.join(', ')}`);
  }
  if (issue.readiness.missing?.length) {
    lines.push(`Context Gaps: ${issue.readiness.missing.join(' | ')}`);
  }
  if (issue.description) {
    lines.push(`\nDescription & Acceptance Criteria:\n${issue.description}`);
  }
  if (issue.confluenceDocs?.length) {
    lines.push(
      `\nMatched Confluence Specs:\n${issue.confluenceDocs
        .map((d) => `- ${d.title} (${d.url})\n  Excerpt: ${d.excerpt}`)
        .join('\n')}`
    );
  }
  if (issue.remoteLinks?.length) {
    lines.push(
      `\nLinked References:\n${issue.remoteLinks.map((r) => `- ${r.title}: ${r.url}`).join('\n')}`
    );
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
    `\nWorkflow (velageist-atlassian-bridge):\n1. Review the requirements and matched Confluence specs before editing.\n2. Implement cleanly on isolated branch ${issue.suggestedBranchName}.\n3. Run unit tests, typecheck, and linter and capture exact verification output.\n4. Report PR readiness and URL via post-agent-progress. Text is self-reported. Signed CI evidence must arrive through the bridge.`
  );
  return lines.join('\n');
}

export function summarizeProjectReadiness(issues, sessions) {
  const totalIssues = issues.length;
  const avgScore =
    totalIssues > 0
      ? Math.round(issues.reduce((sum, i) => sum + (i.readiness?.score ?? 0), 0) / totalIssues)
      : 0;
  const readyIssues = issues.filter((i) => (i.readiness?.score ?? 0) >= 80);
  const needsContextIssues = issues.filter((i) => (i.readiness?.score ?? 0) < 50);

  const prReadySessions = sessions.filter((s) => s.stage === 'pr-ready');
  const verifiedShips = prReadySessions.filter((s) => s.confidence?.verified).length;
  const verifiedShipRate =
    prReadySessions.length > 0 ? Math.round((verifiedShips / prReadySessions.length) * 100) : 100;

  return {
    totalIssues,
    avgScore,
    readyCount: readyIssues.length,
    needsContextCount: needsContextIssues.length,
    activeSessionsCount: sessions.length,
    prReadyCount: prReadySessions.length,
    verifiedShips,
    verifiedShipRate,
    topReady: readyIssues.slice(0, 5).map((i) => ({
      issueKey: i.issueKey,
      summary: i.summary,
      score: i.readiness.score,
    })),
    topNeedsContext: needsContextIssues.slice(0, 5).map((i) => ({
      issueKey: i.issueKey,
      summary: i.summary,
      score: i.readiness.score,
      missing: i.readiness.missing,
    })),
  };
}
