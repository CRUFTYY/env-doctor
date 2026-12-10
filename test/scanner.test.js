import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractEnvReferences, scanCodebase } from '../src/scanner.js';

test('extracts process.env, import.meta.env, and Deno.env references', () => {
  const code = [
    'const a = process.env.DATABASE_URL;',
    "const b = process.env['API_SECRET'];",
    'const c = import.meta.env.VITE_PUBLIC_URL;',
    'const d = Deno.env.get("PORT");',
  ].join('\n');

  const refs = extractEnvReferences(code, 'src/index.ts');
  assert.deepEqual(refs, [
    { key: 'DATABASE_URL', file: 'src/index.ts', line: 1 },
    { key: 'API_SECRET', file: 'src/index.ts', line: 2 },
    { key: 'VITE_PUBLIC_URL', file: 'src/index.ts', line: 3 },
    { key: 'PORT', file: 'src/index.ts', line: 4 },
  ]);
});

test('scans directory, skips node_modules, and detects undocumented and unused keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-doctor-scan-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'node_modules', 'pkg'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, 'src', 'app.js'),
      'const u = process.env.UNDOCUMENTED_VAR;\nconst n = process.env.NODE_ENV;\nconst ok = process.env.KNOWN_VAR;\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'node_modules', 'pkg', 'index.js'),
      'const x = process.env.IGNORED_DEP_VAR;\n'
    );

    const { references, findings } = scanCodebase({
      rootDir: tmpDir,
      documentedKeys: ['KNOWN_VAR', 'UNUSED_VAR'],
    });

    assert.ok(!references.has('IGNORED_DEP_VAR'));
    const rules = findings.map((f) => `${f.rule}:${f.key}`);
    assert.ok(rules.includes('undocumented-reference:UNDOCUMENTED_VAR'));
    assert.ok(!rules.includes('undocumented-reference:NODE_ENV'));
    assert.ok(rules.includes('unused-key:UNUSED_VAR'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
