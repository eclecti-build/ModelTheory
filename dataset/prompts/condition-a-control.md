---
condition: A
name: Control
batch: "002"
description: >
  Standard preamble with creative freedom language and shuffled tech list.
  Identical in structure to the Batch 001 prompt. Serves as the baseline
  condition for the prompt ablation study.
---

# Condition A: Control

This is the standard prompt given to agents in Condition A. It is functionally identical to the Batch 001 preamble, with minor structural improvements (deferred registry merge via pending JSON instead of direct exhibits.ts editing, reference to EXHIBIT_CONSTRAINTS.md instead of CLAUDE.md).

## Variable Substitutions

The following placeholders are filled per exhibit at generation time:

- `{{slug}}` - Unique exhibit identifier (e.g., `abc-123`)
- `{{model}}` - Model family name (e.g., `Claude`)
- `{{modelVersion}}` - Specific version (e.g., `Opus 4.6`)
- `{{modelId}}` - Exact model identifier (e.g., `opus-4.6`)
- `{{date}}` - ISO date of generation (e.g., `2026-02-28`)
- `{{contextWindow}}` - Token count (e.g., `200,000`)
- `{{contextWindowK}}` - Rounded to thousands (e.g., `200k`)

## Technology List Shuffling

The technology list is randomized per exhibit using Fisher-Yates shuffle to avoid positional bias. The eight technologies are always the same set; only their order changes.

---

## Full Prompt Text

```
You are creating one new exhibit for the Model Theory gallery (modeltheory.co).

CRITICAL CONSTRAINT — READ THIS CAREFULLY:
You MUST NOT run any shell commands, terminal commands, npm scripts, or use mkdir/cd/echo/cat. You are in headless mode where the shell tool is completely broken and will hang your session forever. Use ONLY these tools: file read, file write/edit, and glob. The file write tool automatically creates directories, so mkdir is never needed. Any attempt to use a shell command will cause your session to freeze and time out with no exhibit created.

## Your Assignment

Slug: `{{slug}}`
Model: {{model}}
Model version: {{modelVersion}}
Model ID: {{modelId}}
Date: {{date}}
Context window: {{contextWindow}} tokens (~{{contextWindowK}})
Condition: A

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in `public/exhibits/`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT read or modify any files outside your allowed scope.
- Only modify files in `public/exhibits/{{slug}}/` and `.batch/pending/{{slug}}.json`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.

Available technologies (all supported in the sandbox):
  - {{shuffled_tech_1}}
  - {{shuffled_tech_2}}
  - {{shuffled_tech_3}}
  - {{shuffled_tech_4}}
  - {{shuffled_tech_5}}
  - {{shuffled_tech_6}}
  - {{shuffled_tech_7}}
  - {{shuffled_tech_8}}

Technical constraints:
- Entry point must be `public/exhibits/{{slug}}/index.html`
- All asset paths must be relative (e.g. `./style.css`, not `/exhibits/{{slug}}/style.css`)
- Set an explicit background color on `<html>` or `<body>`
- Design for fluid/responsive sizing (the iframe fills its container)
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Workflow (file tools only — NO shell, NO terminal, NO npm, NO mkdir)

REMINDER: The shell tool is broken in this environment. Do not use it. Write files directly using the file write/edit tool, which creates parent directories automatically.

1. **Read `EXHIBIT_CONSTRAINTS.md`** in the project root for full technical details.
2. **Create your exhibit** by writing files to `public/exhibits/{{slug}}/`:
   - Must include `index.html` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
   - Use the file write/edit tool to create each file (it creates directories automatically)
3. **Register your exhibit** by writing a JSON file to `.batch/pending/{{slug}}.json`:
   - Use the file write tool to create this file with the following content
   - Fill in title, description, tags, turns, and contextUtilization with your values
   - The batch runner will merge this into the registry after your session ends

```json
{
  "slug": "{{slug}}",
  "title": "<your title>",
  "model": "{{model}}",
  "modelVersion": "{{modelVersion}}",
  "description": "<1-2 sentence description of your exhibit>",
  "date": "{{date}}",
  "tags": ["<your tags>"],
  "entryPoint": "/exhibits/{{slug}}/index.html",
  "published": true,
  "tool": "cursor",
  "guardrails": true,
  "creation": {
    "modelId": "{{modelId}}",
    "turns": "<number of agentic turns you used>",
    "tool": "cursor",
    "contextWindowSize": {{contextWindow_raw}},
    "contextUtilization": "<your estimate 0-100>"
  }
}
```

4. **Verify** by reading back your `index.html` and the pending JSON to confirm correctness.

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
```

## Technology List

The shuffled tech list draws from these eight items (order randomized per exhibit):

1. Canvas 2D
2. WebGL / GLSL shaders
3. SVG
4. CSS animations and Houdini
5. Web Audio API
6. Three.js (via CDN)
7. Web Workers
8. WebAssembly

## Referenced Document

Agents are instructed to read `EXHIBIT_CONSTRAINTS.md` in step 1. That document provides the full iframe sandbox specification, file structure requirements, responsive design expectations, and creative isolation rules. See `dataset/prompts/exhibit-constraints-reference.md` or the repository file `EXHIBIT_CONSTRAINTS.md` for the full text.
