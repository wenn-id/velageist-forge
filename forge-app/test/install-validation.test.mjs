import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Exercise the real event handler, REST adapters and byline resolver offline.
const mocks = {
  '@forge/resolver':
    'export default class Resolver extends Map { define(k,v){this.set(k,v)} getDefinitions(){return this} }',
  '@forge/kvs': 'export const kvs = new Map()',
  '@forge/api': `
    export const route = String.raw;
    export const fixture = { queries: [], nodes: {}, labels: [], writes: 0, status: 200 };
    const client = {
      async requestTeamworkGraph(query, variables, operation) {
        fixture.queries.push({ query, variables, operation });
        if (operation.endsWith('twgEcho')) return Response.json({ data: { echo: 'velageist-twg-ok' } });
        if (fixture.http) return new Response('private diagnostic', { status: fixture.http });
        if (operation.endsWith('issueDevArtifacts') && fixture.invalid)
          return Response.json({ errors: [{ message: 'FieldsConflict private diagnostic' }] });
        const field = query.match(/(jiraWorkItem\\w+|atlassianUser\\w+)\\(/)?.[1];
        const nodes = fixture.nodes[field] || [];
        return Response.json({ data: { [field]: { edges: nodes.map(node => ({node})) } } });
      },
      async requestJira(path, options) {
        if (options?.method === 'PUT') {
          fixture.labels = JSON.parse(options.body).fields.labels;
          fixture.writes++;
          return Response.json({});
        }
        if (path.endsWith('/remotelink')) return Response.json([]);
        return Response.json({id:'105',key:'DEMO-5',fields:{summary:'Synthetic example', labels:fixture.labels}});
      },
      async requestConfluence(path) {
        if (fixture.status !== 200) return new Response('', {status:fixture.status});
        if (path.includes('/pages/')) return Response.json({id:'1', title:'Spec', body:{storage:{value:'<p>DEMO-5</p>'}}});
        return Response.json({results:[{content:{id:'1',title:'DEMO-5'}}]});
      }
    };
    export default {asApp:()=>client, asUser:()=>client};
  `,
};

const hooks = registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(mocks, name)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(mocks[name]), shortCircuit: true };
    }
    if (name.startsWith('./') && context.parentURL?.includes('/src/') && !name.endsWith('.js')) {
      return next(name + '.js', context);
    }
    return next(name, context);
  },
});
const { onJiraIssueEvent, getIssueContextBundle, bylineHandler } = await import('../src/index.js');
const { fetchTeamworkGraphContext } = await import('../src/teamwork-graph.js');
const { fixture } = await import('@forge/api');
hooks.deregister();

test('guard labels do not cause self-triggered updates at the 40/50 boundary', async (t) => {
  const writes = [];
  for (let i = 0; i < 5; i++) {
    await onJiraIssueEvent({
      issue: { key: 'DEMO-5' },
      eventType: i ? 'avi:jira:updated:issue' : 'avi:jira:created:issue',
    });
    writes.push(fixture.writes);
  }
  t.diagnostic('Cumulative label writes: ' + writes.join(', '));
  assert.deepEqual(writes, [1, 1, 1, 1, 1]);
  assert.deepEqual(fixture.labels, ['velageist-needs-context']);
  fixture.labels.push('customer');
  await onJiraIssueEvent({ issue: { key: 'DEMO-5' }, eventType: 'avi:jira:updated:issue' });
  assert.deepEqual(fixture.labels, ['customer']);
});

test('Jira stays readable and distinguishes denied access, missing product, outage and recovery', async () => {
  const results = [];
  for (const status of [401, 403, 404, 503, 200]) {
    fixture.status = status;
    const { issue } = await getIssueContextBundle({ issueKey: 'DEMO-5' });
    assert.equal(issue.issueKey, 'DEMO-5');
    assert.equal(issue.confluenceDocs.length, status === 200 ? 1 : 0);
    results.push(issue.confluenceStatus);
  }
  assert.deepEqual(results, [
    'access-required',
    'access-required',
    'not-installed',
    'unavailable',
    'connected',
  ]);
});

test('byline resolves a Jira key from page body and offers recovery for denied access', async () => {
  const read = () =>
    bylineHandler.get('getBylineData')({ context: { extension: { content: { id: '1' } } } });
  fixture.status = 200;
  const data = await read();
  assert.deepEqual(
    data.linkedTickets.map((ticket) => ticket.issueKey),
    ['DEMO-5'],
  );
  fixture.status = 403;
  assert.match((await read()).error, /access.*refresh/i);
});

test('Graph bundle keeps Jira intact on empty results, denied consent and a service failure', async () => {
  fixture.status = 200;
  const input = { issueKey: 'DEMO-5' };
  const baseline = await getIssueContextBundle(input);
  for (const [http, status] of [[0,'empty'], [403,'consent-needed'], [503,'unavailable']]) {
    fixture.http = http;
    const result = await getIssueContextBundle(input, { cloudId: 'demo' });
    assert.deepEqual(result.issue, baseline.issue);
    assert.equal(result.graphReview.status, status);
    assert.deepEqual(result.graphReview.relatedKeys, []);
    assert.doesNotMatch(JSON.stringify(result), /private diagnostic/);
  }
  fixture.http = 0;
  const app = await getIssueContextBundle(input, {cloudId: 'demo', useAppAuth: true});
  assert.equal(app.graphReview, undefined);
});

test('hierarchy evidence survives artifact errors and viewer context cannot create an issue link', async () => {
  fixture.nodes = { atlassianUserContent: [{__typename:'ConfluencePage',id:'p',title:'Unrelated'}] };
  const request = { cloudId:'demo', issueId:'105', accountId:'viewer' };
  const viewer = await fetchTeamworkGraphContext(request);
  assert.equal(viewer.counts.totalConnectedNodes, 1);
  assert.equal(viewer.counts.issueNodes, 0);
  fixture.nodes.jiraWorkItemHierarchy = [{ __typename:'JiraWorkItem', key:'DEMO-10' }];
  fixture.invalid = true;
  const partial = await fetchTeamworkGraphContext(request);
  assert.equal(partial.status, 'partial');
  assert.equal(partial.available.devArtifacts, false);
  assert.doesNotMatch(JSON.stringify(partial), /private diagnostic/);
  const {graphReview} = await getIssueContextBundle({issueKey:'DEMO-5'},request);
  assert.deepEqual(graphReview.relatedKeys, ['DEMO-10']);
  assert.match(graphReview.guidance, /DEMO-10/);
  const query = fixture.queries.find(q => q.operation.endsWith('issueDevArtifacts'));
  assert.match(query.query, /buildState: state/);
  assert.match(query.query, /deploymentState: state/);
  assert.equal(query.variables.issueAri, 'ari:cloud:jira:demo:issue/105');
  fixture.invalid = false;
});
