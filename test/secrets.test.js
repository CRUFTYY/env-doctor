import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSecrets, redactValue, shannonEntropy } from '../src/secrets.js';

test('detects provider secret prefixes and redacts values in output', () => {
  const fakeGh = ['ghp_', 'AbCdEf1234567890GhIjKlMnOpQrStUvWx'].join('');
  const fakeAws = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
  const content = [
    `GITHUB_TOKEN=${fakeGh}`,
    `AWS_ACCESS_KEY_ID=${fakeAws}`,
    'SAFE_PLACEHOLDER=your_api_key_here',
    'TEMPLATE_VAR=${SECRET_VALUE}',
  ].join('\n');

  const findings = detectSecrets(content, { file: '.env.example' });
  assert.equal(findings.length, 2);
  assert.equal(findings[0].rule, 'secret-leak');
  assert.ok(!findings[0].message.includes(fakeGh));
  assert.ok(!findings[1].message.includes(fakeAws));
  assert.ok(findings[0].message.includes('****'));
});

test('detects high-entropy secrets on sensitive keys and ignores placeholders', () => {
  const randomSecret = 'k9X2mP7qR4tV8wZ1aB5cD9eF3gH6jK0m';
  const content = [
    `JWT_SECRET=${randomSecret}`,
    'SESSION_SECRET=changeme_before_production_deploy',
    'APP_TITLE=WelcomeToOurAwesomePlatformDocs',
  ].join('\n');

  const findings = detectSecrets(content);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].key, 'JWT_SECRET');
  assert.equal(findings[0].rule, 'high-entropy-secret');
  assert.ok(!findings[0].message.includes(randomSecret));
});

test('computes entropy and redacts short/long strings safely', () => {
  assert.equal(shannonEntropy('aaaa'), 0);
  assert.ok(shannonEntropy('aB3$xY9!pQ2#mN7@') > 3.5);
  assert.equal(redactValue('short'), '[REDACTED]');
  assert.equal(redactValue('abcdefghijk'), 'abcd****jk');
});
