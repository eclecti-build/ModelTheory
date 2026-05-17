# Known Limitations

This document provides an honest accounting of all known confounds, methodological limitations, and caveats in the Model Theory dataset. Researchers using this data should consider these factors when interpreting results.

## 1. CLAUDE.md Confound (Batch 001 Only)

**Severity:** Moderate. Affects background color convergence. Does not affect technology choice, title repetition, or thematic patterns.

During Batch 001, the file `CLAUDE.md` was present in the project root and accessible to agents. This file contained the gallery's design system specification, including hex color values (`#050510`, `#0a0a15`), font names (Geist Sans, Geist Mono), and the phrase "dark, minimal, gallery/museum aesthetic."

354 of 388 agents (91.2%) read this file. Background color convergence on near-black values in Batch 001 (~96% dark backgrounds) is partially attributable to this exposure. However, technology monoculture (78.9% Canvas 2D), title repetition (16x "Erosion" from Claude), and thematic attractors are not explained by `CLAUDE.md`, since none of that content appears in the file.

**Mitigation in Batch 002:** The file was temporarily renamed to `.CLAUDE.md.batch-backup` during execution and restored afterward. Post-run audit confirmed zero agents read `CLAUDE.md` in Batch 002.

## 2. Cursor Agent CLI as Toolchain Confound

**Severity:** Low to moderate. Affects all batch exhibits equally.

All batch exhibits (Batch 001 and Batch 002) were created through the Cursor Agent CLI in headless mode. This means:

- All models ran through the same tool-calling interface
- All models had access to the same file-system tools (read, write, edit, glob)
- Shell commands were non-functional (the `--print` mode bug), limiting models to file operations only
- The Cursor Agent's system prompt and tool definitions may influence model behavior

The 18 pre-batch originals were created in interactive multi-turn sessions (Cursor or Claude Code), providing a partial comparison point. They are categorically more complex than batch exhibits, suggesting the headless single-pass constraint is a significant factor.

This confound is inherent to the experimental design. There is no clean way to separate "what the model would build" from "what the model builds through this specific toolchain."

## 3. Regex-Based Metric Extraction

**Severity:** Low. Affects technology flags and interaction pattern flags.

All analysis metrics (technology detection, interaction patterns, color extraction, LOC counts) are computed via regex matching on raw source code using `scripts/analyze-exhibit.mjs`. This approach is:

- **Reproducible:** deterministic, no human judgment involved
- **Auditable:** the analysis script and all per-exhibit JSON outputs are published

But it has known failure modes:

- **False positives:** code in comments, strings, or unused branches may trigger detection
- **False negatives:** dynamically generated API calls (e.g., `window['getContext']('2d')`) may be missed
- **No semantic understanding:** the regex cannot distinguish "uses Canvas 2D for the main visualization" from "uses Canvas 2D for a tiny helper function"

The full corpus has not been manually validated. Spot checks during development found the regex patterns to be reliable for the most common cases (Canvas 2D context creation, WebGL context creation, SVG element creation).

## 4. Self-Reported Session Metrics

**Severity:** Low. Affects `turns` and `contextUtilization` fields.

The `creation.turns` and `creation.contextUtilization` fields are self-reported by agents as part of their pending JSON output. They are not externally verified. Known issues:

- Turn counts sometimes include reads/verification steps, sometimes only creative steps
- Context utilization is a rough estimate; agents have no precise way to measure their own usage
- Some agents report implausible values (e.g., 100% utilization for a simple exhibit)

These fields should be treated as approximate indicators, not precise measurements. The `startedAt`/`completedAt` timestamps in manifests provide externally verifiable timing data.

## 5. Incomplete Model Coverage in Batch 002

**Severity:** Moderate for cross-model generalizability.

Batch 002 tested 3 of the original 5 model families: Claude (Opus 4.6), GPT (5.2), and Gemini (3 Pro). Kimi (K2.5) and Grok (3) were excluded due to:

- Pipeline constraints (lower completion rates, more errors)
- Lower output quality in Batch 001 (Grok produced DOM/CSS-only exhibits, minimal code)

Conclusions about prompt-condition effects on creative output apply only to Claude, GPT, and Gemini. The baseline behavior of Kimi and Grok is documented in Batch 001 data but was not tested under the five prompt conditions.

## 6. Single-Turn Constraint

**Severity:** Moderate. Batch results represent default behavior under constraint, not maximum capability.

Batch agents ran in headless mode with a single agentic session. Median turn count was 4-8 across models. This means:

- Agents could not iterate across sessions
- Agents could not receive feedback from viewing their own output in a browser
- The "forced iteration" in Condition E happens within the same session, not across sessions

Pre-batch originals built in multi-turn interactive sessions are categorically more ambitious and complex. The batch pipeline measures default creative disposition under constrained conditions, not the upper bound of what these models can produce.

## 7. Condition D Implementation Note

**Severity:** Informational.

Condition D (Expanded Awareness) presents expanded per-technology descriptions (e.g., "Canvas 2D: Fast pixel manipulation, particle systems, procedural textures, generative patterns"). The technology+description pairs are shuffled together using a separate Fisher-Yates shuffle call.

The descriptions were authored by the study designer, not derived from model-generated text. The choice of which creative strengths to highlight for each technology may introduce a framing bias. For example, listing "particle systems" as a strength of Canvas 2D may reinforce the default rather than discourage it.

## 8. Meta-Circularity

**Severity:** Low, mitigated by quantitative methods.

Claude Opus 4.6 was used to:

- Build the gallery shell
- Run the analysis pipeline
- Draft the findings document
- Participate as a subject in both batches

This meta-circularity is mitigated by the use of quantitative, reproducible metrics (regex-based detection, LOC counting, color extraction, statistical tests) rather than subjective evaluation. All raw data and analysis scripts are published for independent verification. The statistical tests use standard implementations with documented parameters.

## 9. Temporal Clustering

**Severity:** Low.

All Batch 001 exhibits were created on 2026-02-25. All Batch 002 exhibits were created on 2026-02-28. Model behavior may differ across API versions, load conditions, or temporal factors. The dataset captures behavior at two specific points in time and should not be assumed to generalize to other dates or model versions.

## 10. Technology List Shuffling Is Not Seeded

**Severity:** Low. Affects exact reproducibility of individual preambles.

The Fisher-Yates shuffle used for technology list randomization uses `Math.random()` without a seed. Individual preamble orderings are not exactly reproducible from the code alone. However:

- Every preamble's SHA-256 hash is recorded in the manifest (`preambleHash`)
- The full preamble text is saved in `.batch/preambles/<slug>.md`
- The set of technologies is always identical; only the order varies

This is a reproducibility limitation for the prompt generation step, not for the data itself.

## 11. Sandbox Wording Drift in Archived Prompts

**Severity:** Low for analysis, moderate for methods documentation clarity.

Some archived prompt templates describe the iframe sandbox as `sandbox="allow-scripts allow-same-origin"`. The production gallery runtime uses `sandbox="allow-scripts"`, and direct `/exhibits/` URLs are additionally protected by a response-level CSP sandbox. The prompt files are preserved verbatim as provenance artifacts and should not be rewritten after the fact.

This wording drift does not affect the measured source-code metrics, but it matters when describing the execution environment. Current public documentation should state the runtime policy as `allow-scripts` without `allow-same-origin`, while provenance docs should preserve the historical prompt text.
