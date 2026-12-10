import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../src/parser.js';

test('parses basic, exported, quoted, and escaped env entries', () => {
  const input = [
    '# Database settings',
    'PORT=3000',
    'export API_URL="https://example.com/v1" # inline comment',
    "SINGLE='keep \\n literal # hash'",
    'MULTILINE_ESC="line1\\nline2\\t\\$HOME"',
    'EMPTY=',
  ].join('\n');

  const result = parseEnv(input);
  assert.equal(result.invalidLines.length, 0);
  assert.equal(result.duplicates.length, 0);
  assert.equal(result.map.get('PORT')?.value, '3000');
  assert.equal(result.map.get('API_URL')?.value, 'https://example.com/v1');
  assert.equal(result.map.get('SINGLE')?.value, 'keep \\n literal # hash');
  assert.equal(result.map.get('MULTILINE_ESC')?.value, 'line1\nline2\t$HOME');
  assert.equal(result.map.get('EMPTY')?.value, '');
});

test('parses directive annotations and tracks line numbers', () => {
  const input = [
    '# @required @type=url',
    'DATABASE_URL=https://db.example.com',
    '',
    '# @optional',
    'LOG_LEVEL=info # @type=enum(debug,info,warn)',
    '# @required @minLength=16',
    'SESSION_SECRET=',
  ].join('\n');

  const result = parseEnv(input);
  const db = result.map.get('DATABASE_URL');
  assert.equal(db?.required, true);
  assert.equal(db?.type, 'url');
  assert.equal(db?.line, 2);

  const log = result.map.get('LOG_LEVEL');
  assert.equal(log?.required, false);
  assert.equal(log?.type, 'enum(debug,info,warn)');

  const secret = result.map.get('SESSION_SECRET');
  assert.equal(secret?.required, true);
  assert.equal(secret?.minLength, 16);
});

test('detects duplicate keys and invalid lines without throwing', () => {
  const input = [
    'FOO=1',
    'NOT A VALID LINE',
    'FOO=2',
  ].join('\n');

  const result = parseEnv(input);
  assert.deepEqual(result.duplicates, [{ key: 'FOO', lines: [1, 3] }]);
  assert.equal(result.invalidLines.length, 1);
  assert.equal(result.invalidLines[0].line, 2);
  assert.equal(result.map.get('FOO')?.value, '2');
});
