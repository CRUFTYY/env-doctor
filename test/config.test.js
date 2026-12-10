import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, loadConfig, resolveContainedPath } from '../src/config.js';

test('loads defaults when no config file exists', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-cfg-'));
  try {
    assert.deepEqual(loadConfig(tmpDir), DEFAULT_CONFIG);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('loads .envdoctorrc.json and falls back to package.json envdoctor field', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-cfg2-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'demo', envdoctor: { strict: true, ignoreKeys: ['FOO'] } })
    );
    assert.equal(loadConfig(tmpDir).strict, true);
    assert.deepEqual(loadConfig(tmpDir).ignoreKeys, ['FOO']);

    fs.writeFileSync(
      path.join(tmpDir, '.envdoctorrc.json'),
      JSON.stringify({ envFile: '.env.local', checkUnused: false })
    );
    const cfg = loadConfig(tmpDir);
    assert.equal(cfg.envFile, '.env.local');
    assert.equal(cfg.checkUnused, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('rejects path traversal and invalid config field types', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-cfg3-'));
  try {
    assert.throws(() => resolveContainedPath(tmpDir, '../../etc/passwd'), /escapes repository root/);

    fs.writeFileSync(
      path.join(tmpDir, '.envdoctorrc.json'),
      JSON.stringify({ envFile: '../secret.env' })
    );
    assert.throws(() => loadConfig(tmpDir), /escapes repository root/);

    fs.writeFileSync(
      path.join(tmpDir, '.envdoctorrc.json'),
      JSON.stringify({ ignoreKeys: 'NOT_AN_ARRAY' })
    );
    assert.throws(() => loadConfig(tmpDir), /array of strings/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
