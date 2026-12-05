import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  CodeBlock,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const STAGE_APPEARANCE = {
  planning: 'default',
  coding: 'inprogress',
  testing: 'moved',
  'pr-ready': 'success',
  blocked: 'removed',
};

const READINESS_APPEARANCE = {
  ready: 'success',
  partial: 'moved',
  'needs-context': 'removed',
};

const App = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getPanelData');
      if (result?.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load Velageist bridge data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDispatch = async () => {
    if (!data?.issue) return;
    setBusy(true);
    try {
      await invoke('dispatchFromPanel', {
        agentName: 'Velageist Multi-Agent Workspace',
        branchName: data.issue.suggestedBranchName,
        planSummary: `Ready for isolated worktree execution on ${data.issue.issueKey}`,
      });
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStage = async (stage, summary) => {
    setBusy(true);
    try {
      await invoke('updateStageFromPanel', { stage, summary, addComment: false });
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    try {
      await invoke('clearSession');
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Text>Loading Velageist Agent Bridge...</Text>;
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load context">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const issue = data?.issue;
  const readiness = issue?.readiness;
  const session = data?.activeSession;
  const dispatchPayload = JSON.stringify(
    {
      issueKey: issue?.issueKey,
      summary: issue?.summary,
      branchSlug: issue?.suggestedBranchSlug,
      branchName: issue?.suggestedBranchName,
      readinessScore: readiness?.score,
      description: issue?.description,
    },
    null,
    2
  );

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading as="h3">Velageist — Agent Context Bridge</Heading>
        <Button appearance="subtle" onClick={loadData} isDisabled={busy}>
          Refresh
        </Button>
      </Inline>

      {readiness ? (
        <Box>
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Text>Context Readiness:</Text>
              <Badge appearance={readiness.score >= 80 ? 'added' : 'important'}>
                {readiness.score}/100
              </Badge>
              <Lozenge appearance={READINESS_APPEARANCE[readiness.level] || 'default'}>
                {readiness.level}
              </Lozenge>
            </Inline>
            {readiness.missing?.length > 0 ? (
              <Text>Missing before dispatch: {readiness.missing.join(' · ')}</Text>
            ) : (
              <Text>All agent context checks passed. Ready to ship in an isolated worktree.</Text>
            )}
          </Stack>
        </Box>
      ) : null}

      {session ? (
        <SectionMessage
          appearance={session.stage === 'blocked' ? 'warning' : 'information'}
          title={`Active Session: ${session.agentName}`}
        >
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Text>Stage:</Text>
              <Lozenge appearance={STAGE_APPEARANCE[session.stage] || 'default'}>
                {session.stage}
              </Lozenge>
            </Inline>
            <Text>Branch: {session.branchName}</Text>
            {session.summary ? <Text>Latest: {session.summary}</Text> : null}
            {session.testResults ? <Text>Verification: {session.testResults}</Text> : null}
            {session.prUrl ? <Link href={session.prUrl}>Open Pull Request</Link> : null}
            {session.history?.length > 1 ? (
              <Stack space="space.050">
                <Text>Timeline:</Text>
                {session.history.slice(-4).map((h, idx) => (
                  <Text key={`${h.at}-${idx}`}>
                    [{h.stage}] {h.summary}
                  </Text>
                ))}
              </Stack>
            ) : null}
          </Stack>
        </SectionMessage>
      ) : (
        <SectionMessage appearance="discovery" title="Ready for Velageist">
          <Text>
            No active coding agent is attached to {issue?.issueKey} yet. Launch this ticket from
            Velageist Desktop or invoke the Atlassian MCP tool get-issue-context-bundle.
          </Text>
        </SectionMessage>
      )}

      <Inline space="space.100">
        <Button appearance="primary" onClick={handleDispatch} isDisabled={busy}>
          {session ? 'Re-dispatch to Velageist' : 'Mark Dispatched to Velageist'}
        </Button>
        {session && session.stage !== 'pr-ready' ? (
          <Button
            appearance="subtle"
            onClick={() => handleQuickStage('pr-ready', 'Marked PR ready from Jira panel')}
            isDisabled={busy}
          >
            Mark PR Ready
          </Button>
        ) : null}
        {session ? (
          <Button appearance="subtle" onClick={handleClear} isDisabled={busy}>
            Clear Session
          </Button>
        ) : null}
      </Inline>

      <Box>
        <Text>Velageist Dispatch Payload (for Desktop Launcher or rovo:mcp):</Text>
        <CodeBlock language="json" text={dispatchPayload} />
      </Box>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
