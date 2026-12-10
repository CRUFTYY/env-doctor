import { parseEnv } from './parser.js';

const SENSITIVE_NAME_RE = /(SECRET|TOKEN|PASSWORD|PASSWD|KEY|AUTH|CREDENTIAL|SIGNING)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BOOLEAN_RE = /^(true|false|1|0|yes|no)$/i;

/**
 * Infer a `@type` hint and safe placeholder for a key/value pair.
 * Never includes the original sensitive value in the output.
 * @param {string} key
 * @param {string} value
 * @returns {{ type: string|null, placeholder: string }}
 */
export function inferExampleMeta(key, value) {
  const val = String(value ?? '').trim();

  if (val && /^https?:\/\//i.test(val)) {
    return { type: 'url', placeholder: 'https://example.com' };
  }
  if (/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i.test(val) || /_URL$/i.test(key)) {
    return { type: 'url', placeholder: 'https://example.com' };
  }
  if (/PORT$/i.test(key) && (!val || /^\d+$/.test(val))) {
    return { type: 'port', placeholder: '3000' };
  }
  if (val && EMAIL_RE.test(val)) {
    return { type: 'email', placeholder: 'user@example.com' };
  }
  if (val && BOOLEAN_RE.test(val) && /^(IS_|HAS_|ENABLE_|DISABLE_|DEBUG|VERBOSE)/i.test(key)) {
    return { type: 'boolean', placeholder: 'false' };
  }
  if (val && /^\d+(\.\d+)?$/.test(val) && !SENSITIVE_NAME_RE.test(key)) {
    return { type: 'number', placeholder: '0' };
  }
  if (SENSITIVE_NAME_RE.test(key)) {
    return { type: null, placeholder: `your_${key.toLowerCase()}_here` };
  }
  if (!val) {
    return { type: null, placeholder: '' };
  }
  return { type: null, placeholder: `your_${key.toLowerCase()}` };
}

/**
 * Generate a sanitized `.env.example` string from a `.env` file,
 * preserving comments and blank lines while redacting all values.
 * @param {string} envContent
 * @returns {string}
 */
export function generateEnvExample(envContent) {
  const normalized = String(envContent ?? '').replace(/^\uFEFF/, '');
  const parsed = parseEnv(normalized);
  const byLine = new Map(parsed.entries.map((entry) => [entry.line, entry]));
  const rawLines = normalized.split(/\r?\n/);
  const out = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const lineNum = i + 1;
    const entry = byLine.get(lineNum);
    if (!entry) {
      out.push(rawLines[i]);
      continue;
    }

    const { type, placeholder } = inferExampleMeta(entry.key, entry.value);
    const hasTypeDirective = entry.type !== null;
    if (type && !hasTypeDirective) {
      out.push(`# @type=${type}`);
    }
    out.push(`${entry.key}=${placeholder}`);
  }

  return out.join('\n').replace(/\n*$/, '\n');
}
