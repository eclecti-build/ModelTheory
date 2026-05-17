# Security Policy

## Supported Surface

The supported public surface is:

- The Next.js application in `src/**`
- Static generated exhibits served from `public/exhibits/**`
- Dataset and research artifacts in `dataset/**`, `paper/**`, and `docs/**`
- Batch, audit, packaging, and analysis tooling in `scripts/**`

Generated exhibits are treated as untrusted research artifacts. Gallery embeds use iframe sandboxing, and direct exhibit URLs receive a CSP sandbox header.

## Reporting

Please report security issues privately to `sean@eclecti-build.com`.

Include:

- A short description of the issue
- Affected path, URL, script, or artifact
- Reproduction steps
- Whether the issue requires direct exhibit access, gallery embedding, local batch execution, or dataset consumption

## Release Checks

Before a public release, run:

```bash
npm ci
npm run lint
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

Also verify:

- No `.env*`, local databases, raw logs, or local agent settings are committed.
- Generated paper build artifacts are not committed as source.
- License scope is current in `LICENSES.md`.
- Any separately archived logs or manifests have stable URLs and checksums.
