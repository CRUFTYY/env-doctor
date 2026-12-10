import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkGitProtection, isEnvIgnoredByGitignore } from '../src/git-check.js';

test('evaluates .gitignore rules including negations', () => {
  assert.equal(isEnvIgnoredByGitignore('.env\n.env.*\n!.env.example\n', '.env'), true);
  assert.equal(isEnvIgnoredByGitignore('.env\n!.env\n', '.env'), false);
  assert.equal(isEnvIgnoredByGitignore('node_modules/\n', '.env.local'), false);
  assert.equal(isEnvIgnoredByGitignore('.env*\n!.env.example\n', '.env.local'), true);
});

test('detects tracked .env file and missing .gitignore entry in a git repo', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-git-'));
  try {
    execFileSync('git', ['init'], { cwd: tmpDir, stdio: 'ignore' });
    fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'node_modules/\n');
    fs.writeFileSync(path.join(tmpDir, '.env'), 'API_KEY=secret\n');
    execFileSync('git', ['add', '.env'], { cwd: tmpDir, stdio: 'ignore' });

    const findings = checkGitProtection({ rootDir: tmpDir, envFile: '.env' });
    const rules = findings.map((f) => f.rule);
    assert.ok(rules.includes('git-tracked-env'));
    assert.ok(rules.includes('gitignore-missing-env'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
