import test from 'node:test';
import assert from 'node:assert/strict';
import { generateEnvExample, inferExampleMeta } from '../src/init.js';

test('redacts real values, infers safe types, and preserves comments', () => {
  const realSecret = ['sk_live_', '99998888777766665555'].join('');
  const envInput = [
    '# App config',
    'PORT=8080',
    'API_URL=https://internal.prod.company.com/api',
    `STRIPE_SECRET_KEY=${realSecret}`,
    'ENABLE_METRICS=true',
    'ADMIN_EMAIL=ops@company.com',
  ].join('\n');

  const example = generateEnvExample(envInput);
  assert.ok(!example.includes(realSecret));
  assert.ok(!example.includes('internal.prod.company.com'));
  assert.ok(!example.includes('ops@company.com'));
  assert.ok(example.includes('# App config'));
  assert.ok(example.includes('# @type=port\nPORT=3000'));
  assert.ok(example.includes('# @type=url\nAPI_URL=https://example.com'));
  assert.ok(example.includes('STRIPE_SECRET_KEY=your_stripe_secret_key_here'));
  assert.ok(example.includes('# @type=boolean\nENABLE_METRICS=false'));
  assert.ok(example.includes('# @type=email\nADMIN_EMAIL=user@example.com'));
});

test('handles empty values safely', () => {
  const meta = inferExampleMeta('OPTIONAL_NOTE', '');
  assert.equal(meta.placeholder, '');
  assert.equal(meta.type, null);
});
