import { parseEnv } from './parser.js';

/**
 * Compare parsed `.env` and `.env.example` structures and return findings.
 * @param {object} options
 * @param {string} [options.envContent]
 * @param {string} [options.exampleContent]
 * @param {string} [options.envFile='.env']
 * @param {string} [options.exampleFile='.env.example']
 * @param {string[]} [options.ignoreKeys=[]]
 * @returns {Array<{ rule: string, severity: 'error'|'warning', file: string, line: number, key: string, message: string }>}
 */
export function diffEnv({
  envContent = '',
  exampleContent = '',
  envFile = '.env',
  exampleFile = '.env.example',
  ignoreKeys = [],
} = {}) {
  const env = parseEnv(envContent);
  const example = parseEnv(exampleContent);
  const ignored = new Set(ignoreKeys);
  const findings = [];

  for (const dup of env.duplicates) {
    if (ignored.has(dup.key)) continue;
    findings.push({
      rule: 'duplicate-key',
      severity: 'warning',
      file: envFile,
      line: dup.lines[dup.lines.length - 1],
      key: dup.key,
      message: `Duplicate key "${dup.key}" defined on lines ${dup.lines.join(', ')}`,
    });
  }

  for (const dup of example.duplicates) {
    if (ignored.has(dup.key)) continue;
    findings.push({
      rule: 'duplicate-key',
      severity: 'warning',
      file: exampleFile,
      line: dup.lines[dup.lines.length - 1],
      key: dup.key,
      message: `Duplicate key "${dup.key}" in ${exampleFile} on lines ${dup.lines.join(', ')}`,
    });
  }

  for (const entry of example.entries) {
    if (ignored.has(entry.key)) continue;
    const actual = env.map.get(entry.key);
    const isRequired = entry.required !== false;

    if (!actual) {
      if (isRequired) {
        findings.push({
          rule: 'missing-key',
          severity: 'error',
          file: envFile,
          line: 1,
          key: entry.key,
          message: `Missing required variable "${entry.key}" (documented in ${exampleFile}:${entry.line})`,
        });
      }
      continue;
    }

    if (isRequired && actual.value.trim() === '') {
      findings.push({
        rule: 'empty-value',
        severity: 'error',
        file: envFile,
        line: actual.line,
        key: entry.key,
        message: `Required variable "${entry.key}" has an empty value`,
      });
    }
  }

  for (const entry of env.entries) {
    if (ignored.has(entry.key)) continue;
    if (!example.map.has(entry.key)) {
      findings.push({
        rule: 'extra-key',
        severity: 'warning',
        file: envFile,
        line: entry.line,
        key: entry.key,
        message: `Variable "${entry.key}" is present in ${envFile} but missing from ${exampleFile}`,
      });
    }
  }

  return findings;
}
