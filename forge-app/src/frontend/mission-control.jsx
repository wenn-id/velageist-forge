import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  CodeBlock,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Toggle,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const STAGE_APPEARANCE = {
  planning: 'default',
  coding: 'inprogress',
  testing: 'moved',
  'pr-ready': 'success',
  blocked: 'removed',
};

const RISK_APPEARANCE = {
  low: 'success',
  medium: 'moved',
  high: 'removed',
};

const CONFIDENCE_APPEARANCE = {
  verified: 'success',
  unverified: 'removed',
  'policy-bypass': 'moved',
  blocked: 'removed',
  'in-progress': 'inprogress',
};

const GRAPH_STATUS_APPEARANCE = {
  connected: 'success',
  partial: 'moved',
  'consent-needed': 'removed',
  unavailable: 'default',
};

const GRAPH_STATUS_LABEL = {
  connected: 'CONNECTED',
  empty: 'EMPTY',
  partial: 'PARTIAL',
  'consent-needed': 'CONSENT NEEDED',
  unavailable: 'UNAVAILABLE',
};

const ASSIGNED_WORK_HEAD = {
  cells: [
    { key: 'key', content: 'Issue', isSortable: true },
    { key: 'summary', content: 'Summary' },
    { key: 'status', content: 'Status', isSortable: true },
    { key: 'link', content: 'Link' },
  ],
};

const SESSIONS_HEAD = {
  cells: [
    { key: 'issue', content: 'Issue', isSortable: true },
    { key: 'agent', content: 'Agent & Branch' },
    { key: 'stage', content: 'Stage', isSortable: true },
    { key: 'confidence', content: 'Ship Confidence' },
    { key: 'evidence', content: 'Verification / PR' },
    { key: 'actions', content: 'Actions' },
  ],
};

const ISSUES_HEAD = {
  cells: [
    { key: 'issue', content: 'Issue', isSortable: true },
    { key: 'summary', content: 'Summary' },
    { key: 'status', content: 'Jira Status', isSortable: true },
    { key: 'readiness', content: 'Readiness', isSortable: true },
    { key: 'risk', content: 'Risk', isSortable: true },
    { key: 'action', content: 'Action' },
  ],
};

const GUARD_HEAD = {
  cells: [
    { key: 'issue', content: 'Issue' },
    { key: 'event', content: 'Trigger Event' },
    { key: 'readiness', content: 'Readiness' },
    { key: 'risk', content: 'Risk' },
    { key: 'actions', content: 'Autonomous Actions Taken' },
  ],
};

