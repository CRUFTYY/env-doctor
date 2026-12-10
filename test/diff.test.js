import test from 'node:test';
import assert from 'node:assert/strict';
import { diffEnv } from '../src/diff.js';

test('detects missing required keys, empty values, extra keys, and duplicates', () => {
  const exampleContent = [
    '# @required',
    'DATABASE_URL=postgres://localhost/app',
    '# @optional',
    'DEBUG_MODE=false',
    'API_KEY=',
  ].join('\n');

  const envContent = [
    'API_KEY=',
    'EXTRA_VAR=hello',
    'EXTRA_VAR=world',
  ].join('\n');

  const findings = diffEnv({ envContent, exampleContent });
  const rules = findings.map((f) => `${f.rule}:${f.key}`);

  assert.ok(rules.includes('missing-key:DATABASE_URL'));
  assert.ok(!rules.includes('missing-key:DEBUG_MODE'));
  assert.ok(rules.includes('empty-value:API_KEY'));
  assert.ok(rules.includes('extra-key:EXTRA_VAR'));
  assert.ok(rules.includes('duplicate-key:EXTRA_VAR'));
});

test('respects ignoreKeys option', () => {
  const findings = diffEnv({
    envContent: 'LOCAL_ONLY=1\n',
    exampleContent: 'SECRET_KEY=changeme\n',
    ignoreKeys: ['LOCAL_ONLY', 'SECRET_KEY'],
  });
  assert.equal(findings.length, 0);
});
