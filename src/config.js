import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
  envFile: '.env',
  exampleFile: '.env.example',
  ignoreKeys: [],
  ignorePaths: [],
  strict: false,
  checkUnused: true,
});

/**
 * Resolve a user-supplied relative path and verify it stays within `rootDir`.
 * Rejects path traversal attempts outside the repository root.
 * @param {string} rootDir
 * @param {string} targetPath
 * @returns {string}
 */
export function resolveContainedPath(rootDir, targetPath) {
  if (typeof targetPath !== 'string' || targetPath.trim() === '') {
    throw new Error('Config path must be a non-empty string');
  }
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Path "${targetPath}" escapes repository root "${resolvedRoot}"`);
  }
  return resolvedTarget;
}

/**
 * Validate and normalize a raw configuration object.
 * @param {unknown} raw
 * @returns {object}
 */
export function normalizeConfig(raw) {
  if (raw === undefined || raw === null) {
    return { ...DEFAULT_CONFIG };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('env-doctor configuration must be a JSON object');
  }

  const out = { ...DEFAULT_CONFIG };

  if ('envFile' in raw) {
    if (typeof raw.envFile !== 'string' || !raw.envFile.trim()) {
      throw new Error('Config "envFile" must be a non-empty string');
    }
    out.envFile = raw.envFile.trim();
  }

  if ('exampleFile' in raw) {
    if (typeof raw.exampleFile !== 'string' || !raw.exampleFile.trim()) {
      throw new Error('Config "exampleFile" must be a non-empty string');
    }
    out.exampleFile = raw.exampleFile.trim();
  }

  for (const arrayField of ['ignoreKeys', 'ignorePaths']) {
    if (arrayField in raw) {
      if (!Array.isArray(raw[arrayField]) || raw[arrayField].some((v) => typeof v !== 'string')) {
        throw new Error(`Config "${arrayField}" must be an array of strings`);
      }
      out[arrayField] = [...raw[arrayField]];
    }
  }

  for (const boolField of ['strict', 'checkUnused']) {
    if (boolField in raw) {
      if (typeof raw[boolField] !== 'boolean') {
        throw new Error(`Config "${boolField}" must be a boolean`);
      }
      out[boolField] = raw[boolField];
    }
  }

  return out;
}

/**
 * Load `.envdoctorrc.json` or `package.json#envdoctor` from `rootDir`.
 * @param {string} rootDir
 * @returns {object}
 */
export function loadConfig(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const rcPath = path.join(resolvedRoot, '.envdoctorrc.json');

  let raw = null;
  if (fs.existsSync(rcPath)) {
    raw = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
  } else {
    const pkgPath = path.join(resolvedRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg && typeof pkg === 'object' && 'envdoctor' in pkg) {
        raw = pkg.envdoctor;
      }
    }
  }

  const config = normalizeConfig(raw);
  // Enforce root containment on configured file paths immediately
  resolveContainedPath(resolvedRoot, config.envFile);
  resolveContainedPath(resolvedRoot, config.exampleFile);
  return config;
}
