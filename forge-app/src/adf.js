/**
 * Pure Atlassian Document Format (ADF) helpers for Velageist Forge.
 */

export function extractAdfText(node) {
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

export function buildAdfShipReportComment({
  stage,
  agentName,
  branchName,
  summary,
  testResults,
  prUrl,
  confidenceStatus,
  confidenceReason,
  transitionedTo,
}) {
  const badgeText =
    confidenceStatus === 'verified'
      ? 'VERIFIED'
      : confidenceStatus === 'unverified'
        ? 'UNVERIFIED — MISSING TEST EVIDENCE'
        : 'IN PROGRESS';

  const content = [
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: `Velageist Ship Report — [${String(stage).toUpperCase()}]` }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Agent: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: `${agentName}  |  ` },
        { type: 'text', text: 'Branch: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: branchName, marks: [{ type: 'code' }] },
        { type: 'text', text: '  |  ' },
        { type: 'text', text: 'Confidence: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: badgeText },
      ],
    },
  ];

  if (summary) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Summary: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: summary },
      ],
    });
  }

  if (testResults) {
    content.push({
      type: 'codeBlock',
      attrs: { language: 'text' },
      content: [{ type: 'text', text: `Verification Output:\n${testResults}` }],
    });
  } else if (confidenceReason) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Verification Gate Note: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: confidenceReason },
      ],
    });
  }

  if (prUrl) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Pull Request: ', marks: [{ type: 'strong' }] },
        {
          type: 'text',
          text: prUrl,
          marks: [{ type: 'link', attrs: { href: prUrl } }],
        },
      ],
    });
  }

  if (transitionedTo) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Workflow Transition: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: `Automatically moved Jira status to "${transitionedTo}".` },
      ],
    });
  }

  return {
    type: 'doc',
    version: 1,
    content,
  };
}

/**
 * Appends a structured Velageist Engineering Spec section (Acceptance Criteria,
 * Edge Cases, Verification Plan) onto an existing Jira ADF description.
 */
export function appendSpecTemplateToAdf(existingDoc, { issueKey, summary, acceptanceCriteria, testPlan }) {
  const baseContent =
    existingDoc && existingDoc.type === 'doc' && Array.isArray(existingDoc.content)
      ? [...existingDoc.content]
      : [];

  const criteriaItems =
    Array.isArray(acceptanceCriteria) && acceptanceCriteria.length > 0
      ? acceptanceCriteria
      : [
          `Implement the required behavior for ${issueKey}: ${summary || 'this ticket'}.`,
          'Handle invalid input and error states gracefully without breaking existing flows.',
          'Keep changes scoped to an isolated Git worktree branch and avoid unrelated refactors.',
        ];

  const verificationItems =
    Array.isArray(testPlan) && testPlan.length > 0
      ? testPlan
      : [
          'Add or update unit tests covering the happy path and edge cases.',
          'Run typecheck, linter, and test suite locally and record pass output in Velageist.',
        ];

  const toBulletList = (items) => ({
    type: 'bulletList',
    content: items.map((text) => ({
      type: 'listItem',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: String(text) }],
        },
      ],
    })),
  });

  const appended = [
    { type: 'rule' },
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Velageist Engineering Spec' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Acceptance Criteria:', marks: [{ type: 'strong' }] }],
    },
    toBulletList(criteriaItems),
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Verification Plan:', marks: [{ type: 'strong' }] }],
    },
    toBulletList(verificationItems),
  ];

  return {
    type: 'doc',
    version: 1,
    content: [...baseContent, ...appended],
  };
}

export function buildAdfContextCoachComment({ issueKey, score, missing }) {
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: `Velageist Autonomous Context Coach — ${score}/100` }],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `${issueKey} currently has a low Context Readiness Score (${score}/100). Adding the missing engineering context below before dispatching to a developer or AI coding agent reduces rework:`,
          },
        ],
      },
      {
        type: 'bulletList',
        content: (missing || []).map((gap) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: String(gap) }] }],
        })),
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Tip: Open the Velageist Agent Bridge panel on this issue and click "Enrich Engineering Spec" to scaffold Acceptance Criteria & a Verification Plan in one click.',
            marks: [{ type: 'em' }],
          },
        ],
      },
    ],
  };
}
