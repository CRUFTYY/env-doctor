import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Check whether `.gitignore` text has a pattern protecting `envFile`.
 * @param {string} gitignoreContent
 * @param {string} [envFile='.env']
 * @returns {boolean}
 */
export function isEnvIgnoredByGitignore(gitignoreContent, envFile = '.env') {
  const base = path.basename(envFile);
  const lines = String(gitignoreContent ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));

  let ignored = false;
  for (const raw of lines) {
    const negated = raw.startsWith('!');
    const pattern = negated ? raw.slice(1).trim() : raw;
    const normalized = pattern.replace(/^\//, '');

    const matches =
      normalized === base ||
      normalized === envFile ||
      normalized === '.env*' ||
      (base.startsWith('.env') && (normalized === '.env.*' || normalized === '*.env'));

    if (matches) {
      ignored = !negated;
    }
  }

  return ignored;
}

/**
 * Check if `envFile` is tracked by Git using `execFileSync` (no shell interpolation).
 * @param {string} rootDir
 * @param {string} envFile
 * @returns {boolean}
 */
export function isFileTrackedByGit(rootDir, envFile) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', '--', envFile], {
      cwd: path.resolve(rootDir),
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Audit Git tracking and `.gitignore` coverage for `.env` files.
 * @param {object} options
 * @param {string} options.rootDir
 * @param {string} [options.envFile='.env']
 * @returns {Array<{ rule: string, severity: 'error'|'warning', file: string, line: number, key: string, message: string }>}
 */
export function checkGitProtection({ rootDir, envFile = '.env' } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const findings = [];

  if (fs.existsSync(path.join(resolvedRoot, '.git')) && isFileTrackedByGit(resolvedRoot, envFile)) {
    findings.push({
      rule: 'git-tracked-env',
      severity: 'error',
      file: envFile,
      line: 1,
      key: envFile,
      message: `"${envFile}" is tracked by Git! Remove it from version control with "git rm --cached ${envFile}" and rotate exposed secrets.`,
    });
  }

  const gitignorePath = path.join(resolvedRoot, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf8');
    if (!isEnvIgnoredByGitignore(content, envFile)) {
      findings.push({
        rule: 'gitignore-missing-env',
        severity: 'warning',
        file: '.gitignore',
        line: 1,
        key: envFile,
        message: `.gitignore does not contain a pattern ignoring "${envFile}".`,
      });
    }
  }

  return findings;
}
