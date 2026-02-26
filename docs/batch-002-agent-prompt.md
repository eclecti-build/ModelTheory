# Batch 002 Implementation Task

You are implementing the Batch 002 prompt ablation experiment for Model Theory (modeltheory.co). A previous session designed the full experiment. Your job is to execute the implementation, run tests, and verify everything works.

## What to do

Read `docs/batch-002-execution.md` for the complete specification. It contains every code change in detail.

Execute the implementation checklist in order:

1. **Clean up**: Delete all `.json` files in `.batch/pending/` (leftover test artifacts)

2. **Modify `scripts/batch-lib.mjs`**:
   - Add `VALID_CONDITIONS` and `CONDITION_LABELS` exports
   - Extend `buildPreamble(item)` to read `item.condition` and inject condition-specific blocks (anti-default for C, expanded tech for D, forced iteration for E). Condition B is the default and produces the current output unchanged.
   - Extend `buildRegistryBlock(data)` to output `condition` field
   - Extend `mergeRegistryEntries()` to pass `condition` through from options

3. **Modify `scripts/batch.mjs`**:
   - Import `VALID_CONDITIONS` from batch-lib
   - Add `--condition <B|C|D|E>` flag to `cmdGenerate()`, default B
   - Store condition per manifest item and in `manifest.config`
   - Encode condition in batchId: `b002<condition>-<modelTag>-<count>-<date>-<hex>`
   - Pass condition through in the merge call in `cmdRun()`
   - Update help text

4. **Modify `src/lib/exhibits.ts`**: Add `condition?: string` to the `Exhibit` interface

5. **Fix `AGENT_PROMPT_PREAMBLE.md`**: Change "Read `CLAUDE.md`" to "Read `EXHIBIT_CONSTRAINTS.md`"

6. **Add tests in `scripts/__tests__/batch.test.mjs`**: ~12 tests covering each condition's preamble output, default behavior, preamble hash differentiation, and condition field in registry blocks

7. **Verify**: `npm test`, `npm run build`, `npm run lint` must all pass

## Important constraints

- Read the existing code before modifying. Understand the current `buildPreamble()` structure before adding condition logic.
- Do NOT rewrite `buildPreamble()` from scratch. Extend it surgically.
- Condition B must produce output identical to the current function (backward compat).
- The `preambleHash()` function already captures condition differences naturally since it hashes the full preamble text.
- The audit system (`classifyRead`, `auditAgentLog`) needs no changes. Conditions don't affect file access classification.
- After tests pass, do NOT generate manifests or run batches. That's a separate step the maintainer will do.

## Key files to read first

- `docs/batch-002-execution.md` (full spec)
- `scripts/batch-lib.mjs` (core library, ~525 lines)
- `scripts/batch.mjs` (CLI entry point, ~690 lines)
- `scripts/__tests__/batch.test.mjs` (existing tests, ~445 lines)
- `src/lib/exhibits.ts` (type definitions, first ~60 lines only)
