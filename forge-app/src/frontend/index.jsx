import { graphPreflight } from '../twg-helpers';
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
  ProgressBar,
  SectionMessage,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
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

const ARTIFACT_KIND_LABEL = {
  'pull-request': 'PR',
  branch: 'BRANCH',
  commit: 'COMMIT',
  build: 'BUILD',
  deployment: 'DEPLOY',
  repository: 'REPO',
};

const App = () => {
  const [selectedId, setSelectedId] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [graph, setGraph] = useState(null);
  const [graphLoading, setGraphLoading] = useState(true);
  const [graphError, setGraphError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const loadGraph = async () => {
    setGraphLoading(true);
    setGraph(null);
    setGraphError(null);
    try {
      const res = await invoke('getGraphContext');
      setGraph(res);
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
    loadGraph();
  }, []);

  const handleDispatch = async () => {
    if (!data?.issue) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('dispatchFromPanel', {
        sessionId: crypto.randomUUID(),
        eventId: crypto.randomUUID(),
        agentName: 'Velageist Multi-Agent Workspace',
        branchName: data.issue.suggestedBranchName,
        planSummary: `Ready for isolated worktree execution on ${data.issue.issueKey}`,
      });
      if (res?.error) return setNotice(res.error);
      if (res?.session) setSelectedId(res.session.sessionId);
      if (res?.transition?.transitioned) {
        setNotice(`Dispatched and moved Jira status to "${res.transition.toStatus}".`);
      } else {
        setNotice(`Registered active Velageist session for ${data.issue.issueKey}.`);
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleEnrichSpec = async () => {
    if (!data?.issue) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('enrichFromPanel');
      if (res?.ok) {
        setNotice(
          `Appended Velageist Engineering Spec — Context Readiness lifted to ${res.newReadinessScore}/100.`
        );
      }
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to enrich issue spec.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecompose = async () => {
    if (!data?.issue) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('decomposeFromPanel');
      if (res?.ok && res.createdCount > 0) {
        const keys = res.createdTasks.map((t) => t.key).join(', ');
        setNotice(`Created ${res.createdCount} linked Jira tasks: ${keys}`);
      } else {
        setNotice('No child tasks were created. Check Jira project issue-type permissions.');
      }
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to create linked tasks.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStage = async (stage, summary) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('updateStageFromPanel', {
        ...sessionEvent(),
        stage,
        summary,
        addComment: stage === 'pr-ready',
      });
      if (res?.error) return setNotice(res.error);
      if (res?.session) setSelectedId(res.session.sessionId);
      if (res?.transition?.transitioned) {
        setNotice(`Updated stage to ${stage} and moved Jira status to "${res.transition.toStatus}".`);
      } else if (res?.confidence && !res.confidence.verified && stage === 'pr-ready') {
        setNotice(`Flagged by Ship Confidence Gate: ${res.confidence.reason}`);
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('clearSession', sessionEvent());
      if (res?.error) setNotice(res.error);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Text>Loading Velageist Context & Risk Engine...</Text>;
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load Velageist context">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const issue = data?.issue;
  const readiness = issue?.readiness;
  const risk = issue?.risk;
  const sessions = data?.sessions || [];
  const session = sessions.find((s) => s.sessionId === selectedId) || sessions[0];
  const sessionEvent = () => ({
    sessionId: session.sessionId, expectedRevision: session.revision, eventId: crypto.randomUUID(),
  });
  const confluenceDocs = issue?.confluenceDocs || [];
  const [specTitle, specHint] = {
    'access-required': [
      'Confluence access required',
      'Check your space permissions and app consent, then refresh. You can still use Jira.',
    ],
    'not-installed': [
      'Confluence search not found',
      'Ask a site admin to check that Velageist is installed in Confluence on this site, then refresh.',
    ],
    unavailable: [
      'Confluence search unavailable',
      'Check app consent and refresh to retry. You can still use Jira.',
    ],
    disabled: [
      'Confluence search disabled',
      'Ask the project admin to enable Confluence discovery in the workflow policy.',
    ],
  }[issue?.confluenceStatus] || [
    'No matching Confluence specs found',
    `Create a Confluence page mentioning "${issue?.issueKey}" or key terms from the title and refresh to attach it automatically (+15 Context Readiness).`,
  ];
  const graphReview = graphLoading ? null : graphPreflight(graph);
  const dispatchPayload = JSON.stringify(
    {
      issueKey: issue?.issueKey,
      summary: issue?.summary,
      branchSlug: issue?.suggestedBranchSlug,
      branchName: issue?.suggestedBranchName,
      readinessScore: readiness?.score,
      riskLevel: risk?.riskLevel,
      graphReview,
      confluenceSpecs: confluenceDocs.map((d) => ({ title: d.title, url: d.url })),
      description: issue?.description,
    },
    null,
    2
  );

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading as="h3">Velageist — Context, Risk &amp; Ship Bridge</Heading>
        <Button
          appearance="subtle"
          onClick={() => {
            loadData();
            loadGraph();
          }}
          isDisabled={busy}
        >
          Refresh
        </Button>
      </Inline>

      {notice ? (
        <SectionMessage appearance="confirmation" title="Velageist Action">
          <Text>{notice}</Text>
        </SectionMessage>
      ) : null}

      <Tabs id="velageist-issue-tabs">
        <TabList>
          <Tab>Context &amp; Session</Tab>
          <Tab>
            Pre-Flight Risk ({risk ? String(risk.riskLevel).toUpperCase() : 'LOW'})
          </Tab>
          <Tab>Confluence Specs ({confluenceDocs.length})</Tab>
          <Tab>
            Teamwork Graph {graphLoading ? '…' : graph?.counts?.issueNodes != null ? '(' + graph.counts.issueNodes + ')' : ''}
          </Tab>
          <Tab>Dispatch JSON</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.200">
            {readiness ? (
              <Box paddingBlockStart="space.150">
                <Stack space="space.100">
                  <Inline spread="space-between" alignBlock="center">
                    <Inline space="space.100" alignBlock="center">
                      <Text>
                        <Strong>Context Readiness:</Strong>
                      </Text>
                      <Badge appearance={readiness.score >= 80 ? 'added' : 'important'}>
                        {readiness.score}/100
                      </Badge>
                      <Lozenge appearance={READINESS_APPEARANCE[readiness.level] || 'default'}>
                        {readiness.level}
                      </Lozenge>
                    </Inline>
                    {readiness.score < 80 ? (
                      <Button appearance="subtle" onClick={handleEnrichSpec} isDisabled={busy}>
                        Enrich Engineering Spec
                      </Button>
                    ) : null}
                  </Inline>

                  <ProgressBar
                    ariaLabel="Context readiness score"
                    value={Math.min(Math.max(readiness.score / 100, 0), 1)}
                    appearance={readiness.score >= 80 ? 'success' : 'default'}
                  />

                  <Stack space="space.050">
                    {(readiness.checks || []).map((check) => (
                      <Inline key={check.id} space="space.100" alignBlock="center">
                        <Lozenge appearance={check.passed ? 'success' : 'removed'}>
                          {check.passed ? 'PASS' : 'MISSING'}
                        </Lozenge>
                        <Text>
                          {check.label} (+{check.weight})
                        </Text>
                      </Inline>
                    ))}
                  </Stack>
                </Stack>
              </Box>
            ) : null}

            {sessions.length > 1 ? (
              <Stack space="space.050">
                <Text><Strong>Select a session</Strong></Text>
                {sessions.map((s) => (
                  <Button key={s.sessionId} isDisabled={busy || s.sessionId === session.sessionId}
                    onClick={() => setSelectedId(s.sessionId)}>
                    {s.agentName} · {s.branchName} · {s.sessionId}
                  </Button>
                ))}
              </Stack>
            ) : null}
            {session ? (
              <SectionMessage
                appearance={
                  session.stage === 'blocked' || session.confidence?.status === 'unverified'
                    ? 'warning'
                    : 'information'
                }
                title={`Active Agent: ${session.agentName} · ${session.sessionId}`}
              >
                <Stack space="space.100">
                  <Inline space="space.100" alignBlock="center">
                    <Text>
                      <Strong>Stage:</Strong>
                    </Text>
                    <Lozenge appearance={STAGE_APPEARANCE[session.stage] || 'default'}>
                      {session.stage}
                    </Lozenge>
                    {session.confidence ? (
                      <Lozenge
                        appearance={CONFIDENCE_APPEARANCE[session.confidence.status] || 'default'}
                      >
                        {session.confidence.status === 'verified'
                          ? 'SHIP VERIFIED'
                          : session.confidence.status.toUpperCase()}
                      </Lozenge>
                    ) : null}
                  </Inline>
                  <Text>
                    <Strong>Worktree Branch:</Strong> {session.branchName}
                  </Text>
                  {session.transitionedTo ? (
                    <Text>
                      <Strong>Workflow Auto-Transition:</Strong> Moved to {session.transitionedTo}
                    </Text>
                  ) : null}
                  {session.summary ? <Text>Latest: {session.summary}</Text> : null}
                  {session.testResults ? (
                    <Text>
                      <Strong>Reported output:</Strong> {session.testResults}
                    </Text>
                  ) : null}
                  {session.confidence ? (
                    <Text>
                      <Strong>Ship decision:</Strong> {session.confidence.reason}
                    </Text>
                  ) : null}
                  {session.prUrl ? <Link href={session.prUrl}>Open Pull Request</Link> : null}
                  {session.history?.length > 1 ? (
                    <Stack space="space.050">
                      <Text>
                        <Strong>Audit Timeline:</Strong>
                      </Text>
                      {session.history.slice(-4).map((h, idx) => (
                        <Text key={`${h.at}-${idx}`}>
                          [{h.stage}] {h.summary} {h.confidence?.reason}
                        </Text>
                      ))}
                    </Stack>
                  ) : null}
                </Stack>
              </SectionMessage>
            ) : (
              <SectionMessage appearance="discovery" title="Ready for Velageist Worktree">
                <Text>
                  No local coding agent is attached to {issue?.issueKey} yet. Launch from Velageist
                  Desktop or invoke rovo:mcp get-issue-context-bundle.
                </Text>
              </SectionMessage>
            )}

            <Inline space="space.100">
              <Button appearance="primary" onClick={handleDispatch} isDisabled={busy}>
                {session ? 'Start Another Session' : 'Dispatch to Velageist'}
              </Button>
              {session && session.stage !== 'testing' && session.stage !== 'pr-ready' ? (
                <Button
                  appearance="subtle"
                  onClick={() => handleQuickStage('testing', 'Running local verification suite')}
                  isDisabled={busy}
                >
                  Mark Testing
                </Button>
              ) : null}
              {session && session.stage !== 'pr-ready' ? (
                <Button
                  appearance="subtle"
                  onClick={() =>
                    handleQuickStage('pr-ready', 'PR readiness requested from Jira panel')
                  }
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
          </Stack>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            {risk ? (
              <Stack space="space.200">
                <Inline spread="space-between" alignBlock="center">
                  <Inline space="space.100" alignBlock="center">
                    <Text>
                      <Strong>Blast-Radius Risk:</Strong>
                    </Text>
                    <Badge appearance={risk.riskLevel === 'high' ? 'removed' : 'default'}>
                      {risk.riskScore}/100
                    </Badge>
                    <Lozenge appearance={RISK_APPEARANCE[risk.riskLevel] || 'default'}>
                      {String(risk.riskLevel).toUpperCase()} RISK
                    </Lozenge>
                  </Inline>
                  <Button appearance="primary" onClick={handleDecompose} isDisabled={busy}>
                    Create Linked Tasks in Jira
                  </Button>
                </Inline>

                {graphReview ? (
                  <SectionMessage appearance="information" title={graphReview.source}>
                    <Text>{graphReview.guidance}</Text>
                  </SectionMessage>
                ) : <Text>Checking related work in Teamwork Graph…</Text>}
                <ProgressBar
                  ariaLabel="Pre-flight risk score"
                  value={Math.min(Math.max(risk.riskScore / 100, 0), 1)}
                  appearance={risk.riskLevel === 'low' ? 'success' : 'default'}
                />

                <SectionMessage
                  appearance={risk.riskLevel === 'high' ? 'warning' : 'information'}
                  title={`Recommended Strategy: ${risk.strategyLabel}`}
                >
                  {risk.factors?.length > 0 ? (
                    <Stack space="space.075">
                      {risk.factors.map((f) => (
                        <Text key={f.id}>
                          <Strong>[+{f.weight}] {f.label}</Strong> — {f.mitigation}
                        </Text>
                      ))}
                    </Stack>
                  ) : (
                    <Text>No elevated blast-radius factors detected. Safe for direct agent dispatch.</Text>
                  )}
                </SectionMessage>

                <Stack space="space.075">
                  <Text>
                    <Strong>Suggested Sub-Task Decomposition ({risk.suggestedSubtasks?.length || 0}):</Strong>
                  </Text>
                  {(risk.suggestedSubtasks || []).map((st, i) => (
                    <Text key={`st-${i}`}>
                      {i + 1}. <Strong>{st.summary}</Strong> — {st.description}
                    </Text>
                  ))}
                </Stack>
              </Stack>
            ) : (
              <Text>Risk analysis unavailable.</Text>
            )}
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.150">
              {confluenceDocs.length === 0 ? (
                <SectionMessage appearance="information" title={specTitle}>
                  <Text>{specHint}</Text>
                </SectionMessage>
              ) : (
                confluenceDocs.map((doc) => (
                  <SectionMessage key={doc.id} appearance="information" title={doc.title}>
                    <Stack space="space.075">
                      <Text>
                        <Strong>Space:</Strong> {doc.space}
                      </Text>
                      {doc.excerpt ? <Text>{doc.excerpt}</Text> : null}
                      {doc.url ? <Link href={doc.url}>Open in Confluence</Link> : null}
                    </Stack>
                  </SectionMessage>
                ))
              )}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.150">
              <Inline spread="space-between" alignBlock="center">
                <Inline space="space.100" alignBlock="center">
                  <Text>
                    <Strong>Teamwork Graph:</Strong>
                  </Text>
                  <Lozenge appearance={GRAPH_STATUS_APPEARANCE[graph?.status] || 'default'}>
                    {graphLoading && !graph
                      ? 'LOADING'
                      : GRAPH_STATUS_LABEL[graph?.status] || 'UNAVAILABLE'}
                  </Lozenge>
                  <Badge appearance="primary">
                    {graph?.counts?.totalConnectedNodes ?? '–'} nodes including viewer context
                  </Badge>
                </Inline>
                <Button appearance="subtle" onClick={loadGraph} isDisabled={graphLoading}>
                  {graphLoading ? 'Refreshing...' : 'Refresh Graph'}
                </Button>
              </Inline>

              {graphLoading && !graph ? (
                <Text>Querying Atlassian Teamwork Graph via requestTeamworkGraph()...</Text>
              ) : graphError ? (
                <SectionMessage appearance="error" title="Teamwork Graph request failed">
                  <Text>{graphError}</Text>
                </SectionMessage>
              ) : graph ? (
                <Stack space="space.150">
                  {graph.status === 'consent-needed' ? (
                    <SectionMessage
                      appearance="warning"
                      title="Teamwork Graph permissions need approval"
                    >
                      <Text>
                        Review and grant <Strong>read:graph:*</Strong> scopes in Atlassian
                        Administration → Apps → Connected apps → Velageist → Permissions, then click
                        Refresh Graph.
                      </Text>
                    </SectionMessage>
                  ) : graph.status === 'unavailable' ? (
                    <SectionMessage appearance="warning" title="Teamwork Graph unavailable">
                      <Text>
                        Could not reach Atlassian Teamwork Graph in this user session. Verify site
                        scopes and retry.
                      </Text>
                    </SectionMessage>
                  ) : null}

                  <SectionMessage
                    appearance="information"
                    title={`Atlassian Goals (${graph.available?.goals ? graph.goals.length : '–'})`}
                  >
                    {graph.goals?.length > 0 ? (
                      <Stack space="space.075">
                        {graph.goals.map((g) => (
                          <Inline key={g.id} space="space.100" alignBlock="center">
                            {g.key ? <Lozenge appearance="new">{g.key}</Lozenge> : null}
                            <Text>{g.name}</Text>
                            {g.url ? <Link href={g.url}>Open</Link> : null}
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <Text>{graph.available?.goals ? 'No goals returned.' : 'Could not check goals.'}</Text>
                    )}
                  </SectionMessage>

                  <SectionMessage
                    appearance="information"
                    title={`Related Jira work (${graph.available?.hierarchy ? graph.hierarchy.length : '–'})`}
                  >
                    {graph.hierarchy?.length > 0 ? (
                      <Stack space="space.075">
                        {graph.hierarchy.map((w) => (
                          <Inline key={w.id} space="space.100" alignBlock="center">
                            <Lozenge appearance="default">{w.key}</Lozenge>
                            <Lozenge appearance="inprogress">{w.status}</Lozenge>
                            <Text>{w.summary}</Text>
                            {w.url ? <Link href={w.url}>Open</Link> : null}
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <Text>{graph.available?.hierarchy ? 'No related Jira work returned.' : 'Could not check related Jira work.'}</Text>
                    )}
                  </SectionMessage>

                  <SectionMessage
                    appearance="information"
                    title={`External Dev Artifacts (${graph.available?.devArtifacts ? graph.devArtifacts.length : '–'})`}
                  >
                    {graph.devArtifacts?.length > 0 ? (
                      <Stack space="space.075">
                        {graph.devArtifacts.map((a) => (
                          <Inline key={a.id} space="space.100" alignBlock="center">
                            <Lozenge appearance="moved">
                              {ARTIFACT_KIND_LABEL[a.kind] || String(a.kind).toUpperCase()}
                            </Lozenge>
                            <Lozenge appearance="default">{a.status}</Lozenge>
                            <Text>{a.title}</Text>
                            {a.url ? <Link href={a.url}>Open</Link> : null}
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <Text>{graph.available?.devArtifacts ? 'No development artifacts returned.' : 'Could not check development artifacts.'}</Text>
                    )}
                  </SectionMessage>

                  <SectionMessage
                    appearance="information"
                    title={`Your Teams (${graph.available?.teams ? graph.teams.length : '–'})`}
                  >
                    {graph.teams?.length > 0 ? (
                      <Stack space="space.075">
                        {graph.teams.map((t) => (
                          <Inline key={t.id} space="space.100" alignBlock="center">
                            <Text>
                              <Strong>{t.displayName}</Strong>
                              {t.description ? ` — ${t.description}` : ''}
                            </Text>
                            {t.url ? <Link href={t.url}>Profile</Link> : null}
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <Text>{graph.available?.teams ? 'No teams returned.' : 'Could not check teams.'}</Text>
                    )}
                  </SectionMessage>

                  <SectionMessage
                    appearance="information"
                    title={`Your Assigned Work (${graph.available?.assignedWork ? graph.assignedWork.length : '–'})`}
                  >
                    {graph.assignedWork?.length > 0 ? (
                      <Stack space="space.075">
                        {graph.assignedWork.slice(0, 6).map((w) => (
                          <Inline key={w.id} space="space.100" alignBlock="center">
                            <Lozenge appearance="default">{w.key}</Lozenge>
                            <Lozenge appearance="inprogress">{w.status}</Lozenge>
                            <Text>{w.summary}</Text>
                            {w.url ? <Link href={w.url}>Open</Link> : null}
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <Text>{graph.available?.assignedWork ? 'No assigned work returned.' : 'Could not check assigned work.'}</Text>
                    )}
                  </SectionMessage>

                  {graph.errors?.length > 0 ? (
                    <Stack space="space.050">
                      <Text>
                        <Strong>Graph Query Notes:</Strong>
                      </Text>
                      {graph.errors.slice(0, 3).map((msg, idx) => (
                        <Text key={`twg-err-${idx}`}>• {msg}</Text>
                      ))}
                    </Stack>
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.100">
              <Text>
                Copy this JSON bundle into Velageist Desktop (Quick Paste) or pull live via{' '}
                <Strong>rovo:mcp</Strong>:
              </Text>
              <CodeBlock language="json" text={dispatchPayload} />
            </Stack>
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
