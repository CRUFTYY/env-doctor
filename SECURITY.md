# Security Policy

## Reporting a Vulnerability

If you discover a security issue (for example, unredacted secret output, path traversal outside `--root`, or command injection), please report it privately via GitHub Security Advisories rather than opening a public issue.

## Security Design Principles

- **Secret Redaction:** `detectSecrets()` and `generateEnvExample()` always redact sensitive values before returning findings or templates.
- **Path Containment:** All user-supplied file paths (`--env`, `--example`, `.envdoctorrc.json`) are checked via `resolveContainedPath()` to stay inside `--root`.
- **Symlink Protection:** Directory traversal in `scanCodebase()` skips symbolic links via `Dirent.isSymbolicLink()` and `fs.lstatSync()`.
- **No Shell Execution:** Git checks use `execFileSync('git', [...])` with fixed argument arrays and never invoke a shell.
