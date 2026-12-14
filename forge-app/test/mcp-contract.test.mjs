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
