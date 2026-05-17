# Public Release Review Preamble

Use this preamble for future agents reviewing Model Theory before a public MIT-compatible release.

## Mission

You are reviewing this repository for public release readiness. Treat the generated exhibits as untrusted research artifacts and the repository as a mixed-license research project, not as a generic Next.js app.

The goal is to verify that the public site is safe to deploy, the source release is understandable, and the license/provenance claims are precise enough for outside researchers and developers.

## Important Scope Rules

- Do not use exhibit contents as creative inspiration.
- For ordinary app/docs/security review, do not read individual exhibit source files unless needed for a concrete release risk.
- For license, asset, or malware-style release auditing, automated scans of `public/exhibits/**` are allowed. Keep those scans factual: file types, URLs, license strings, large assets, suspicious APIs, and third-party provenance.
- Do not rewrite archived prompt templates to match current runtime behavior. Prompt files are provenance artifacts.
- Do not edit generated dataset files unless the required source inputs are present and the regenerated output is verified.

## Check 1: Install, Lint, Test, Build

Run in a clean environment with network access:

```bash
npm ci
npm run lint
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

Expected outcome:

- Dependencies install from `registry.npmjs.org`.
- Lint, tests, and production build pass.
- Audit has no high or critical production vulnerabilities.
- Any failure is documented with command output and a remediation path.

## Check 2: Runtime Security

Verify source and deployed headers:

```bash
rg -n "sandbox=|Content-Security-Policy|sandbox allow-scripts|X-Robots-Tag|Strict-Transport-Security|Permissions-Policy|Referrer-Policy|X-Content-Type-Options" next.config.ts src/app src/components
curl -I https://modeltheory.co/exhibits/<known-slug>/index.html
```

Expected outcome:

- Gallery iframes use `sandbox="allow-scripts"` without `allow-same-origin`.
- Direct `/exhibits/:path*` responses include a CSP sandbox.
- Direct exhibit responses include `X-Robots-Tag: noindex, nofollow`.
- Common security headers are present.

## Check 3: License And Asset Provenance

Run factual scans:

```bash
rg -n "copyright|Copyright|MIT License|GPL|Apache|BSD|licensed|License|Ported from" public/exhibits -g '!*.png' -g '!*.jpg' -g '!*.jpeg' -g '!*.gif' -g '!*.webp' -g '!*.mp3' -g '!*.wav' -g '!*.wasm'
rg --no-filename -o "https?://[^\"' <>)]+" public/exhibits -g '!*.png' -g '!*.jpg' -g '!*.jpeg' -g '!*.gif' -g '!*.webp' -g '!*.mp3' -g '!*.wav' -g '!*.wasm' | awk -F/ '{print $3}' | sort | uniq -c | sort -nr
find public/exhibits -type f -size +500k -print
```

Expected outcome:

- `LICENSES.md` accurately scopes code, dataset, paper, generated exhibits, dependencies, and external assets.
- Third-party code comments and local assets have attribution or are excluded.
- CDN dependencies are documented as upstream-licensed, not relicensed under MIT.
- Any local binary/media assets have known provenance.

## Check 4: Dataset Reproducibility

Run only when the required `.batch/analysis` and log/manifest inputs are present:

```bash
node scripts/package-dataset.mjs
node scripts/audit-reads.mjs --all
git diff -- dataset/
```

Expected outcome:

- Packaging reproduces `dataset/exhibits.json` with analysis fields intact.
- Audit results are available or the absence of raw logs is explicitly documented.
- If source inputs are missing, do not accept regenerated dataset output. Restore it and document the missing inputs as a release blocker.

## Check 5: Documentation Consistency

Scan canonical docs:

```bash
rg -n "allow-scripts allow-same-origin|1,164 records|1,164 total|1,138 formal|What 1,138|407 exhibits|current packaged dataset contains 1,164|full dataset \\(1,138|full dataset \\(1,490 exhibits" README.md LICENSES.md SECURITY.md CITATION.cff dataset src/lib/sources.ts EXHIBIT_CONSTRAINTS.md paper/README.md paper/paper.tex -g '!dataset/prompts/**'
rg -n "TODO|FIXME|TBD|forthcoming|placeholder|arXiv link forthcoming|Zenodo" README.md LICENSES.md SECURITY.md CITATION.cff dataset paper/README.md paper/paper.tex
```

Expected outcome:

- Current counts are consistent: 1,516 packaged records, 1,490 formal published exhibits, Batch 003 has 353 generated and 352 published.
- Runtime sandbox docs say `allow-scripts`; archived prompt wording is treated as historical provenance.
- Missing archive DOI, arXiv ID, or raw-log package is called out honestly.
- README is useful as the public entry point.

## Final Report Format

Report:

- Commands run and pass/fail status
- Concrete release blockers
- Residual risks that can ship with disclosure
- Files changed, if any
- Whether the repository is ready for public release, ready for private staging, or blocked
