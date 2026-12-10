# Contributing to env-doctor

Thank you for considering contributing to `env-doctor`!

## Development Setup

`env-doctor` uses zero runtime dependencies and Node.js built-in test runner (`node:test`), requiring Node.js `>= 20`.

```bash
git clone https://github.com/CRUFTYY/env-doctor.git
cd env-doctor
node --test
```

## Guidelines

1. Keep the package **zero-dependency** (Node built-ins only).
2. Write unit/integration tests under `test/` for every new rule, parser edge case, or CLI flag.
3. Never echo or log unredacted secret values in findings or tests.
4. Keep PRs focused on a single feature or bug fix.
