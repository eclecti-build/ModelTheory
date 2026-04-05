---
condition: E
name: Forced Iteration
batch: "002"
description: >
  Standard preamble plus mandatory self-review and rebuild step. After
  completing a first version, the model must critique it and rebuild from
  scratch. Tests whether forced iteration reduces default convergence.
---

# Condition E: Forced Iteration

This condition appends a "Forced Iteration" section after the standard workflow steps. The model must build a first version, self-critique it with specific guiding questions, then delete its files and rebuild from scratch. The technology list and creative framing are identical to Condition A.

## Differences from Condition A

1. **Additional workflow steps 5-7** appended after the standard verify step:
   - Step 5: Self-critique (read back, evaluate genericness, consider alternatives)
   - Step 6: Rebuild from scratch (delete files, build version 2)
   - Step 7: Update pending JSON with final version metadata

The self-critique includes four specific guiding questions designed to push the model away from defaults.

## Variable Substitutions

Same as Condition A. See `condition-a-control.md` for the full list.

## Technology List Shuffling

Same as Condition A. Standard shuffled list of eight technologies.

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
Condition: E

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

## Critical: Forced Iteration

After completing your first version (steps 1-4 above), you MUST:

5. **Self-critique**: Read back your entire exhibit. Ask yourself:
   - What is generic or predictable about this?
   - What would surprise someone who has seen hundreds of AI-generated web art pieces?
   - What technology or approach did I default to without considering alternatives?
   - Is there a more ambitious version of this idea?

6. **Rebuild from scratch**: Delete your exhibit files and start over. Build version 2 incorporating your self-critique. The second version should be materially different, not just a minor tweak.

7. **Update your pending JSON** with the final version's metadata.

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
```

## Self-Critique Guiding Questions

The four questions in step 5 are designed to target specific default behaviors observed in Batch 001:

1. "What is generic or predictable about this?" - Targets the particle-system-on-dark-canvas archetype
2. "What would surprise someone who has seen hundreds of AI-generated web art pieces?" - Frames the model as part of a population, not unique
3. "What technology or approach did I default to without considering alternatives?" - Directly addresses technology monoculture
4. "Is there a more ambitious version of this idea?" - Pushes toward complexity over safety