const MissionControlApp = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [teamGraph, setTeamGraph] = useState(null);
  const [graphLoading, setGraphLoading] = useState(true);
  const [graphError, setGraphError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const loadTeamGraph = async () => {
    setGraphLoading(true);
    setGraphError(null);
    try {
      const res = await invoke('getTeamGraph');
      setTeamGraph(res);
    } catch (err) {
      setGraphError(err?.message || 'Failed to query Atlassian Teamwork Graph.');
    } finally {
      setGraphLoading(false);
    }
  };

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
    loadTeamGraph();
  }, []);

  const handleTogglePolicy = async (key, checked) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('updatePolicy', { [key]: checked });
      setData((prev) => (prev ? { ...prev, policy: res.policy } : prev));
      setNotice('Saved Velageist workflow policy.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateToken = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('rotateToken');
      setData((prev) => (prev ? { ...prev, bridgeToken: res.bridgeToken } : prev));
      setShowToken(true);
      setNotice('Rotated encrypted bridge token. Update the token in Velageist Desktop.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearSession = async ({ issueKey, sessionId, revision }) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await invoke('clearProjectSession', {
        issueKey, sessionId, expectedRevision: revision, eventId: crypto.randomUUID(),
      });
      if (result?.error) setNotice(result.error);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleEnrichIssue = async (issueKey) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('enrichProjectIssue', { issueKey });
      if (res?.ok) {
        setNotice(`Enriched ${issueKey} — new Context Readiness: ${res.newReadinessScore}/100.`);
      }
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
  const triggerFeed = data?.triggerFeed || [];
  const metrics = data?.metrics || {
    totalIssues: issues.length,
    avgScore: 0,
    readyCount: 0,
    needsContextCount: 0,
    activeSessionsCount: sessions.length,
    prReadyCount: 0,
    verifiedShipRate: 100,
  };
  const policy = data?.policy || {};
  const token = data?.bridgeToken || '';

  const sessionRows = sessions.map((s) => ({
    key: `${s.issueKey}:${s.sessionId}`,
    cells: [
      { key: 'issue', content: <Lozenge appearance="default">{s.issueKey}</Lozenge> },
      {
        key: 'agent',
        content: (
          <Stack space="space.025">
            <Text>
              <Strong>{s.agentName}</Strong>
            </Text>
            <Text>{s.branchName} · {s.sessionId}</Text>
          </Stack>
        ),
      },
      {
        key: 'stage',
        content: <Lozenge appearance={STAGE_APPEARANCE[s.stage] || 'default'}>{s.stage}</Lozenge>,
      },
      {
        key: 'confidence',
        content: s.confidence ? (
          <Lozenge appearance={CONFIDENCE_APPEARANCE[s.confidence.status] || 'default'}>
            {s.confidence.status === 'verified'
              ? 'VERIFIED'
              : s.confidence.status.toUpperCase()}
          </Lozenge>
        ) : (
          <Lozenge>TRACKED</Lozenge>
        ),
      },
      {
        key: 'evidence',
        content: (
          <Stack space="space.025">
            {s.testResults ? <Text>{s.testResults}</Text> : <Text>{s.summary || '—'}</Text>}
            {s.confidence?.reason ? <Text>{s.confidence.reason}</Text> : null}
            {s.prUrl ? <Link href={s.prUrl}>Open PR</Link> : null}
          </Stack>
        ),
      },
      {
        key: 'actions',
        content: (
          <Button
            appearance="subtle"
            onClick={() => handleClearSession(s)}
            isDisabled={busy}
          >
            Clear
          </Button>
        ),
      },
    ],
  }));

  const issueRows = issues.map((issue) => {
    const score = issue.readiness?.score ?? 0;
    const riskLevel = issue.risk?.riskLevel || 'low';
    return {
      key: issue.issueKey,
      cells: [
        { key: 'issue', content: <Lozenge appearance="default">{issue.issueKey}</Lozenge> },
        { key: 'summary', content: <Text>{issue.summary}</Text> },
        { key: 'status', content: <Lozenge appearance="inprogress">{issue.status}</Lozenge> },
        {
          key: 'readiness',
          content: <Badge appearance={score >= 80 ? 'added' : 'important'}>{score}/100</Badge>,
        },
        {
          key: 'risk',
          content: (
            <Lozenge appearance={RISK_APPEARANCE[riskLevel] || 'default'}>
              {String(riskLevel).toUpperCase()}
            </Lozenge>
          ),
        },
        {
          key: 'action',
          content:
            score < 80 ? (
              <Button
                appearance="subtle"
                onClick={() => handleEnrichIssue(issue.issueKey)}
                isDisabled={busy}
              >
                Enrich Spec
              </Button>
            ) : (
              <Lozenge appearance="success">AGENT READY</Lozenge>
            ),
        },
      ],
    };
  });

  const guardRows = triggerFeed.map((e, idx) => ({
    key: `${e.issueKey}-${idx}`,
    cells: [
      { key: 'issue', content: <Lozenge appearance="default">{e.issueKey}</Lozenge> },
      { key: 'event', content: <Text>{e.eventType}</Text> },
      {
        key: 'readiness',
        content: (
          <Badge appearance={e.readinessScore >= 80 ? 'added' : 'important'}>
            {e.readinessScore}/100
          </Badge>
        ),
      },
      {
        key: 'risk',
        content: (
          <Lozenge appearance={RISK_APPEARANCE[e.riskLevel] || 'default'}>
            {String(e.riskLevel || 'low').toUpperCase()}
          </Lozenge>
        ),
      },
      {
        key: 'actions',
        content: (
          <Text>
            {[
              e.appliedLabel ? `Labeled "${e.appliedLabel}"` : null,
              e.coached ? 'Posted Context Coach comment' : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Audited silently'}
          </Text>
        ),
      },
    ],
  }));

  const assignedWorkRows = (teamGraph?.assignedWork || []).map((w) => ({
    key: w.id || w.key,
    cells: [
      { key: 'key', content: <Lozenge appearance="default">{w.key}</Lozenge> },
      { key: 'summary', content: <Text>{w.summary}</Text> },
      { key: 'status', content: <Lozenge appearance="inprogress">{w.status}</Lozenge> },
      {
        key: 'link',
        content: w.url ? <Link href={w.url}>Open in Jira</Link> : <Text>—</Text>,
      },
    ],
  }));

  return (
    <Box padding="space.100">
      <Stack space="space.300">
        <Inline spread="space-between" alignBlock="center">
          <Stack space="space.050">
            <Heading as="h2">Velageist Mission Control — {data?.projectKey || 'Project'}</Heading>
            <Text>
              Autonomous Context Guard, Pre-Flight Risk Engine, Bi-Directional Confluence Specs,
              and Local Multi-Agent Ship Verification.
            </Text>
          </Stack>
          <Button
            appearance="primary"
            onClick={() => {
              loadData();
              loadTeamGraph();
            }}
            isDisabled={busy}
          >
            Refresh Mission Control
          </Button>
        </Inline>

        {notice ? (
          <SectionMessage appearance="confirmation" title="Updated">
            <Text>{notice}</Text>
          </SectionMessage>
        ) : null}

        <Stack space="space.100">
          <Inline space="space.200">
            <Inline space="space.100" alignBlock="center">
              <Text>
                <Strong>Active Agents:</Strong>
              </Text>
              <Badge appearance="primary">{metrics.activeSessionsCount}</Badge>
            </Inline>
            <Inline space="space.100" alignBlock="center">
              <Text>
                <Strong>Avg Context Readiness:</Strong>
              </Text>
              <Badge appearance={metrics.avgScore >= 80 ? 'added' : 'important'}>
                {metrics.avgScore}/100
              </Badge>
            </Inline>
            <Inline space="space.100" alignBlock="center">
              <Text>
                <Strong>Agent-Ready Tickets:</Strong>
              </Text>
              <Badge appearance="added">
                {metrics.readyCount}/{metrics.totalIssues}
              </Badge>
            </Inline>
            <Inline space="space.100" alignBlock="center">
              <Text>
                <Strong>Verified Ship Rate:</Strong>
              </Text>
              <Badge appearance={metrics.verifiedShipRate >= 80 ? 'added' : 'important'}>
                {metrics.verifiedShipRate}%
              </Badge>
            </Inline>
          </Inline>
          <ProgressBar
            ariaLabel="Average project context readiness"
            value={Math.min(Math.max(metrics.avgScore / 100, 0), 1)}
            appearance={metrics.avgScore >= 80 ? 'success' : 'default'}
          />
        </Stack>

        <Tabs id="velageist-mission-tabs">
          <TabList>
            <Tab>Live Agent Sessions ({sessions.length})</Tab>
            <Tab>Backlog &amp; Risk Audit ({issues.length})</Tab>
            <Tab>Autonomous Guard Feed ({triggerFeed.length})</Tab>
            <Tab>
              Teamwork Graph ({teamGraph?.counts?.totalConnectedNodes ?? (graphLoading ? '…' : 0)})
            </Tab>
            <Tab>Policy &amp; Desktop Pairing</Tab>
          </TabList>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <DynamicTable
                caption="Active and recent Velageist coding agent sessions"
                head={SESSIONS_HEAD}
                rows={sessionRows}
                rowsPerPage={10}
                emptyView="No active coding agent sessions yet. Launch a Jira ticket from Velageist Desktop or invoke rovo:mcp register-agent-session."
              />
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <DynamicTable
                caption="Project backlog Context Readiness & Pre-Flight Risk Audit"
                head={ISSUES_HEAD}
                rows={issueRows}
                rowsPerPage={12}
                emptyView={`No issues found in project ${data?.projectKey}. Create a Jira ticket to begin.`}
              />
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <DynamicTable
                caption="Recent Jira create/update events audited automatically by Velageist Forge triggers"
                head={GUARD_HEAD}
                rows={guardRows}
                rowsPerPage={10}
                emptyView="No autonomous trigger events recorded yet. Create or edit any Jira ticket in this project to watch Velageist audit and label it in real time."
              />
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.200">
                <Inline spread="space-between" alignBlock="center">
                  <Inline space="space.100" alignBlock="center">
                    <Heading as="h3">Atlassian Teamwork Graph Context</Heading>
                    <Lozenge appearance={GRAPH_STATUS_APPEARANCE[teamGraph?.status] || 'default'}>
                      {graphLoading && !teamGraph
                        ? 'LOADING'
                        : GRAPH_STATUS_LABEL[teamGraph?.status] || 'UNAVAILABLE'}
                    </Lozenge>
                    <Badge appearance="primary">
                      {teamGraph?.counts?.totalConnectedNodes ?? 0} connected nodes
                    </Badge>
                  </Inline>
                  <Button appearance="subtle" onClick={loadTeamGraph} isDisabled={graphLoading}>
                    {graphLoading ? 'Refreshing...' : 'Refresh Graph'}
                  </Button>
                </Inline>

                {graphLoading && !teamGraph ? (
                  <Text>Querying Atlassian Teamwork Graph via requestTeamworkGraph()...</Text>
                ) : graphError ? (
                  <SectionMessage appearance="error" title="Teamwork Graph error">
                    <Text>{graphError}</Text>
                  </SectionMessage>
                ) : teamGraph ? (
                  <Stack space="space.200">
                    {teamGraph.status === 'consent-needed' ? (
                      <SectionMessage
                        appearance="warning"
                        title="Teamwork Graph permissions require admin/user approval"
                      >
                        <Text>
                          Grant <Strong>read:graph:*</Strong> permissions under Atlassian
                          Administration → Apps → Connected apps → Velageist → Permissions, then
                          click Refresh Graph.
                        </Text>
                      </SectionMessage>
                    ) : null}

                    <Text>
                      <Strong>Graph Diagnostic:</Strong> echo={teamGraph.echoOk ? 'ok' : 'failed'}
                      {teamGraph.userAri ? ` · viewer=${teamGraph.userAri}` : ''}
                    </Text>

                    <SectionMessage
                      appearance="information"
                      title={`Your Atlassian Teams (${teamGraph.teams?.length || 0})`}
                    >
                      {teamGraph.teams?.length > 0 ? (
                        <Stack space="space.075">
                          {teamGraph.teams.map((t) => (
                            <Inline key={t.id} space="space.100" alignBlock="center">
                              <Text>
                                <Strong>{t.displayName}</Strong>
                                {t.description ? ` — ${t.description}` : ''}
                              </Text>
                              {t.url ? <Link href={t.url}>Open Team</Link> : null}
                            </Inline>
                          ))}
                        </Stack>
                      ) : (
                        <Text>{teamGraph.available?.teams ? 'No teams returned.' : 'Teams unavailable.'}</Text>
                      )}
                    </SectionMessage>

                    <DynamicTable
                      caption="Assigned Jira work items across your site (Teamwork Graph)"
                      head={ASSIGNED_WORK_HEAD}
                      rows={assignedWorkRows}
                      rowsPerPage={8}
                      emptyView={teamGraph.available?.assignedWork ? 'No assigned work returned.' : 'Assigned work unavailable.'}
                    />

                    <SectionMessage
                      appearance="information"
                      title={`Recent Confluence Pages (${teamGraph.userPages?.length || 0})`}
                    >
                      {teamGraph.userPages?.length > 0 ? (
                        <Stack space="space.075">
                          {teamGraph.userPages.map((p) => (
                            <Inline key={p.id} space="space.100" alignBlock="center">
                              <Lozenge appearance="default">
                                {String(p.status || 'CURRENT').toUpperCase()}
                              </Lozenge>
                              <Text>{p.title}</Text>
                              {p.url ? <Link href={p.url}>Open Page</Link> : null}
                            </Inline>
                          ))}
                        </Stack>
                      ) : (
                        <Text>
                          {teamGraph.available?.userPages ? 'No pages returned.' : 'Pages unavailable.'}
                        </Text>
                      )}
                    </SectionMessage>

                    {teamGraph.errors?.length > 0 ? (
                      <SectionMessage appearance="warning" title="Teamwork Graph Diagnostic Notes">
                        <Stack space="space.050">
                          {teamGraph.errors.slice(0, 5).map((msg, idx) => (
                            <Text key={`mc-twg-err-${idx}`}>• {msg}</Text>
                          ))}
                        </Stack>
                      </SectionMessage>
                    ) : null}
                  </Stack>
                ) : null}
              </Stack>
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.250">
                <Stack space="space.150">
                  <Heading as="h3">Autonomous Guard &amp; Ship Confidence Policy</Heading>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-auto-start"
                      isChecked={Boolean(policy.autoTransitionOnStart)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('autoTransitionOnStart', e.target.checked)
                      }
                    />
                    <Text>Auto-transition Jira issue to In Progress when an agent starts</Text>
                  </Inline>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-auto-pr"
                      isChecked={Boolean(policy.autoTransitionOnPrReady)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('autoTransitionOnPrReady', e.target.checked)
                      }
                    />
                    <Text>Auto-transition Jira issue to In Review when the PR review policy permits</Text>
                  </Inline>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-verify-gate"
                      isChecked={Boolean(policy.requireVerificationForShip)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('requireVerificationForShip', e.target.checked)
                      }
                    />
                    <Text>Require signed CI for review (off allows a labeled policy bypass)</Text>
                  </Inline>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-confluence"
                      isChecked={Boolean(policy.discoverConfluenceSpecs)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('discoverConfluenceSpecs', e.target.checked)
                      }
                    />
                    <Text>Auto-discover matching Confluence specs via CQL</Text>
                  </Inline>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-auto-label"
                      isChecked={Boolean(policy.autoLabelReadiness)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('autoLabelReadiness', e.target.checked)
                      }
                    />
                    <Text>
                      Autonomous Trigger: auto-apply &quot;velageist-ready&quot; /
                      &quot;velageist-needs-context&quot; labels on issue create/update
                    </Text>
                  </Inline>
                  <Inline space="space.100" alignBlock="center">
                    <Toggle
                      id="policy-auto-coach"
                      isChecked={Boolean(policy.autoCoachLowContext)}
                      isDisabled={busy}
                      onChange={(e) =>
                        handleTogglePolicy('autoCoachLowContext', e.target.checked)
                      }
                    />
                    <Text>
                      Autonomous Trigger: post one-time Context Coach comment on new tickets under
                      50/100
                    </Text>
                  </Inline>
                </Stack>

                <SectionMessage appearance="discovery" title="Pair Velageist Desktop Client">
                  <Stack space="space.100">
                    <Text>
                      Copy your encrypted Workspace Bridge Token below and paste it inside Velageist
                      Desktop (Jira Bridge → Bridge Setup) to stream live issues, enrich specs, and
                      sync Ship Reports.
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
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <MissionControlApp />
  </React.StrictMode>
);
