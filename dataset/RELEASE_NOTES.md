# Model Theory Dataset Release Notes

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
