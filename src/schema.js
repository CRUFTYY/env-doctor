import { parseEnv } from './parser.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BOOLEAN_VALUES = new Set(['true', 'false', '1', '0', 'yes', 'no']);

/**
 * Validate a single value against a `@type` specification.
 * @param {string} typeSpec
 * @param {string} value
 * @returns {string|null} Error message or null when valid.
 */
export function validateType(typeSpec, value) {
  const spec = String(typeSpec ?? '').trim();
  if (!spec) return null;

  const lower = spec.toLowerCase();

  if (lower === 'url') {
    try {
      const parsed = new URL(value);
      if (!parsed.protocol || !parsed.host) {
        return `Expected a valid URL with host`;
      }
      return null;
    } catch {
      return `Expected a valid URL`;
    }
  }

  if (lower === 'port') {
    if (!/^\d+$/.test(value)) {
      return `Expected an integer port between 1 and 65535`;
    }
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1 || num > 65535) {
      return `Expected a port between 1 and 65535`;
    }
    return null;
  }

  if (lower === 'number') {
    if (value.trim() === '' || Number.isNaN(Number(value))) {
      return `Expected a numeric value`;
    }
    return null;
  }

  if (lower === 'boolean') {
    if (!BOOLEAN_VALUES.has(value.toLowerCase())) {
      return `Expected a boolean (true, false, 1, 0, yes, no)`;
    }
    return null;
  }

  if (lower === 'email') {
    if (!EMAIL_RE.test(value)) {
      return `Expected a valid email address`;
    }
    return null;
  }

  if (lower.startsWith('enum(') && spec.endsWith(')')) {
    const allowed = spec
      .slice(5, -1)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (allowed.length > 0 && !allowed.includes(value)) {
      return `Expected one of [${allowed.join(', ')}]`;
    }
    return null;
  }

  return null;
}

/**
 * Validate `.env` values against schema directives declared in `.env.example`.
 * @param {object} options
 * @param {string} [options.envContent='']
 * @param {string} [options.exampleContent='']
 * @param {string} [options.envFile='.env']
 * @param {string[]} [options.ignoreKeys=[]]
 * @returns {Array<{ rule: string, severity: 'error', file: string, line: number, key: string, message: string }>}
 */
export function validateSchema({
  envContent = '',
  exampleContent = '',
  envFile = '.env',
  ignoreKeys = [],
} = {}) {
  const env = parseEnv(envContent);
  const example = parseEnv(exampleContent);
  const ignored = new Set(ignoreKeys);
  const findings = [];

  for (const ruleEntry of example.entries) {
    if (ignored.has(ruleEntry.key)) continue;
    const actual = env.map.get(ruleEntry.key);
    if (!actual || actual.value === '') continue;

    if (ruleEntry.type) {
      const err = validateType(ruleEntry.type, actual.value);
      if (err) {
        findings.push({
          rule: 'schema-invalid',
          severity: 'error',
          file: envFile,
          line: actual.line,
          key: ruleEntry.key,
          message: `Invalid value for "${ruleEntry.key}" (${ruleEntry.type}): ${err}`,
        });
      }
    }

    if (ruleEntry.minLength !== null && actual.value.length < ruleEntry.minLength) {
      findings.push({
        rule: 'schema-min-length',
        severity: 'error',
        file: envFile,
        line: actual.line,
        key: ruleEntry.key,
        message: `Value for "${ruleEntry.key}" is shorter than minimum length ${ruleEntry.minLength}`,
      });
    }
  }

  return findings;
}
