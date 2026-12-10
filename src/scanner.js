import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  '.turbo',
]);

const DEFAULT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.mts',
  '.cts',
  '.jsx',
  '.tsx',
  '.vue',
  '.svelte',
]);

const BUILTIN_ENV_KEYS = new Set([
  'NODE_ENV',
  'MODE',
  'DEV',
  'PROD',
  'SSR',
  'BASE_URL',
  'CI',
]);

const ENV_PATTERNS = [
  /\bprocess\.env\.([A-Za-z_][A-Za-z0-9_]*)\b/g,
  /\bprocess\.env\[['"]([A-Za-z_][A-Za-z0-9_]*)['"]\]/g,
  /\bimport\.meta\.env\.([A-Za-z_][A-Za-z0-9_]*)\b/g,
  /\bDeno\.env\.get\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\)/g,
];

/**
 * Recursively collect source files under `rootDir`, skipping ignored directories and symlinks.
 * @param {string} rootDir
 * @param {Set<string>} ignoreDirs
 * @param {Set<string>} extensions
 * @returns {string[]}
 */
function collectFiles(rootDir, ignoreDirs, extensions) {
  const resolvedRoot = path.resolve(rootDir);
  const results = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      const resolved = path.resolve(fullPath);
      if (!resolved.startsWith(resolvedRoot + path.sep) && resolved !== resolvedRoot) {
        continue;
      }

      if (entry.isDirectory()) {
        if (!ignoreDirs.has(entry.name)) {
          walk(resolved);
        }
        continue;
      }

      if (entry.isFile() && extensions.has(path.extname(entry.name))) {
        // Double-check lstat in case dirent type was unknown on some filesystems
        try {
          const st = fs.lstatSync(resolved);
          if (!st.isSymbolicLink() && st.isFile()) {
            results.push(resolved);
          }
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  walk(resolvedRoot);
  return results;
}

/**
 * Scan source text for env var references with 1-based line numbers.
 * @param {string} content
 * @param {string} fileLabel
 * @returns {Array<{ key: string, file: string, line: number }>}
 */
export function extractEnvReferences(content, fileLabel = 'unknown') {
  const refs = [];
  const lines = String(content ?? '').split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i];
    const lineNum = i + 1;
    const seenOnLine = new Set();

    for (const pattern of ENV_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(lineText)) !== null) {
        const key = match[1];
        if (!seenOnLine.has(key)) {
          seenOnLine.add(key);
          refs.push({ key, file: fileLabel, line: lineNum });
        }
      }
    }
  }

  return refs;
}

/**
 * Scan a workspace directory for env var usages and cross-check against documented keys.
 * @param {object} options
 * @param {string} options.rootDir
 * @param {string[]} [options.documentedKeys=[]]
 * @param {string[]} [options.ignoreKeys=[]]
 * @param {string[]} [options.ignorePaths=[]]
 * @param {boolean} [options.checkUnused=true]
 * @returns {{
 *   references: Map<string, Array<{ file: string, line: number }>>,
 *   findings: Array<{ rule: string, severity: 'warning', file: string, line: number, key: string, message: string }>
 * }}
 */
export function scanCodebase({
  rootDir,
  documentedKeys = [],
  ignoreKeys = [],
  ignorePaths = [],
  checkUnused = true,
} = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const ignoreDirs = new Set([...DEFAULT_IGNORE_DIRS, ...ignorePaths]);
  const ignoredKeys = new Set([...BUILTIN_ENV_KEYS, ...ignoreKeys]);
  const documented = new Set(documentedKeys);

  const files = collectFiles(resolvedRoot, ignoreDirs, DEFAULT_EXTENSIONS);
  const references = new Map();

  for (const filePath of files) {
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }
    const relPath = path.relative(resolvedRoot, filePath).split(path.sep).join('/');
    for (const ref of extractEnvReferences(content, relPath)) {
      const list = references.get(ref.key) ?? [];
      list.push({ file: ref.file, line: ref.line });
      references.set(ref.key, list);
    }
  }

  const findings = [];
  for (const [key, locs] of references.entries()) {
    if (ignoredKeys.has(key)) continue;
    if (!documented.has(key)) {
      const first = locs[0];
      findings.push({
        rule: 'undocumented-reference',
        severity: 'warning',
        file: first.file,
        line: first.line,
        key,
        message: `Environment variable "${key}" is referenced in code (${locs.length} occurrence${locs.length > 1 ? 's' : ''}) but missing from .env.example`,
      });
    }
  }

  if (checkUnused) {
    for (const key of documented) {
      if (ignoredKeys.has(key)) continue;
      if (!references.has(key)) {
        findings.push({
          rule: 'unused-key',
          severity: 'warning',
          file: '.env.example',
          line: 1,
          key,
          message: `Documented variable "${key}" was not found in scanned source files`,
        });
      }
    }
  }

  return { references, findings };
}
