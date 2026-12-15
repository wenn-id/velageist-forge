import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Exercise the real event handler, REST adapters and byline resolver offline.
const mocks = {
  '@forge/resolver':
    'export default class Resolver extends Map { define(k,v){this.set(k,v)} getDefinitions(){return this} }',
  '@forge/kvs': 'export const kvs = new Map()',
  './teamwork-graph':
    'export async function fetchConfluenceLinkedGraph(){return {linkedPages:[]}} export let fetchTeamworkGraphContext',
  '@forge/api': `
    export const route = String.raw;
    export const fixture = { labels: [], writes: 0, status: 200 };
    const client = {
      async requestJira(path, options) {
        if (options?.method === 'PUT') {
          fixture.labels = JSON.parse(options.body).fields.labels;
          fixture.writes++;
          return Response.json({});
        }
        if (path.endsWith('/remotelink')) return Response.json([]);
        return Response.json({key:'DEMO-5',fields:{summary:'Synthetic example', labels:fixture.labels}});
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
