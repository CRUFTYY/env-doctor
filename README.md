# env-doctor

[![CI](https://github.com/CRUFTYY/env-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/CRUFTYY/env-doctor/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

**Zero-dependency CLI to audit `.env` files, catch missing or unused environment variables, detect accidental secret leaks, validate typed schemas, and emit CI/SARIF annotations.**

Built purely on Node.js built-in modules (`node:fs`, `node:path`, `node:util`, `node:child_process`) — zero supply-chain bloat, instant cold start.

## Features

- **`.env` vs `.env.example` Diffing**: Flags missing required keys, empty required values, extra undocumented keys, and duplicate definitions.
- **Codebase Reference Scanner**: Walks JS/TS/JSX/TSX/Vue/Svelte files for `process.env.*`, `import.meta.env.*`, and `Deno.env.get(...)` to find undocumented or unused keys.
- **Secret Leak & Entropy Detection**: Detects known provider token prefixes (`ghp_`, `github_pat_`, `AKIA`, `sk_live_`, `xoxb-`, `AIza`, `sk-proj-`, `sk-ant-`, `npm_`), private keys, embedded URL credentials, and high-entropy sensitive values—always redacting values in output.
- **Typed Schema Directives**: Validate values directly from comments in `.env.example` (`@required`, `@optional`, `@type=url|port|number|boolean|email|enum(...)`, `@minLength=N`).
- **Sanitized Template Generator (`init`)**: Generates a clean `.env.example` from an existing `.env` while redacting every secret and inferring `@type` hints.
- **Git Safety Checks**: Warns if `.gitignore` misses `.env` and fails if `.env` is accidentally tracked by Git.
- **CI-Native Reporters**: Supports `pretty`, `json`, `github` (`::error` / `::warning`), and `sarif` (SARIF 2.1.0 for GitHub Code Scanning).

## Quickstart

```bash
# Audit .env, .env.example, schema directives, git safety, and source references
npx env-doctor check

# In CI (no .env file needed): scan codebase + verify .env.example has no leaked secrets
npx env-doctor scan --format github

# Generate a sanitized .env.example from your local .env
npx env-doctor init --write
```

### Example Output

```text
ERROR .env:1 [missing-key] Missing required variable "DATABASE_URL" (documented in .env.example:2)
ERROR .env:4 [schema-invalid] Invalid value for "PORT" (port): Expected a port between 1 and 65535
WARN  src/server.ts:12 [undocumented-reference] Environment variable "REDIS_URL" is referenced in code (1 occurrence) but missing from .env.example

Summary: 3 issue(s) (2 error(s), 1 warning(s))
```

## Commands & Options

```text
env-doctor [check|scan|init] [options]
```

| Option | Description | Default |
| --- | --- | --- |
| `--root <dir>` | Repository root directory | `.` |
| `--env <file>` | `.env` path relative to root | `.env` |
| `--example <file>` | `.env.example` path relative to root | `.env.example` |
| `--format <fmt>` | `pretty` \| `json` \| `github` \| `sarif` | `pretty` |
| `--strict` | Fail (exit `1`) on warnings as well as errors | `false` |
| `--no-unused` | Skip unused variable checks in source scan | `false` |
| `--write` | Write generated output to `--example` (`init` only) | `false` |

### Exit Codes

- `0`: Clean (or warnings only when `--strict` is not set)
- `1`: Findings detected (`error` severity, or any finding under `--strict`)
- `2`: Usage, configuration, or missing file error

## `.env.example` Directives

Annotate keys using standard `#` comments right above the variable or inline:

```dotenv
# @required @type=url
DATABASE_URL=postgres://user:password@localhost:5432/app

# @type=port
PORT=3000

# @optional @type=enum(debug,info,warn,error)
LOG_LEVEL=info

# @required @minLength=32
SESSION_SECRET=your_session_secret_here
```

## Configuration

Create `.envdoctorrc.json` or add an `"envdoctor"` block in `package.json`:

```json
{
  "envFile": ".env.local",
  "exampleFile": ".env.example",
  "ignoreKeys": ["VERCEL_URL", "NEXT_RUNTIME"],
  "ignorePaths": ["fixtures", "e2e"],
  "strict": false,
  "checkUnused": true
}
```

## GitHub Actions CI Integration

```yaml
name: Env Audit
on: [push, pull_request]

jobs:
  env-doctor:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx env-doctor scan --format github --strict
```

## Security Guarantees

- **Zero secret echoing**: Secret detection and `init` generation always redact values (`abcd****yz` or `[REDACTED]`) and never print raw secrets.
- **Root path containment**: Configured `--env` and `--example` paths are validated to remain inside `--root`, rejecting traversal (`../`).
- **Symlink-safe walking**: The codebase scanner ignores symbolic links and dependency/build directories.
- **No shell interpolation**: Git tracking checks invoke `git` via `execFileSync` with a fixed argument array.

## License

[MIT](./LICENSE)
