import { parseEnv } from './parser.js';

const SECRET_PATTERNS = [
  { name: 'GitHub Personal Access Token', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: 'GitHub Fine-Grained Token', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Stripe Live Secret Key', regex: /\b[sr]k_live_[A-Za-z0-9]{16,}\b/ },
  { name: 'Slack Token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Google API Key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'OpenAI / Anthropic Key', regex: /\bsk-(?:proj|ant)-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'npm Access Token', regex: /\bnpm_[A-Za-z0-9]{20,}\b/ },
  { name: 'Private Key Material', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
];

const SENSITIVE_KEY_RE = /(SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY|AUTH|CREDENTIAL|SIGNING)/i;
const PLACEHOLDER_RE = /^(?:your[_-]|changeme|replace[_-]?me|example|placeholder|dummy|test|fake|todo|xxx+|<[^>]+>|\$\{[^}]+\}|\{\{[^}]+\}\}|\[[^\]]+\])/i;
const URL_CREDS_RE = /^[a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:([^@\s/]+)@/i;

/**
 * Compute Shannon entropy (bits per character) of a string.
 * @param {string} value
 * @returns {number}
 */
export function shannonEntropy(value) {
  if (!value || value.length === 0) return 0;
  const counts = new Map();
  for (const ch of value) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * Redact a sensitive value so secrets are never echoed in output.
 * @param {string} value
 * @returns {string}
 */
export function redactValue(value) {
  const str = String(value ?? '');
  if (str.length <= 8) return '[REDACTED]';
  return `${str.slice(0, 4)}****${str.slice(-2)}`;
}

/**
 * Check whether a value looks like an intentional placeholder rather than a real secret.
 * @param {string} value
 * @returns {boolean}
 */
function isPlaceholder(value) {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (PLACEHOLDER_RE.test(trimmed)) return true;
  // Repeated single characters like 0000000000 or xxxxxxxxxx
  if (/^(.)\1{5,}$/.test(trimmed)) return true;
  return false;
}

/**
 * Scan parsed env content for potential hardcoded secrets.
 * @param {string} content
 * @param {object} [options]
 * @param {string} [options.file='.env.example']
 * @param {number} [options.entropyThreshold=3.8]
 * @param {number} [options.minEntropyLength=20]
 * @returns {Array<{ rule: string, severity: 'error'|'warning', file: string, line: number, key: string, message: string }>}
 */
export function detectSecrets(
  content,
  { file = '.env.example', entropyThreshold = 3.8, minEntropyLength = 20 } = {}
) {
  const { entries } = parseEnv(content);
  const findings = [];

  for (const entry of entries) {
    const val = entry.value.trim();
    if (!val || isPlaceholder(val)) continue;

    let matchedProvider = null;
    for (const pat of SECRET_PATTERNS) {
      if (pat.regex.test(val)) {
        matchedProvider = pat.name;
        break;
      }
    }

    if (matchedProvider) {
      findings.push({
        rule: 'secret-leak',
        severity: 'error',
        file,
        line: entry.line,
        key: entry.key,
        message: `Potential ${matchedProvider} leaked in "${entry.key}" (${redactValue(val)})`,
      });
      continue;
    }

    const urlMatch = URL_CREDS_RE.exec(val);
    if (urlMatch && !isPlaceholder(urlMatch[1]) && !/^(password|pass|secret|postgres|mysql|redis|user)$/i.test(urlMatch[1])) {
      findings.push({
        rule: 'secret-leak',
        severity: 'error',
        file,
        line: entry.line,
        key: entry.key,
        message: `Embedded credential detected in URL for "${entry.key}" (${redactValue(urlMatch[1])})`,
      });
      continue;
    }

    if (
      SENSITIVE_KEY_RE.test(entry.key) &&
      val.length >= minEntropyLength &&
      !/\s/.test(val) &&
      shannonEntropy(val) >= entropyThreshold
    ) {
      findings.push({
        rule: 'high-entropy-secret',
        severity: 'warning',
        file,
        line: entry.line,
        key: entry.key,
        message: `High-entropy value detected for sensitive key "${entry.key}" (${redactValue(val)})`,
      });
    }
  }

  return findings;
}
