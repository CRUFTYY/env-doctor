import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSchema, validateType } from '../src/schema.js';

test('validates url, port, number, boolean, email, and enum types', () => {
  assert.equal(validateType('url', 'https://api.example.com'), null);
  assert.ok(validateType('url', 'not-a-url'));

  assert.equal(validateType('port', '3000'), null);
  assert.ok(validateType('port', '70000'));
  assert.ok(validateType('port', 'abc'));

  assert.equal(validateType('number', '42.5'), null);
  assert.ok(validateType('number', 'NaN'));

  assert.equal(validateType('boolean', 'true'), null);
  assert.ok(validateType('boolean', 'maybe'));

  assert.equal(validateType('email', 'dev@example.com'), null);
  assert.ok(validateType('email', 'invalid-email'));

  assert.equal(validateType('enum(dev,staging,prod)', 'staging'), null);
  assert.ok(validateType('enum(dev,staging,prod)', 'local'));
});

test('reports schema and minLength violations against .env.example directives', () => {
  const exampleContent = [
    '# @type=url',
    'API_URL=https://example.com',
    '# @type=port',
    'PORT=3000',
    '# @minLength=12',
    'SESSION_SECRET=placeholder123',
  ].join('\n');

  const envContent = [
    'API_URL=bad-url',
    'PORT=8080',
    'SESSION_SECRET=short',
  ].join('\n');

  const findings = validateSchema({ envContent, exampleContent });
  assert.equal(findings.length, 2);
  assert.equal(findings[0].rule, 'schema-invalid');
  assert.equal(findings[0].key, 'API_URL');
  assert.equal(findings[1].rule, 'schema-min-length');
  assert.equal(findings[1].key, 'SESSION_SECRET');
});
