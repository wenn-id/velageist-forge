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

const MissionControlApp = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoke('getMissionData');
      setData(res);
    } catch (err) {
      setError(err?.message || 'Failed to load Velageist Mission Control.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRotateToken = async () => {
    setBusy(true);
    try {
      const res = await invoke('rotateToken');
      setData((prev) => (prev ? { ...prev, bridgeToken: res.bridgeToken } : prev));
      setShowToken(true);
    } finally {
      setBusy(false);
    }
  };

  const handleClearSession = async (issueKey) => {
    setBusy(true);
    try {
      await invoke('clearProjectSession', { issueKey });
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Text>Loading Velageist Mission Control...</Text>;
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Mission Control Error">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const sessions = data?.activity?.sessions || [];
  const issues = data?.issues || [];
  const token = data?.bridgeToken || '';
  const readyCount = issues.filter((i) => i.readiness?.score >= 80).length;

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading as="h2">Velageist Mission Control — {data?.projectKey || 'Project'}</Heading>
          <Text>
            Live visibility across local multi-agent worktrees bridged with Atlassian Forge & MCP.
          </Text>
        </Stack>
        <Button appearance="primary" onClick={loadData} isDisabled={busy}>
          Refresh Dashboard
        </Button>
      </Inline>

      <Inline space="space.200">
        <Box>
          <Inline space="space.100" alignBlock="center">
            <Text>Active Agent Sessions:</Text>
            <Badge appearance="primary">{sessions.length}</Badge>
          </Inline>
        </Box>
        <Box>
          <Inline space="space.100" alignBlock="center">
            <Text>Tracked Issues:</Text>
            <Badge>{issues.length}</Badge>
          </Inline>
        </Box>
        <Box>
          <Inline space="space.100" alignBlock="center">
            <Text>Context-Ready Issues (&gt;=80):</Text>
            <Badge appearance="added">{readyCount}</Badge>
          </Inline>
        </Box>
      </Inline>

      <Stack space="space.150">
        <Heading as="h3">Active Coding Agent Sessions</Heading>
        {sessions.length === 0 ? (
          <SectionMessage appearance="information" title="No active local agents yet">
            <Text>
              Connect the Velageist Desktop Client using the bridge token below, pick any Jira
              ticket, and click Start Working in Worktree to see live agent sessions here.
            </Text>
          </SectionMessage>
        ) : (
          sessions.map((s) => (
            <SectionMessage
              key={s.issueKey}
              appearance={s.stage === 'blocked' ? 'warning' : 'information'}
              title={`${s.issueKey} — ${s.agentName}`}
            >
              <Stack space="space.075">
                <Inline space="space.100" alignBlock="center">
                  <Lozenge appearance={STAGE_APPEARANCE[s.stage] || 'default'}>{s.stage}</Lozenge>
                  <Text>Branch: {s.branchName}</Text>
                </Inline>
                {s.summary ? <Text>Summary: {s.summary}</Text> : null}
                {s.testResults ? <Text>Verification: {s.testResults}</Text> : null}
                <Inline space="space.100" alignBlock="center">
                  {s.prUrl ? <Link href={s.prUrl}>Open Pull Request</Link> : null}
                  <Button
                    appearance="subtle"
                    onClick={() => handleClearSession(s.issueKey)}
                    isDisabled={busy}
                  >
                    Clear
                  </Button>
                </Inline>
              </Stack>
            </SectionMessage>
          ))
        )}
      </Stack>

      <Stack space="space.150">
        <Heading as="h3">Project Issues & Context Readiness</Heading>
        {issues.length === 0 ? (
          <Text>No issues found in project {data?.projectKey}. Create a Jira issue to begin.</Text>
        ) : (
          issues.slice(0, 12).map((issue) => (
            <Box key={issue.issueKey}>
              <Inline spread="space-between" alignBlock="center">
                <Inline space="space.100" alignBlock="center">
                  <Lozenge appearance="default">{issue.issueKey}</Lozenge>
                  <Text>{issue.summary}</Text>
                </Inline>
                <Inline space="space.100" alignBlock="center">
                  <Badge appearance={issue.readiness?.score >= 80 ? 'added' : 'important'}>
                    Context {issue.readiness?.score ?? 0}/100
                  </Badge>
                  <Lozenge appearance="inprogress">{issue.status}</Lozenge>
                </Inline>
              </Inline>
            </Box>
          ))
        )}
      </Stack>

      <SectionMessage appearance="discovery" title="Pair Velageist Desktop Client">
        <Stack space="space.100">
          <Text>
            Paste your Forge Web Trigger URL and Workspace Bridge Token inside Velageist Desktop
            (Command Palette → Jira: Open Velageist Bridge) to stream live issues and sync agent
            progress.
          </Text>
          <Inline space="space.100">
            <Button appearance="subtle" onClick={() => setShowToken((v) => !v)}>
              {showToken ? 'Hide Bridge Token' : 'Reveal Bridge Token'}
            </Button>
            <Button appearance="subtle" onClick={handleRotateToken} isDisabled={busy}>
              Rotate Token
            </Button>
          </Inline>
          {showToken && token ? <CodeBlock language="text" text={token} /> : null}
        </Stack>
      </SectionMessage>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <MissionControlApp />
  </React.StrictMode>
);
