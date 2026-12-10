import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../src/cli.js';

function createIo() {
  const out = [];
  const err = [];
  return {
    out,
    err,
    io: {
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
    },
  };
}

test('CLI prints help, version, and handles invalid flags with exit code 2', () => {
  const helpIo = createIo();
  assert.equal(runCli(['--help'], helpIo.io), 0);
  assert.ok(helpIo.out[0].includes('Usage:'));

  const verIo = createIo();
  assert.equal(runCli(['--version'], verIo.io), 0);
  assert.equal(verIo.out[0], '1.0.0');

  const badIo = createIo();
  assert.equal(runCli(['unknowncmd'], badIo.io), 2);
  assert.ok(badIo.err[0].includes('Unknown command'));
});

test('CLI check, scan, and init end-to-end exit codes', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-cli-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'src', 'app.js'), 'export const port = process.env.PORT;\n');
    fs.writeFileSync(path.join(tmpDir, '.env'), 'PORT=3000\n');

    // init generates sanitized .env.example
    const initIo = createIo();
    assert.equal(runCli(['init', '--root', tmpDir, '--write'], initIo.io), 0);
    assert.ok(fs.existsSync(path.join(tmpDir, '.env.example')));

    // check passes with exit code 0 when .env matches .env.example and code uses PORT
    const okIo = createIo();
    assert.equal(runCli(['check', '--root', tmpDir, '--format', 'json'], okIo.io), 0);
    const parsedOk = JSON.parse(okIo.out[0]);
    assert.equal(parsedOk.summary.total, 0);

    // check fails with exit code 1 when PORT is invalid against @type=port
    fs.writeFileSync(path.join(tmpDir, '.env'), 'PORT=notaport\n');
    const failIo = createIo();
    assert.equal(runCli(['check', '--root', tmpDir, '--format', 'json'], failIo.io), 1);
    const parsedFail = JSON.parse(failIo.out[0]);
    assert.equal(parsedFail.summary.errors, 1);

    // scan succeeds with exit code 0 on clean .env.example + matching code
    const scanIo = createIo();
    assert.equal(runCli(['scan', '--root', tmpDir, '--format', 'json'], scanIo.io), 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
