import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFindings, summarizeFindings } from '../src/reporters.js';

const SAMPLE = [
  {
    rule: 'missing-key',
    severity: 'error',
    file: '.env',
    line: 1,
    key: 'DATABASE_URL',
    message: 'Missing required variable "DATABASE_URL"',
  },
  {
    rule: 'unused-key',
    severity: 'warning',
    file: '.env.example',
    line: 4,
    key: 'OLD_FLAG',
    message: 'Unused key\nline2',
  },
];

test('formats pretty output with NO_COLOR support', () => {
  const clean = formatFindings([], { format: 'pretty', noColor: true });
  assert.equal(clean, '✔ No environment issues found.');

  const out = formatFindings(SAMPLE, { format: 'pretty', noColor: true });
  assert.ok(!out.includes('\x1b['));
  assert.ok(out.includes('ERROR .env:1 [missing-key]'));
  assert.ok(out.includes('Summary: 2 issue(s) (1 error(s), 1 warning(s))'));
});

test('formats json, github workflow commands, and sarif 2.1.0', () => {
  const json = JSON.parse(formatFindings(SAMPLE, { format: 'json' }));
  assert.deepEqual(json.summary, summarizeFindings(SAMPLE));
  assert.equal(json.findings.length, 2);

  const gh = formatFindings(SAMPLE, { format: 'github' });
  assert.ok(gh.includes('::error file=.env,line=1,title=env-doctor (missing-key)::Missing required variable "DATABASE_URL"'));
  assert.ok(gh.includes('::warning file=.env.example,line=4,title=env-doctor (unused-key)::Unused key%0Aline2'));

  const sarif = JSON.parse(formatFindings(SAMPLE, { format: 'sarif', version: '1.0.0' }));
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].tool.driver.name, 'env-doctor');
  assert.equal(sarif.runs[0].results.length, 2);
});
