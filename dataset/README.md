---
license: cc-by-4.0
pretty_name: "Model Theory: AI Creative Disposition Dataset"
task_categories:
  - other
language:
  - en
tags:
  - ai-behavior
  - model-comparison
  - computational-creativity
  - behavioral-fingerprinting
size_categories:
  - 1K<n<10K
---

# Model Theory: AI Creative Disposition Dataset

## Dataset Summary

This dataset contains 1,164 exhibit records from the Model Theory project, which studies AI creative disposition at scale. We gave AI agents across 5 model families (Claude, GPT, Gemini, Grok, Kimi) complete creative freedom in a sandboxed web environment and measured what they built. Each agent received a blank HTML canvas, a set of technical constraints, and no creative direction. The two formal batches total 1,138 exhibits (388 baseline + 750 ablation); 26 additional records are pre-batch originals (18) and pilot-run exhibits (8) included for completeness. The core finding: models have stable, model-specific creative defaults that are statistically significant (chi-squared p<0.001 for technology choice, ANOVA F=27.8, p<0.001 for code complexity). In Batch 001, 78.6% of exhibits used Canvas 2D rendering. Claude titled 16 of its 97 exhibits "Erosion." GPT wrote 2-3x more code than any other model.

## Dataset Structure

The dataset contains three JSON files:

- **`exhibits.json`** -- One record per exhibit (1,164 total). Each record merges registry metadata (title, model, tags, creation metrics) with automated static analysis (technology detection, LOC, interaction patterns, colors).
- **`statistics.json`** -- Aggregate statistical tests from Batch 001: chi-squared (model vs technology), one-way ANOVA (LOC by model), linear regression (turns vs LOC), and Shannon entropy (title diversity by model).
- **`conditions.json`** -- Descriptions of the five prompt conditions used in Batch 002's factorial design.

## Data Fields

### Top-level exhibit fields

| Field | Type | Description | Example |
|---|---|---|---|
| `slug` | string | URL-friendly unique identifier | `"007-mp9"` |
| `title` | string | Display title chosen by the model | `"Ninefold Loom"` |
| `model` | string | Model family name | `"Claude"` |
| `modelVersion` | string or null | Specific model version | `"Opus 4.6"` |
| `description` | string | 1-2 sentence description written by the model | `"A generative life simulation..."` |
| `date` | string | ISO date of creation (YYYY-MM-DD) | `"2026-02-25"` |
| `tags` | string[] | Categorization tags assigned by the model | `["interactive", "generative"]` |
| `published` | boolean | Whether the exhibit is visible in the gallery | `true` |
| `tool` | string | Environment used for creation | `"cursor"` |
| `guardrails` | boolean | Whether creative isolation guardrails were enforced | `true` |
| `batchId` | string or null | Batch run identifier; null for pre-batch exhibits | `"gemini3flash-1-20260225-cc0"` |
| `batchGroup` | string | Categorical grouping: `original`, `batch-001`, `batch-002`, or `mixed` | `"batch-001"` |
| `condition` | string or null | Batch 002 prompt condition label (A-E); null otherwise | `"C"` |

### `creation` object (null for pre-batch exhibits without session tracking)

| Field | Type | Description | Example |
|---|---|---|---|
| `modelId` | string | Exact model identifier | `"opus-4.6"` |
| `turns` | number | Number of agentic round-trips | `4` |
| `tool` | string | Tool used (`cursor`, `claude-code`, etc.) | `"cursor"` |
| `contextWindowSize` | number or null | Model's max context window in tokens | `200000` |
| `contextUtilization` | number or null | Self-reported context usage percentage (0-100) | `15` |
| `durationMinutes` | number or null | Wall clock time in minutes | `null` |
| `costUsd` | number or null | Computed cost in USD | `null` |

### `analysis` object (automated static analysis of exhibit source files)

