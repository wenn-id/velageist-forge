import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

// Lightweight pure unit checks verifying Velageist Forge contract & readiness rules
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

function computeReadiness(issue) {
  const desc = (issue.description || '').trim();
  const checks = [
    { id: 'summary', passed: (issue.summary || '').trim().length >= 8, weight: 20 },
    { id: 'description', passed: desc.length >= 40, weight: 30 },
    {
      id: 'acceptance',
      passed: /acceptance|criteria|given\s|when\s|then\s|expected|checklist|-\s*\[|should\s|must\s/i.test(desc),
      weight: 30,
    },
    {
      id: 'signals',
      passed:
        (issue.labels?.length || 0) > 0 ||
        (issue.linkedIssues?.length || 0) > 0 ||
        (issue.recentComments?.length || 0) > 0,
      weight: 10,
    },
    {
      id: 'ownership',
      passed:
        Boolean(issue.priority && issue.priority !== 'None') ||
        Boolean(issue.assignee && issue.assignee !== 'Unassigned'),
      weight: 10,
    },
  ];
  const score = checks.reduce((s, c) => s + (c.passed ? c.weight : 0), 0);
  const level = score >= 80 ? 'ready' : score >= 50 ? 'partial' : 'needs-context';
  return { score, level };
}

describe('Velageist Forge App logic', () => {
  test('slugifyBranch formats Jira key + summary cleanly', () => {
    assert.equal(slugifyBranch('KAN-1', 'Add Health Check Endpoint!'), 'kan-1-add-health-check-endpoint');
  });

  test('computeReadiness returns ready (100) for complete spec and needs-context for sparse ticket', () => {
    const rich = computeReadiness({
      summary: 'Add health check endpoint for API',
      description: 'Expose GET /health returning 200 OK.\nAcceptance criteria: must return uptime JSON.',
      labels: ['backend'],
      priority: 'High',
      assignee: 'Alwan',
    });
    assert.equal(rich.score, 100);
    assert.equal(rich.level, 'ready');

    const sparse = computeReadiness({
      summary: 'Fix',
      description: 'broken',
      labels: [],
      priority: 'None',
      assignee: 'Unassigned',
    });
    assert.equal(sparse.score, 0);
    assert.equal(sparse.level, 'needs-context');
  });
});
