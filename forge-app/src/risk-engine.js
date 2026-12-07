/**
 * Pure Pre-Flight Blast-Radius & Sub-Task Decomposition Engine.
 * Evaluates whether a Jira ticket is safe for a single autonomous agent worktree
 * or should be decomposed / guarded with human review checkpoints.
 */

const RISK_RULES = [
  {
    id: 'security-auth',
    pattern: /\b(auth|oauth|jwt|token|password|secret|permission|rbac|acl|security|encrypt|credential|session|login)\b/i,
    label: 'Touches authentication, permissions, or secrets',
    weight: 28,
    mitigation: 'Require explicit security & negative-path unit tests before merging.',
  },
  {
    id: 'data-migration',
    pattern: /\b(migration|schema|database|sql|drop\s+table|alter\s+table|backfill|billing|payment|invoice|stripe)\b/i,
    label: 'Involves database schema, migration, or billing logic',
    weight: 28,
    mitigation: 'Add rollback plan and dry-run verification against staging data.',
  },
  {
    id: 'infra-deploy',
    pattern: /\b(deploy|terraform|kubernetes|k8s|docker|ci\/cd|pipeline|prod|production|dns|tls|webhook)\b/i,
    label: 'Impacts deployment pipeline or production infrastructure',
    weight: 18,
    mitigation: 'Verify in isolated environment and include smoke-test evidence.',
  },
  {
    id: 'multi-surface',
    pattern: /\b(refactor|rewrite|redesign|migrate|across\s+all|multiple\s+services|breaking\s+change|api\s+v\d)\b/i,
    label: 'Broad cross-cutting refactor or breaking API change',
    weight: 22,
    mitigation: 'Split into smaller incremental PRs to keep blast radius bounded.',
  },
];

export function extractJiraKeysFromText(text) {
  const matches = String(text || '').match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) || [];
  return [...new Set(matches)];
}

export function analyzeIssueRisk(issue) {
  const combined = `${issue.summary || ''}\n${issue.description || ''}\n${(issue.labels || []).join(' ')}`;
  const factors = [];

  for (const rule of RISK_RULES) {
    if (rule.pattern.test(combined)) {
      factors.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        mitigation: rule.mitigation,
      });
    }
  }

  // Check for unresolved blocking Jira dependencies
  const openBlockers = (issue.linkedIssues || []).filter(
    (link) =>
      /block/i.test(String(link.relation || '')) &&
      !/done|closed|resolved/i.test(String(link.status || ''))
  );
  if (openBlockers.length > 0) {
    factors.push({
      id: 'open-blockers',
      label: `Blocked by ${openBlockers.length} unresolved Jira issue(s): ${openBlockers
        .map((b) => b.key)
        .join(', ')}`,
      weight: 25,
      mitigation: 'Resolve or mock blocking issues before merging.',
    });
  }

  // Low context readiness increases AI hallucination / rework risk
  const readinessScore = issue.readiness?.score ?? 50;
  if (readinessScore < 50) {
    factors.push({
      id: 'low-context',
      label: `Low Context Readiness (${readinessScore}/100) increases rework risk`,
      weight: 25,
      mitigation: 'Click Enrich Engineering Spec or attach Confluence RFC before dispatch.',
    });
  } else if (readinessScore < 80) {
    factors.push({
      id: 'partial-context',
      label: `Partial Context Readiness (${readinessScore}/100) — some specs missing`,
      weight: 12,
      mitigation: 'Confirm edge cases and verification expectations before shipping.',
    });
  }

  const riskScore = Math.min(
    100,
    factors.reduce((sum, f) => sum + f.weight, 0)
  );
  const riskLevel = riskScore >= 55 ? 'high' : riskScore >= 25 ? 'medium' : 'low';

  const strategy =
    riskLevel === 'high'
      ? 'decompose-first'
      : riskLevel === 'medium'
        ? 'review-checkpoints'
        : 'single-worktree';

  const strategyLabel =
    strategy === 'decompose-first'
      ? 'Split into smaller tasks & enforce human review checkpoints'
      : strategy === 'review-checkpoints'
        ? 'Single worktree with mandatory test verification gate'
        : 'Safe for direct isolated worktree execution';

  const suggestedSubtasks = buildSuggestedSubtasks(issue, factors);

  return {
    riskScore,
    riskLevel,
    strategy,
    strategyLabel,
    factors,
    suggestedSubtasks,
  };
}

function buildSuggestedSubtasks(issue, factors) {
  const key = issue.issueKey || 'TASK';
  const title = (issue.summary || 'feature implementation').trim();
  const tasks = [
    {
      summary: `[${key}] Core implementation: ${title}`.slice(0, 120),
      description: `Implement the primary change for ${key} in an isolated Git worktree without unrelated edits.`,
    },
    {
      summary: `[${key}] Automated unit & edge-case tests`.slice(0, 120),
      description: `Add unit and regression tests verifying all acceptance criteria and failure paths for ${key}.`,
    },
  ];

  if (factors.some((f) => f.id === 'security-auth' || f.id === 'data-migration')) {
    tasks.push({
      summary: `[${key}] Security / rollback safety verification`.slice(0, 120),
      description: `Verify permission checks, input validation, and safe rollback behavior before PR review.`,
    });
  } else {
    tasks.push({
      summary: `[${key}] Docs, Ship Report & PR readiness check`.slice(0, 120),
      description: `Update documentation, run linter/typecheck, and sync Ship Confidence Report back to Jira.`,
    });
  }

  return tasks;
}