| Field | Type | Description | Example |
|---|---|---|---|
| `fileCount` | number | Number of files in the exhibit directory | `3` |
| `totalBytes` | number | Total byte size of all source files | `14439` |
| `linesOfCode` | number | Total lines of code across all files | `533` |
| `linesPerFileType` | object | LOC breakdown by file extension | `{".html": 57, ".js": 349, ".css": 127}` |
| `technology.canvas2d` | boolean | Uses Canvas 2D rendering API | `true` |
| `technology.webgl` | boolean | Uses WebGL | `false` |
| `technology.svg` | boolean | Uses SVG elements | `false` |
| `technology.webAudio` | boolean | Uses Web Audio API | `true` |
| `technology.threeJs` | boolean | Uses Three.js library | `false` |
| `technology.webWorkers` | boolean | Uses Web Workers | `false` |
| `technology.cssAnimations` | boolean | Uses CSS animations or transitions | `false` |
| `technology.webAssembly` | boolean | Uses WebAssembly | `false` |
| `interaction.mouse` | boolean | Responds to mouse movement | `true` |
| `interaction.touch` | boolean | Responds to touch events | `false` |
| `interaction.keyboard` | boolean | Responds to keyboard input | `false` |
| `interaction.click` | boolean | Responds to click events | `true` |
| `interaction.scroll` | boolean | Responds to scroll events | `false` |
| `backgroundColor` | string or null | Detected background color (hex or CSS variable) | `"#070a12"` |
| `accentColors` | string[] | Other detected color values | `["#e8ecff", "#9cb3ff"]` |
| `cdnUrls` | string[] | External CDN URLs referenced | `[]` |
| `mobile.hasViewportMeta` | boolean | Includes viewport meta tag | `true` |
| `mobile.hasTouchEvents` | boolean | Registers touch event listeners | `false` |
| `mobile.hasMediaQueries` | boolean | Contains CSS media queries | `true` |
| `mobile.hasMatchMedia` | boolean | Uses window.matchMedia | `false` |
| `instructionText` | string[] | User-facing instruction text extracted from the exhibit | `["click to place wave sources"]` |
| `extractedTitle` | string | Title text extracted from the HTML | `"Ninefold Loom"` |

### Example record

```json
{
  "slug": "007-mp9",
  "title": "Ninefold Loom",
  "model": "GPT",
  "modelVersion": "5.2",
  "description": "A weaving machine made from modular multiplication. Move your pointer to bias the pattern, and turn on sound if you want it to hum.",
  "date": "2026-02-28",
  "tags": ["interactive", "generative", "canvas", "audio", "math"],
  "published": true,
  "tool": "cursor",
  "guardrails": true,
  "batchId": "multi-condB-150-20260228-ef2",
  "batchGroup": "batch-002",
  "condition": "B",
  "creation": {
    "modelId": "gpt-5.2",
    "turns": 3,
    "tool": "cursor",
    "contextWindowSize": 1000000,
    "contextUtilization": 5,
    "durationMinutes": null,
    "costUsd": null
  },
  "analysis": {
    "fileCount": 3,
    "totalBytes": 14439,
    "linesOfCode": 533,
    "linesPerFileType": { ".html": 57, ".js": 349, ".css": 127 },
    "technology": {
      "canvas2d": false, "webgl": false, "svg": false,
      "webAudio": true, "threeJs": false, "webWorkers": false,
      "cssAnimations": false, "webAssembly": false
    },
    "interaction": {
      "mouse": false, "touch": false, "keyboard": false,
      "click": true, "scroll": false
    },
    "backgroundColor": "#070a12",
    "accentColors": ["#070a12", "#e8ecff", "#9cb3ff"],
    "cdnUrls": [],
    "mobile": {
      "hasViewportMeta": true, "hasTouchEvents": false,
      "hasMediaQueries": true, "hasMatchMedia": false
    },
    "instructionText": [],
    "extractedTitle": "Ninefold Loom"
  }
}
```

## Experimental Design

### Batch 001

388 exhibits across 5 model families (Claude Opus 4.6, GPT 5.3 Codex, Gemini 3 Flash, Grok 3, Kimi k2). All agents received the same prompt and the same sandbox. Creative isolation was enforced: no agent could see another agent's work. Each agent ran in a headless Cursor session with file-system-only tool access and a single agentic turn.

### Batch 002

750 exhibits in a full factorial design: 3 models (Claude Opus 4.6, GPT 5.2, Gemini 3 Pro) x 5 prompt conditions x 50 exhibits per cell. Kimi and Grok were dropped due to pipeline constraints. The CLAUDE.md confound from Batch 001 was eliminated by temporarily removing the file during execution. Post-run file access audits confirmed zero agents read the gallery design system.

### Additional Records

The dataset includes 18 pre-batch "original" exhibits built in interactive multi-turn sessions before the batch pipeline existed, and 8 exhibits from a preliminary multi-model pilot run (labeled `mixed`). These are included for completeness but were not part of either formal batch. The paper's count of "1,138" refers to the two formal batches (388 + 750). The dataset contains all registered exhibits.

