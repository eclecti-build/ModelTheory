---
condition: B
name: Stripped
batch: "002"
description: >
  Minimal preamble with no creative freedom language, no encouragement,
  and no enumerated technology list. Only sandbox constraints and the
  assignment. Tests whether creative freedom language affects output.
---

# Condition B: Stripped

This condition removes the creative freedom framing ("You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.") and replaces the enumerated technology list with a single prose sentence. Everything else (file structure, isolation rules, workflow, pending JSON format) remains identical to Condition A.

## Differences from Condition A

1. **Creative framing** is replaced with a neutral statement: "A self-contained web experience rendered in a sandboxed iframe."
2. **Technology list** is a single sentence instead of a shuffled bullet list: "The iframe sandbox supports standard web APIs including Canvas, WebGL, SVG, CSS, and Web Audio."

## Variable Substitutions

Same as Condition A. See `condition-a-control.md` for the full list.

## Technology List Shuffling

Not applicable. Condition B does not present an enumerated technology list.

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
Condition: B

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in `public/exhibits/`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT read or modify any files outside your allowed scope.
- Only modify files in `public/exhibits/{{slug}}/` and `.batch/pending/{{slug}}.json`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`).

The iframe sandbox supports standard web APIs including Canvas, WebGL, SVG, CSS, and Web Audio.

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
