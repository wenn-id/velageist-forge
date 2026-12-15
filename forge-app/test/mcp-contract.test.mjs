import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const { app, modules } = parse(read('../manifest.yml'));
const skill = read('../../skills/velageist-atlassian-bridge/SKILL.md');
const tools = modules['rovo:mcp'].flatMap(server => server.tools);
const signatures = [...skill.matchAll(/^\d+\. \*\*`([\w-]+)`\*\* \((.+)\)/gm)];

test('the bridge skill targets this app and documents all ten MCP tools exactly once', () => {
  assert.ok(skill.includes('https://mcp.atlassian.com/forge/' + app.id.split('/').at(-1)));
  assert.equal(new Set(tools).size, 10);
  assert.deepEqual(signatures.map(match => match[1]).sort(), [...tools].sort());
});

test('skill arguments match the action inputs, required flags and primitive types', () => {
  for (const [, key, signature] of signatures) {
    const action = modules.action.find(item => item.key === key);
    const expected = Object.entries(action.inputs).map(([name, input]) =>
      name + (input.required ? '' : '?') + ': ' + input.type
    );
    const documented = signature.split(', ').map(arg =>
      arg.replaceAll('`', '').replace(/: ".+"$/, ': string')
    );
    assert.deepEqual(documented.sort(), expected.sort(), key);
  }
});

test('Coordinator exposes the reviewer actions through real handlers with the expected verbs', () => {
  const agent = modules['rovo:agent'].find(a => a.key === 'velageist-coordinator');
  const source = read('../src/index.js');
  for (const [key, verb] of Object.entries({
    'get-issue-context-bundle': 'GET',
    'analyze-issue-risk': 'GET',
    'get-team-agent-activity': 'GET',
    'register-agent-session': 'CREATE',
    'post-agent-progress': 'UPDATE',
    'enrich-issue-spec': 'UPDATE',
  })) {
    assert.ok(agent.actions.includes(key), key);
    assert.ok(agent.prompt.includes(key), key);
    const action = modules.action.find(a => a.key === key);
    assert.equal(action.actionVerb, verb);
    const handler = modules.function.find(f => f.key === action.function).handler;
    assert.ok(handler.startsWith('index.'));
    assert.ok(source.includes('function ' + handler.slice(6) + '('), handler);
  }
});
