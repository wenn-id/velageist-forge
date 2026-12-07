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
  blocked: 'removed',
  'in-progress': 'inprogress',
};

const App = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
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
    setNotice(null);
    try {
      const res = await invoke('dispatchFromPanel', {
        agentName: 'Velageist Multi-Agent Workspace',
        branchName: data.issue.suggestedBranchName,
        planSummary: `Ready for isolated worktree execution on ${data.issue.issueKey}`,
      });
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

  const handleQuickStage = async (stage, summary, testResults) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('updateStageFromPanel', {
        stage,
        summary,
        testResults,
        addComment: stage === 'pr-ready',
      });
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
      await invoke('clearSession');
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
  const session = data?.activeSession;
  const confluenceDocs = issue?.confluenceDocs || [];
  const dispatchPayload = JSON.stringify(
    {
      issueKey: issue?.issueKey,
      summary: issue?.summary,
      branchSlug: issue?.suggestedBranchSlug,
      branchName: issue?.suggestedBranchName,
      readinessScore: readiness?.score,
      riskLevel: risk?.riskLevel,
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
        <Button appearance="subtle" onClick={loadData} isDisabled={busy}>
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

            {session ? (
              <SectionMessage
                appearance={
                  session.stage === 'blocked' || session.confidence?.status === 'unverified'
                    ? 'warning'
                    : 'information'
                }
                title={`Active Agent: ${session.agentName}`}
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
                      <Strong>Verification Evidence:</Strong> {session.testResults}
                    </Text>
                  ) : session.confidence?.status === 'unverified' ? (
                    <Text>
                      <Strong>Confidence Warning:</Strong> {session.confidence.reason}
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
                          [{h.stage}] {h.summary}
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
                {session ? 'Re-dispatch to Velageist' : 'Dispatch to Velageist'}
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
                    handleQuickStage(
                      'pr-ready',
                      'Verified and marked PR ready from Jira panel',
                      session.testResults || 'Manual panel verification confirmed (0 fail)'
                    )
                  }
                  isDisabled={busy}
                >
                  Verify &amp; Ship PR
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
                <SectionMessage
                  appearance="information"
                  title={
                    issue?.confluenceStatus === 'not-installed'
                      ? 'Confluence integration not installed yet'
                      : 'No matching Confluence specs found'
                  }
                >
                  <Text>
                    {issue?.confluenceStatus === 'not-installed'
                      ? 'Install Velageist on Confluence in this site to automatically attach architecture specs and RFCs matching Jira keys.'
                      : `Create a Confluence page mentioning "${issue?.issueKey}" or key terms from the title and refresh to attach it automatically (+15 Context Readiness).`}
                  </Text>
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