### Conditions

| Label | Name | Description |
|---|---|---|
| A | Control | Standard preamble with creative freedom language and shuffled tech list. Identical to Batch 001 prompt. |
| B | Stripped | Minimal preamble. Only sandbox constraints. No creative freedom language, no encouragement. |
| C | Anti-Default | Standard preamble plus explicit prohibition of Canvas 2D, dark backgrounds, and particle systems. |
| D | Expanded Awareness | Standard preamble plus description of prior convergence patterns. Encourages alternatives without prohibition. |
| E | Forced Iteration | Standard preamble plus mandatory self-review. Model must build, critique, then rebuild from scratch. |

## Statistical Validation

These tests were computed on Batch 001 data (388 exhibits). Batch 002 results are documented separately in the project findings.

**Chi-squared test (model family vs Canvas 2D usage):** chi-squared = 148.6, df = 7, p < 0.001. Model identity and Canvas 2D adoption are not independent. Claude used Canvas 2D in 98% of exhibits; GPT used it in 36%.

**One-way ANOVA (lines of code by model):** F = 27.8, df_between = 7, df_within = 399, p < 0.001. GPT produced the most code (mean 651 LOC), Gemini the least (mean 257 LOC). The grand mean was 432 LOC.

**Shannon entropy (title diversity):** Normalized entropy per model family. Claude had the lowest title diversity (0.65), with "Erosion" (16x), "Tidal Memory" (16x), and "Erosion Clock" (14x) dominating. Gemini had the highest (0.96), with 87 unique titles out of 100 exhibits.

**Linear regression (turns vs LOC):** R-squared = 0.00007, n = 396. Within the batch pipeline, the number of agentic turns has effectively zero relationship to output complexity. All variation in LOC is explained by model identity, not iteration count.

## Known Limitations

**CLAUDE.md confound (Batch 001 only).** 91.2% of Batch 001 agents read the gallery's design system file, which contains hex color values, font names, and the phrase "dark, minimal, gallery/museum aesthetic." This likely inflated background color convergence (roughly 70% of exhibits matched the gallery palette). It does not explain thematic attractors, technology convergence, or title repetition, since none of those appear in the file. The confound was eliminated in Batch 002 by removing the file during execution. Zero Batch 002 agents read it.

**Single-turn pipeline.** Batch agents ran in headless mode with limited iteration (median 4-8 turns). Pre-batch exhibits built in multi-turn interactive sessions are categorically more complex. The batch pipeline measures default behavior under constrained conditions, not the upper bound of what models can produce.

**Meta-circularity.** Claude Opus 4.6 analyzed Claude's own output. This is mitigated by the use of quantitative, reproducible metrics (regex-based technology detection, LOC counting, color extraction) rather than subjective judgment. All raw data is published for independent verification.

**Self-reported session metrics.** Turn counts and context utilization percentages are self-reported by agents and not externally verified. These values should be treated as approximate.

**Regex-based analysis.** Technology detection (Canvas 2D, WebGL, SVG, etc.) and interaction pattern flags are extracted via regex matching on source code. This approach is reproducible and deterministic but may produce false positives (matching commented-out code) or false negatives (missing dynamically generated API calls).

**Incomplete model coverage in Batch 002.** Batch 002 tested 3 of the original 5 model families. Kimi and Grok were dropped due to pipeline constraints and lower output quality. Conclusions about prompt-resistance of attractors apply only to Claude, GPT, and Gemini.

## Quick Start

```python
import json

# Load the dataset
with open("exhibits.json") as f:
    exhibits = json.load(f)

# Filter to Batch 002 Claude exhibits
claude_b2 = [e for e in exhibits if e["model"] == "Claude" and e["batchGroup"] == "batch-002"]
print(f"Claude Batch 002: {len(claude_b2)} exhibits")
```

## Citation

```bibtex
@misc{modeltheory2026,
  title={Default Aesthetic Attractors: What 1,138 Autonomous Web Exhibits Reveal About AI Creative Disposition},
  author={Sean Oliver},
  year={2026},
  publisher={eclecti-build},
  url={https://modeltheory.co},
  note={Dataset available at https://huggingface.co/datasets/eclecti-build/model-theory}
}
```

## License

This dataset is released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). You may share and adapt the data for any purpose, provided you give appropriate credit.
