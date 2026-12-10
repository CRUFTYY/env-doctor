import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig, resolveContainedPath } from './config.js';
import { parseEnv } from './parser.js';
import { diffEnv } from './diff.js';
import { scanCodebase } from './scanner.js';
import { detectSecrets } from './secrets.js';
import { validateSchema } from './schema.js';
import { generateEnvExample } from './init.js';
import { formatFindings } from './reporters.js';
import { checkGitProtection } from './git-check.js';

const PKG = JSON.parse(
  fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

const VALID_FORMATS = new Set(['pretty', 'json', 'github', 'sarif']);

export const HELP_TEXT = `env-doctor v${PKG.version} - Zero-dependency .env audit CLI

Usage:
  env-doctor [check|scan|init] [options]

Commands:
  check       Audit .env against .env.example, validate schemas, check secrets, and scan code (default)
  scan        Scan codebase for env usages and check .env.example for secret leaks
  init        Generate a sanitized .env.example from .env (prints to stdout unless --write)

Options:
  --root <dir>       Repository root directory (default: ".")
  --env <file>       Path to .env file relative to root (default: ".env")
  --example <file>   Path to .env.example file relative to root (default: ".env.example")
  --format <fmt>     Output format: pretty | json | github | sarif (default: "pretty")
  --strict           Treat warnings as failures (exit code 1)
  --no-unused        Skip unused variable checks during codebase scan
  --write            Write generated output to --example file (for init)
  -h, --help         Show this help message
  -v, --version      Show version number
`;

/**
 * Execute the CLI with given arguments and I/O streams.
 * @param {string[]} argv
 * @param {{ stdout?: (s: string) => void, stderr?: (s: string) => void }} [io]
 * @returns {number} Deterministic exit code (0 = clean, 1 = findings, 2 = usage/IO error)
 */
export function runCli(argv = [], io = {}) {
  const stdout = io.stdout ?? ((s) => process.stdout.write(`${s}\n`));
  const stderr = io.stderr ?? ((s) => process.stderr.write(`${s}\n`));

  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        root: { type: 'string' },
        env: { type: 'string' },
        example: { type: 'string' },
        format: { type: 'string', default: 'pretty' },
        strict: { type: 'boolean', default: false },
        'no-unused': { type: 'boolean', default: false },
        write: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (err) {
    stderr(`Error: ${err.message}`);
    stderr('Run "env-doctor --help" for usage.');
    return 2;
  }

  const { values, positionals } = parsed;

  if (values.help) {
    stdout(HELP_TEXT.trimEnd());
    return 0;
  }

  if (values.version) {
    stdout(PKG.version);
    return 0;
  }

  const command = positionals[0] ?? 'check';
  if (!['check', 'scan', 'init'].includes(command)) {
    stderr(`Error: Unknown command "${command}". Expected check, scan, or init.`);
    return 2;
  }

  if (!VALID_FORMATS.has(values.format)) {
    stderr(`Error: Invalid format "${values.format}". Expected pretty, json, github, or sarif.`);
    return 2;
  }

  const rootDir = path.resolve(values.root ?? '.');
  let config;
  try {
    config = loadConfig(rootDir);
  } catch (err) {
    stderr(`Error loading config: ${err.message}`);
    return 2;
  }

  const envRel = values.env ?? config.envFile;
  const exampleRel = values.example ?? config.exampleFile;
  const strict = values.strict || config.strict;
  const checkUnused = values['no-unused'] ? false : config.checkUnused;

  let envAbs;
  let exampleAbs;
  try {
    envAbs = resolveContainedPath(rootDir, envRel);
    exampleAbs = resolveContainedPath(rootDir, exampleRel);
  } catch (err) {
    stderr(`Error: ${err.message}`);
    return 2;
  }

  if (command === 'init') {
    if (!fs.existsSync(envAbs)) {
      stderr(`Error: Input file not found: ${envRel}`);
      return 2;
    }
    const envContent = fs.readFileSync(envAbs, 'utf8');
    const generated = generateEnvExample(envContent);
    if (values.write) {
      fs.writeFileSync(exampleAbs, generated, 'utf8');
      stdout(`Wrote sanitized template to ${exampleRel}`);
    } else {
      stdout(generated.trimEnd());
    }
    return 0;
  }

  if (!fs.existsSync(exampleAbs)) {
    stderr(`Error: Example file not found: ${exampleRel}`);
    return 2;
  }

  const exampleContent = fs.readFileSync(exampleAbs, 'utf8');
  const findings = [];

  // Always check .env.example itself for accidental leaked secrets
  findings.push(...detectSecrets(exampleContent, { file: exampleRel }));

  if (command === 'check') {
    if (!fs.existsSync(envAbs)) {
      stderr(`Error: Environment file not found: ${envRel}`);
      return 2;
    }
    const envContent = fs.readFileSync(envAbs, 'utf8');
    findings.push(
      ...diffEnv({
        envContent,
        exampleContent,
        envFile: envRel,
        exampleFile: exampleRel,
        ignoreKeys: config.ignoreKeys,
      })
    );
    findings.push(
      ...validateSchema({
        envContent,
        exampleContent,
        envFile: envRel,
        ignoreKeys: config.ignoreKeys,
      })
    );
    findings.push(...checkGitProtection({ rootDir, envFile: envRel }));
  }

  const documentedKeys = parseEnv(exampleContent).entries.map((e) => e.key);
  const scanResult = scanCodebase({
    rootDir,
    documentedKeys,
    ignoreKeys: config.ignoreKeys,
    ignorePaths: config.ignorePaths,
    checkUnused,
  });
  findings.push(...scanResult.findings);

  const output = formatFindings(findings, {
    format: values.format,
    version: PKG.version,
  });
  if (output) stdout(output);

  const hasError = findings.some((f) => f.severity === 'error');
  const hasAny = findings.length > 0;
  if (hasError || (strict && hasAny)) {
    return 1;
  }
  return 0;
}
