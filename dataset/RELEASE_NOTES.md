# Model Theory Dataset Release Notes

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

## Scope clarification

The packaged dataset in this repository contains `1,164` total records.

That total is larger than the `1,138` exhibits used in the main paper analyses.

The difference comes from `26` additional records that are included for completeness:

- `18` pre-batch original exhibits
- `8` pilot-run exhibits labeled `mixed`

## Canonical formal analysis corpus

The formal study reported in the paper uses `1,138` exhibits:

- Batch 001: `388`
- Batch 002: `750`

When a doc, table, or release note refers to the paper's main dataset, it should use `1,138`.

When a doc refers to the full packaged repository dataset, it should use `1,164`.

## Packaging notes

The `dataset/` directory currently includes:

- `README.md`
- `exhibits.json`
- `statistics_canonical.json` (formal corpus statistical tests, N=1,138)
- `statistics.json` (legacy Batch 001 stats, N=407, historical artifact)
- `conditions.json`

## Licensing

The repository code (scripts, web app, pipeline) is MIT licensed. The dataset on Hugging Face is released under CC-BY-4.0.

## Provenance and reproducibility

The repository contains supporting provenance material outside `dataset/`:

- batch manifests in `.batch/` (includes prompt hashes, condition assignments, audit results)
- analysis scripts in `scripts/`
- the main paper and audit notes in `docs/arxiv/`

Agent execution logs (~239 MB) are archived separately on Zenodo. Each batch manifest item includes a `logFile` path and `preambleHash` for traceability.
