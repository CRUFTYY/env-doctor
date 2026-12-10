/**
 * Format env-doctor findings in pretty, json, github, or sarif formats.
 */

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  dim: '\x1b[2m',
};

/**
 * Summarize findings counts.
 * @param {Array<{ severity: string }>} findings
 * @returns {{ total: number, errors: number, warnings: number }}
 */
export function summarizeFindings(findings) {
  let errors = 0;
  let warnings = 0;
  for (const f of findings) {
    if (f.severity === 'error') errors += 1;
    else warnings += 1;
  }
  return { total: findings.length, errors, warnings };
}

function escapeGitHubProperty(value) {
  return String(value ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
    .replace(/:/g, '%3A')
    .replace(/,/g, '%2C');
}

function escapeGitHubData(value) {
  return String(value ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');
}

/**
 * Format findings using the requested reporter.
 * @param {Array<{ rule: string, severity: 'error'|'warning', file: string, line: number, key: string, message: string }>} findings
 * @param {object} [options]
 * @param {'pretty'|'json'|'github'|'sarif'} [options.format='pretty']
 * @param {boolean} [options.noColor]
 * @param {string} [options.version='1.0.0']
 * @returns {string}
 */
export function formatFindings(findings, { format = 'pretty', noColor, version = '1.0.0' } = {}) {
  const list = Array.isArray(findings) ? findings : [];
  const summary = summarizeFindings(list);

  if (format === 'json') {
    return JSON.stringify({ summary, findings: list }, null, 2);
  }

  if (format === 'github') {
    if (list.length === 0) return '';
    return list
      .map((f) => {
        const level = f.severity === 'error' ? 'error' : 'warning';
        const file = escapeGitHubProperty(f.file || '.env');
        const line = Number.isInteger(f.line) && f.line > 0 ? f.line : 1;
        const title = escapeGitHubProperty(`env-doctor (${f.rule})`);
        const msg = escapeGitHubData(f.message);
        return `::${level} file=${file},line=${line},title=${title}::${msg}`;
      })
      .join('\n');
  }

  if (format === 'sarif') {
    const ruleIds = [...new Set(list.map((f) => f.rule))];
    const sarif = {
      $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'env-doctor',
              version,
              rules: ruleIds.map((id) => ({ id })),
            },
          },
          results: list.map((f) => ({
            ruleId: f.rule,
            level: f.severity === 'error' ? 'error' : 'warning',
            message: { text: f.message },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: { uri: f.file || '.env' },
                  region: { startLine: Number.isInteger(f.line) && f.line > 0 ? f.line : 1 },
                },
              },
            ],
          })),
        },
      ],
    };
    return JSON.stringify(sarif, null, 2);
  }

  const disableColor = noColor ?? Boolean(process.env.NO_COLOR);
  const c = (code, text) => (disableColor ? text : `${code}${text}${ANSI.reset}`);

  if (list.length === 0) {
    return c(ANSI.green, '✔ No environment issues found.');
  }

  const lines = list.map((f) => {
    const badge = f.severity === 'error' ? c(ANSI.red, 'ERROR') : c(ANSI.yellow, 'WARN ');
    const loc = c(ANSI.dim, `${f.file || '.env'}:${f.line || 1}`);
    const rule = c(ANSI.dim, `[${f.rule}]`);
    return `${badge} ${loc} ${rule} ${f.message}`;
  });

  lines.push('');
  lines.push(
    c(
      ANSI.bold,
      `Summary: ${summary.total} issue(s) (${summary.errors} error(s), ${summary.warnings} warning(s))`
    )
  );
  return lines.join('\n');
}
