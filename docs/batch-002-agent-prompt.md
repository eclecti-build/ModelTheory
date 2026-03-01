# Batch 002 Coordinator

You are executing the Batch 002 prompt ablation study for Model Theory. Read `docs/batch-002-execution.md` for the full experiment spec, then execute it.

## Commands

Generate all 5 manifests, then run each sequentially. Do NOT overlap runs.

```bash
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition A
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition B
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition C
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition D
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition E
```

Run each batch one at a time (CLAUDE.md is hidden during runs, can't overlap):

```bash
node scripts/batch.mjs run --batch <batchId> --concurrency 5 --timeout 10
```

Use `--timeout 20` for condition E (agents must build, critique, and rebuild).

After each batch: `node scripts/batch.mjs retry --batch <batchId> --concurrency 5`

Final check: `node scripts/batch.mjs status && npm run build`

The pipeline handles CLAUDE.md isolation, preamble generation, agent spawning, file audits, registry merge, and build validation automatically.
