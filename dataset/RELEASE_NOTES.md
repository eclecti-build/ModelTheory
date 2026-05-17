# Model Theory Dataset Release Notes

## v1.2.0 (2026-04-20)

### Added

- **Batch 003 integration**: 352 published exhibits from the sterile replication batch (3 models x 2 conditions x 60/cell, 7 failures, 1 audit-rejected). `exhibits.json` now contains 1,516 total records (up from 1,164).
- **`statistics_batch003.json`**: Formal statistical tests for Batch 003 (N=353 generated). Covers model x Canvas 2D, condition x Canvas 2D (pooled and stratified), dark-background convergence, and title entropy.
- **`provenance/batch-003-summary.md`**: Audit trail for Batch 003.
- **Dataset card (`README.md`)**: Rewritten to cover all three batches, updated schema description, and the `batch-003` grouping.

### Counts

- Packaged records: `1,516`
- Formal batch corpus: `1,490` (388 + 750 + 352)
- Pre-batch and pilot records: `26` (18 original + 8 mixed)

## v1.1.0 (2026-04-04)

### Added

- **Prompt templates** (`dataset/prompts/`): Exact prompt text for all 5 Batch 002 conditions (A-E), reconstructed from `scripts/batch-lib.mjs`. Each file includes YAML frontmatter, the full prompt text with `{{placeholder}}` variable substitutions, and notes on technology list shuffling behavior.
- **Provenance package** (`dataset/provenance/`): Four files documenting the full traceability chain from dataset records to source materials, including per-batch summaries with verified manifest counts and audit statistics, and a comprehensive known-limitations document.
- **Dataset card enhancements** (`dataset/README.md`): Added "Provenance" section with audit trail quality comparison, cross-reference to known limitations doc, and arXiv paper placeholder.

### Files added

- `dataset/prompts/condition-a-control.md`
- `dataset/prompts/condition-b-stripped.md`
- `dataset/prompts/condition-c-anti-default.md`
- `dataset/prompts/condition-d-expanded-awareness.md`
- `dataset/prompts/condition-e-forced-iteration.md`
- `dataset/provenance/README.md`
- `dataset/provenance/batch-001-summary.md`
- `dataset/provenance/batch-002-summary.md`
- `dataset/provenance/known-limitations.md`

---

## Current scope clarification

As of v1.2.0, the packaged dataset in this repository contains `1,516` total records.

The current formal public corpus reported in the paper uses `1,490` exhibits:

- Batch 001: `388`
- Batch 002: `750`
- Batch 003: `352` published exhibits

The difference comes from `26` additional records that are included for completeness:

- `18` pre-batch original exhibits
- `8` pilot-run exhibits labeled `mixed`

One additional Batch 003 exhibit was generated and included in Batch 003 statistical tests (`N=353`) but audit-rejected for self-contamination and excluded from `exhibits.json`.

Historical v1.1 documentation used `1,164` total records and `1,138` formal exhibits before Batch 003 was added. Those counts should now be treated as version-specific history, not the current release scope.

## Packaging notes

The `dataset/` directory currently includes:

- `README.md`
- `exhibits.json`
- `statistics_canonical.json` (Batch 001 and Batch 002 statistical tests, N=1,138)
- `statistics_batch003.json` (Batch 003 statistical tests, N=353 generated)
- `statistics.json` (legacy Batch 001 stats, N=407, historical artifact)
- `conditions.json`

## Licensing

The repository code (scripts, web app, pipeline) is MIT licensed. The dataset on Hugging Face is released under CC-BY-4.0.

## Provenance and reproducibility

The repository contains supporting provenance material outside `dataset/`:

- batch manifests in `.batch/` (includes prompt hashes, condition assignments, audit results)
- analysis scripts in `scripts/`
- the main paper and audit notes in `docs/arxiv/`

Agent execution logs (~239 MB) are intended to be archived separately on Zenodo or an equivalent long-term archive before formal release. Each batch manifest item includes a `logFile` path and `preambleHash` for traceability.
