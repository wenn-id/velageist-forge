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
    (issue.labels?.length || 0) > 0 ||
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

/**
 * Evaluates whether a coding agent's progress report satisfies the Ship Confidence gate.
 */
export function evaluateShipConfidence({ stage, testResults, prUrl, policy = DEFAULT_WORKFLOW_POLICY }) {
  const normalizedStage = String(stage || 'coding').toLowerCase();
  const evidence = String(testResults || '').trim();
  const hasFailureKeyword = /\b(fail|failed|error|errors:\s*[1-9]|0\s+pass)\b/i.test(evidence) &&
    !/\b0\s+fail|\b0\s+error/i.test(evidence);
  const hasPassSignal = /\b(pass|passed|ok|0\s+errors?|0\s+fail|success|lint\s+clean)\b/i.test(evidence);

  if (normalizedStage === 'blocked') {
    return {
      status: 'blocked',
      verified: false,
      reason: 'Agent reported a blocker requiring human input.',
    };
  }

  if (normalizedStage !== 'pr-ready') {
    return {
      status: 'in-progress',
      verified: false,
      reason: `Session currently in ${normalizedStage} stage.`,
    };
  }

  if (!policy.requireVerificationForShip) {
    return {
      status: 'verified',
      verified: true,
      reason: 'Verification gate disabled by project policy.',
    };
  }

  if (!evidence) {
    return {
      status: 'unverified',
      verified: false,
      reason: 'Marked PR Ready without test/typecheck verification evidence.',
    };
  }

  if (hasFailureKeyword) {
    return {
      status: 'unverified',
      verified: false,
      reason: 'Verification output indicates test or build failures.',
    };
  }

  if (!hasPassSignal && evidence.length < 12) {
    return {
      status: 'unverified',
      verified: false,
      reason: 'Verification output is too brief to confirm tests passed.',
    };
  }

  return {
    status: 'verified',
    verified: true,
    reason: prUrl
      ? 'Tests verified and PR link attached.'
      : 'Tests verified locally (add PR URL when opened).',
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
    `\nWorkflow (velageist-atlassian-bridge):\n1. Review the requirements and matched Confluence specs before editing.\n2. Implement cleanly on isolated branch ${issue.suggestedBranchName}.\n3. Run unit tests, typecheck, and linter and capture exact verification output.\n4. Report stage "pr-ready", verification evidence, and PR URL via post-agent-progress.`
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
