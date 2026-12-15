// Smoke-test actual JSX with mocked Forge components and hook state.
import { mock } from 'bun:test';
import assert from 'node:assert/strict';
let state = [],
  rendered,
  invocations = [];
const hooks = {
  useEffect() {},
  useState(initial) {
    return [state.length ? state.shift() : initial, () => {}];
  },
};
mock.module('react', () => ({
  ...hooks,
  default: {
    StrictMode: 'StrictMode',
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  },
}));
const jsx = (type, props) => ({ type, props });
mock.module('react/jsx-dev-runtime', () => ({ jsxDEV: jsx }));
mock.module('react/jsx-runtime', () => ({ jsx, jsxs: jsx }));
const parts =
  'Badge Box Button CodeBlock DynamicTable Heading Inline Link Lozenge ProgressBar SectionMessage Stack Strong Tab TabList TabPanel Tabs Text Toggle'.split(
    ' ',
  );
mock.module('@forge/react', () => ({
  default: {
    render(node) {
      rendered = node;
    },
  },
  ...Object.fromEntries(parts.map((n) => [n, n])),
}));
mock.module('@forge/bridge', () => ({
  invoke: async (name, args) => {
    invocations.push([name, args]);
    return {};
  },
}));
const sessions = ['A', 'B'].map((id) => ({
  sessionId: id,
  revision: 2,
  issueKey: 'DEMO-4',
  agentName: 'Worker ' + id,
  branchName: 'chat/' + id,
  stage: id === 'A' ? 'coding' : 'pr-ready',
  confidence: { status: id === 'A' ? 'in-progress' : 'unverified' },
}));
const nodes = (n) =>
  !n ? [] : Array.isArray(n) ? n.flatMap(nodes) : n.props ? [n, ...nodes(n.props.children)] : [];
const text = (n) =>
  Array.isArray(n) ? n.map(text).join('') : n?.props ? text(n.props.children) : String(n ?? '');
await import('../src/frontend/index.jsx');
const panel = nodes(rendered).find((n) => typeof n.type === 'function').type;
for (const [selected, rows] of [
  ['A', sessions],
  ['B', sessions],
  ['A', sessions.slice(1)],
]) {
  state = [selected, { sessions: rows, issue: { issueKey: 'DEMO-4' } }, false];
  const tree = nodes(panel());
  const title = tree.find((n) => n.props.title?.startsWith('Active Agent')).props.title;
  console.log(title, tree.filter((n) => n.type === 'Button' && text(n).includes('chat/')).map(text));
  const target = rows.some((s) => s.sessionId === selected) ? selected : 'B';
  assert.ok(title.endsWith(target));
  const clear = tree.find((n) => n.type === 'Button' && text(n) === 'Clear Session');
  await clear.props.onClick();
  assert.equal(invocations.at(-2)[1].sessionId, target);
  assert.equal(invocations.at(-2)[1].expectedRevision, 2);
}
for (const [confluenceStatus, hint] of [
  ['access-required', /space permissions and app consent/],
  ['not-installed', /site admin/],
  ['unavailable', /refresh to retry/],
  ['disabled', /workflow policy/],
  ['connected', /Create a Confluence page mentioning "DEMO-5"/],
]) {
  state = ['', { sessions: [], issue: { issueKey: 'DEMO-5', confluenceStatus } }, false];
  const content = text(panel());
  assert.match(content, hint);
  if (confluenceStatus !== 'connected') assert.doesNotMatch(content, /Create a Confluence page/);
}
await import('../src/frontend/mission-control.jsx');
const mission = nodes(rendered).find((n) => typeof n.type === 'function').type;
for (const group of [sessions, sessions.slice(1)]) {
  state = [{ activity: { sessions: group } }, false];
  const tree = nodes(mission());
  const table = tree.find((n) => n.type === 'DynamicTable');
  const keys = table.props.rows.map((r) => r.key);
  assert.deepEqual(
    keys,
    group.map((s) => 'DEMO-4:' + s.sessionId),
  );
  console.log('Mission Control', keys);
  for (const row of table.props.rows) {
    await row.cells.at(-1).content.props.onClick();
    assert.equal(invocations.at(-2)[1].sessionId, row.key.at(-1));
  }
}

await import('../src/frontend/confluence-byline.jsx');
const byline = nodes(rendered).find((n) => typeof n.type === 'function').type;
state = [null, false, null, null, 'Check page access and refresh.'];
const denied = byline();
assert.match(text(denied), /Check page access/);
await nodes(denied).find((n) => n.type === 'Button' && text(n) === 'Refresh').props.onClick();
assert.equal(invocations.at(-1)[0], 'getBylineData');

for (const [status, hint] of [
  ['empty', 'No related work returned'],
  ['consent-needed', 'Check Graph permissions'],
  ['unavailable', 'Review Jira links manually'],
  ['connected', 'Check DEMO-10 for overlapping work'],
]) {
  const available = ['connected','empty'].includes(status);
  const graph = {
    status, available: { hierarchy: available },
    hierarchy: status === 'connected' ? [{key: 'DEMO-10', status:'Idea'}] : [],
  };
  state = ['', { sessions: [], issue: { issueKey: 'DEMO-5', risk: {riskLevel:'low', riskScore:15} } }, false, graph, false];
  const view = panel();
  assert.ok(text(view).includes(hint));
  assert.ok(text(view).includes('15/100'));
  const dispatch = JSON.parse(nodes(view).find(n => n.type === 'CodeBlock' && n.props.language === 'json').props.text);
  assert.equal(dispatch.graphReview.status, status);
  assert.equal(dispatch.riskLevel, 'low');
  assert.equal(dispatch.graphReview.relatedKeys.length, status === 'connected' ? 1 : 0);
}
