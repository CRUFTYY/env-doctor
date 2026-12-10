# Changelog

All notable changes to `env-doctor` are documented in this file.

## [1.0.0] - 2026-12-10

### Added
- Zero-dependency `.env` / `.env.example` parser supporting quotes, escape sequences, inline comments, `export` prefixes, duplicate detection, and schema directives (`@required`, `@optional`, `@type`, `@minLength`).
- Diff engine comparing `.env` against `.env.example` for missing, empty, extra, and duplicate keys.
- Symlink-safe codebase scanner extracting `process.env`, `import.meta.env`, and `Deno.env.get` references.
- Secret leak and Shannon entropy detector with mandatory value redaction.
- Schema validator for `url`, `port`, `number`, `boolean`, `email`, `enum(...)`, and `minLength`.
- Sanitized `.env.example` template generator (`env-doctor init`).
- Configuration loader for `.envdoctorrc.json` and `package.json#envdoctor` with root path containment checks.
- Reporters for `pretty` (with `NO_COLOR`), `json`, `github` workflow annotations, and `sarif` 2.1.0.
- Git tracking and `.gitignore` protection checks.
- GitHub Actions CI matrix across Node.js 20 and 22.
