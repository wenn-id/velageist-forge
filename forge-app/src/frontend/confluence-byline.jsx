import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Stack,
  Strong,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const RISK_APPEARANCE = {
  low: 'success',
  medium: 'moved',
  high: 'removed',
};

const STAGE_APPEARANCE = {
  planning: 'default',
  coding: 'inprogress',
  testing: 'moved',
  'pr-ready': 'success',
  blocked: 'removed',
};

const GRAPH_STATUS_APPEARANCE = {
  connected: 'success',
  'consent-needed': 'removed',
  unavailable: 'default',
  skipped: 'default',
};

const GRAPH_STATUS_LABEL = {
  connected: 'CONNECTED',
  empty: 'EMPTY',
  'consent-needed': 'CONSENT NEEDED',
  unavailable: 'UNAVAILABLE',
  skipped: 'SKIPPED',
};

const ConfluenceBylineApp = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoke('getBylineData');
      if (res?.error) {
        setError(res.error);
      } else {
        setData(res);
      }
    } catch (err) {
      setError(err?.message || 'Could not load linked Jira delivery status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAttach = async (issueKey) => {
    if (!data?.page?.url) return;
    setBusyKey(issueKey);
    setNotice(null);
    try {
      const res = await invoke('attachSpecToJira', {
        issueKey,
        title: data.page.title,
        url: data.page.url,
      });
      if (res?.ok) {
        setNotice(`Attached "${data.page.title}" as a Remote Spec Link on ${issueKey} (+15 Context).`);
        await load();
      } else {
        setError(`Could not attach remote link to ${issueKey}.`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return <Text>Scanning Confluence page for linked Jira issues...</Text>;
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Velageist Bridge Error">
        <Text>{error}</Text>
        <Button appearance="subtle" onClick={load}>
          Refresh
        </Button>
      </SectionMessage>
    );
  }

  const tickets = data?.linkedTickets || [];
  const graphInfo = data?.graphLinkedPages || null;
  const graphPages = graphInfo?.linkedPages || [];

  return (
    <Box padding="space.100">
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h3">Velageist — Live Jira Delivery Status</Heading>
          <Button appearance="subtle" onClick={load}>
            Refresh
          </Button>
        </Inline>

        {notice ? (
          <SectionMessage appearance="confirmation" title="Spec Synced">
            <Text>{notice}</Text>
          </SectionMessage>
        ) : null}

        {tickets.length === 0 ? (
          <SectionMessage appearance="information" title="No Jira keys detected on this page">
            <Text>
              Mention any Jira issue key (for example <Strong>KAN-1</Strong>) in this Confluence
              spec title or body to link live Context Readiness, Pre-Flight Risk, and local coding
              agent progress here.
            </Text>
          </SectionMessage>
        ) : (
          tickets.map((t) => (
            <SectionMessage
              key={t.issueKey}
              appearance={t.riskLevel === 'high' ? 'warning' : 'information'}
              title={`${t.issueKey} — ${t.summary}`}
            >
              <Stack space="space.100">
                <Inline space="space.100" alignBlock="center">
                  <Lozenge appearance="inprogress">{t.status}</Lozenge>
                  <Badge appearance={t.readinessScore >= 80 ? 'added' : 'important'}>
                    Context {t.readinessScore}/100
                  </Badge>
                  <Lozenge appearance={RISK_APPEARANCE[t.riskLevel] || 'default'}>
                    RISK: {String(t.riskLevel || 'low').toUpperCase()}
                  </Lozenge>
                </Inline>

                {t.sessions?.length > 1 ? (
                  <Text>{t.sessions.length} sessions · Open the Jira panel to select one.</Text>
                ) : t.activeSession ? (
                  <Stack space="space.050">
                    <Inline space="space.100" alignBlock="center">
                      <Text>
                        <Strong>Agent:</Strong> {t.activeSession.agentName}
                      </Text>
                      <Lozenge
                        appearance={STAGE_APPEARANCE[t.activeSession.stage] || 'default'}
                      >
                        {t.activeSession.stage}
                      </Lozenge>
                      {t.activeSession.confidence?.verified ? (
                        <Lozenge appearance="success">SHIP VERIFIED</Lozenge>
                      ) : null}
                    </Inline>
                    <Text>
                      <Strong>Branch:</Strong> {t.activeSession.branchName}
                    </Text>
                    {t.activeSession.prUrl ? (
                      <Link href={t.activeSession.prUrl}>Open Pull Request</Link>
                    ) : null}
                  </Stack>
                ) : (
                  <Text>No local Velageist coding agent active yet.</Text>
                )}

                <Inline space="space.100">
                  <Button
                    appearance="subtle"
                    isDisabled={busyKey === t.issueKey}
                    onClick={() => handleAttach(t.issueKey)}
                  >
                    {busyKey === t.issueKey ? 'Attaching...' : 'Attach Spec Link to Jira (+15)'}
                  </Button>
                </Inline>
              </Stack>
            </SectionMessage>
          ))
        )}

        {graphInfo && graphInfo.status !== 'skipped' ? (
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Heading as="h4">Connected Confluence Pages (Teamwork Graph)</Heading>
              <Lozenge appearance={GRAPH_STATUS_APPEARANCE[graphInfo.status] || 'default'}>
                {GRAPH_STATUS_LABEL[graphInfo.status] || 'UNAVAILABLE'}
              </Lozenge>
              <Badge appearance="primary">{graphPages.length}</Badge>
            </Inline>

            {graphInfo.status === 'consent-needed' ? (
              <SectionMessage appearance="warning" title="Teamwork Graph permission required">
                <Text>
                  Grant <Strong>read:graph:page:confluence</Strong> under Atlassian Administration →
                  Apps → Connected apps → Velageist → Permissions, then click Refresh.
                </Text>
              </SectionMessage>
            ) : graphPages.length > 0 ? (
              <Stack space="space.075">
                {graphPages.map((p) => (
                  <Inline key={p.id} space="space.100" alignBlock="center">
                    <Lozenge appearance="default">
                      {String(p.status || 'CURRENT').toUpperCase()}
                    </Lozenge>
                    <Text>{p.title}</Text>
                    {p.url ? <Link href={p.url}>Open Page</Link> : null}
                  </Inline>
                ))}
              </Stack>
            ) : graphInfo.status === 'empty' ? (
              <Text>No linked Confluence pages discovered via Teamwork Graph for this page.</Text>
            ) : (
              <Text>
                Teamwork Graph linked pages unavailable
                {graphInfo.error ? ` (${graphInfo.error})` : ''}.
              </Text>
            )}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <ConfluenceBylineApp />
  </React.StrictMode>
);
