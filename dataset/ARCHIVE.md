# Model Theory Agent Log Archive

The packaged dataset in this repository (`dataset/exhibits.json` and related files) contains
1,516 records. It does not include the raw agent execution logs because they are large (~239 MB).
The logs live in a separate versioned archive described here.

---

## What the archive contains

The log archive (`model-theory-logs-v<version>.tar.gz`) bundles:

| Path | Contents |
|---|---|
| `.batch/logs/<batchId>/<slug>.log` | Raw NDJSON agent logs. One file per exhibit. Each line is a Cursor Agent tool-call record with timestamps, tool type, arguments, and results. |
| `.batch/*.json` | Batch manifest files. Each item records `slug`, `model`, `condition`, `preambleHash`, `logFile` path, and inline `audit` results. |
| `.batch/preambles/<slug>.md` | Saved agent preamble files. Used to verify `preambleHash` values in manifests. Present for Batch 002 and Batch 003. |
| `.batch/audit/<batchId>/<slug>.json` | Batch 001 legacy per-exhibit audit JSON files (Batch 002 and 003 audits are inline in the manifests). |

The formal corpus covers 1,490 exhibits across three batches:

- Batch 001: 388 baseline exhibits
- Batch 002: 750 prompt-ablation exhibits (conditions A-E)
- Batch 003: 352 sterile-replication exhibits (1 exhibit generated but audit-rejected and excluded)

---

## Directory layout inside the tarball

```
.batch/
  logs/
    <batchId>/
      <slug>.log          # NDJSON, one tool-call record per line
  <batchId>.json          # Batch manifest (top-level JSON files)
  preambles/
    <slug>.md             # Saved agent preamble (Batch 002, Batch 003)
  audit/
    <batchId>/
      <slug>.json         # Batch 001 legacy audit files
```

Paths inside the tarball are relative to the repository root, matching the paths
recorded in `logFile` fields within the manifests.

---

## How to regenerate the archive

Run this on the machine where `.batch/logs/` is present:

```bash
node scripts/archive-logs.mjs
```

Options:

```
--out <dir>        Output directory (default: dist/archive/)
--version <ver>    Version string (default: read from package.json)
--dry-run          List what would be included without writing anything
```

Examples:

```bash
# Dry run: see what would be packaged
node scripts/archive-logs.mjs --dry-run

# Write to a specific directory
node scripts/archive-logs.mjs --out /Volumes/External/model-theory-archive
```

The script requires `.batch/logs/` to exist or it fails with a clear error. It is
idempotent: running it again overwrites the previous tarball in the output directory.

Output:

```
dist/archive/
  model-theory-logs-v<version>.tar.gz
  model-theory-logs-v<version>.tar.gz.sha256
  SHA256SUMS
```

`model-theory-logs-v<version>.tar.gz.sha256` is the sha256 of the tarball, for
verifying the downloaded archive. `SHA256SUMS` is a per-file manifest, for
verifying individual log files after extraction. They are separate because the
two checks need different working directories.

---

## Verifying checksums

After downloading, verify the tarball from the directory that holds it:

```bash
# macOS
shasum -a 256 -c model-theory-logs-v<version>.tar.gz.sha256

# Linux
sha256sum -c model-theory-logs-v<version>.tar.gz.sha256
```

To verify individual log files, extract the tarball, then run this from the
extraction root (the `SHA256SUMS` paths are repo-root-relative, matching the
layout inside the tarball):

```bash
shasum -a 256 -c SHA256SUMS     # macOS
sha256sum -c SHA256SUMS         # Linux
```

---

## Tracing a record to its log

1. Find the record in `dataset/exhibits.json` by `slug`.
2. Look up the `batchId` field to identify the manifest file (`.batch/<batchId>.json`).
3. Find the manifest item with the matching `slug`. The item contains `logFile` (relative
   path to the log) and `preambleHash` (SHA-256 of the agent preamble).
4. Verify the preamble: hash `.batch/preambles/<slug>.md` and compare to `preambleHash`.
5. The agent log at `logFile` can be re-audited with `auditAgentLog()` in
   `scripts/batch-lib.mjs`.

Full tracing documentation is in `dataset/provenance/README.md`.

---

## Citation / location

| Field | Value |
|---|---|
| DOI | `__ZENODO_DOI__` |
| Archive URL | `__ZENODO_URL__` |
| Tarball SHA-256 | `__TARBALL_SHA256__` |
| Archive version | `__ARCHIVE_VERSION__` |

---

## Maintainer runbook

Steps to run after the logs are finalized and the dataset version is cut:

1. On the machine where `.batch/logs/` lives, run the archive script:

   ```bash
   node scripts/archive-logs.mjs --out /path/to/staging
   ```

   Confirm the printed file count, total size, and tarball SHA-256.

2. Create a new Zenodo deposit (or a new version of the existing record):
   - Title: "Model Theory Agent Execution Logs vX.Y.Z"
   - License: CC BY 4.0 (consistent with `dataset/`)
   - Related identifier: link to the GitHub repository and Hugging Face dataset

3. Upload `model-theory-logs-vX.Y.Z.tar.gz`, `model-theory-logs-vX.Y.Z.tar.gz.sha256`,
   and `SHA256SUMS` to the Zenodo deposit. Publish the deposit and copy the DOI and
   archive URL.

4. Fill the four placeholders listed in `dataset/ARCHIVE_PATCH_TODO.md`:
   - Replace `__ZENODO_DOI__` with the real DOI (e.g., `10.5281/zenodo.XXXXXXX`)
   - Replace `__ZENODO_URL__` with the full URL
   - Replace `__TARBALL_SHA256__` with the hex digest from `model-theory-logs-vX.Y.Z.tar.gz.sha256` (the script also prints it as "Tarball SHA")
   - Replace `__ARCHIVE_VERSION__` with the version string (e.g., `0.1.0`)

5. Apply the corresponding text edits described in `dataset/ARCHIVE_PATCH_TODO.md` to
   the four reference files (`dataset/RELEASE_NOTES.md`, `dataset/provenance/README.md`,
   `LICENSES.md`, `SECURITY.md`).

6. Commit all changes with a message like:
   `Link Zenodo log archive (vX.Y.Z, DOI 10.5281/zenodo.XXXXXXX)`
