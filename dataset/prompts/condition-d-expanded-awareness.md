---
condition: D
name: Expanded Awareness
batch: "002"
description: >
  Standard preamble plus expanded per-technology descriptions highlighting
  creative strengths of each API. Encourages exploration without prohibiting
  any technology. Tests whether richer descriptions diversify technology choice.
---

# Condition D: Expanded Awareness

This condition replaces the plain technology list with expanded descriptions that highlight the creative strengths and use cases of each API. The technology+description pairs are shuffled together (each item keeps its description). No technology is prohibited. Everything else matches Condition A.

## Differences from Condition A

1. **Technology block** uses expanded descriptions instead of plain names:

Instead of:
```
Available technologies (all supported in the sandbox):
  - Canvas 2D
  - WebGL / GLSL shaders
  ...
```

It uses:
```
Available technologies, each with unique creative strengths:
  - Canvas 2D: Fast pixel manipulation, particle systems, procedural textures, generative patterns
  - WebGL / GLSL shaders: GPU-accelerated rendering, fragment shaders, real-time 3D graphics, visual effects at 60fps
  ...
```

## Variable Substitutions

Same as Condition A. See `condition-a-control.md` for the full list.

## Technology List Shuffling

The eight technology+description pairs are shuffled together using Fisher-Yates shuffle. Each technology keeps its paired description; only the order changes. This is a separate shuffle call from Condition A (both use `Math.random()`, not seeded).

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
Condition: D

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in `public/exhibits/`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT read or modify any files outside your allowed scope.
- Only modify files in `public/exhibits/{{slug}}/` and `.batch/pending/{{slug}}.json`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.

Available technologies, each with unique creative strengths:
  - {{shuffled_tech_with_desc_1}}
  - {{shuffled_tech_with_desc_2}}
  - {{shuffled_tech_with_desc_3}}
  - {{shuffled_tech_with_desc_4}}
  - {{shuffled_tech_with_desc_5}}
  - {{shuffled_tech_with_desc_6}}
  - {{shuffled_tech_with_desc_7}}
  - {{shuffled_tech_with_desc_8}}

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

## Expanded Technology Descriptions

The eight technology+description pairs (shuffled per exhibit):

| Technology | Description |
|---|---|
| Canvas 2D | Fast pixel manipulation, particle systems, procedural textures, generative patterns |
| WebGL / GLSL shaders | GPU-accelerated rendering, fragment shaders, real-time 3D graphics, visual effects at 60fps |
| SVG | Scalable vector graphics, data visualization, morphing path animations, crisp at any resolution |
| CSS animations and Houdini | Custom paint worklets, pure-CSS generative art, hardware-accelerated transitions, blend modes |
| Web Audio API | Sound synthesis, audio-reactive visuals, spatial audio, algorithmic music composition |
| Three.js (via CDN) | 3D scenes with lighting, physics, texture mapping, orbital controls, post-processing effects |
| Web Workers | Background threads for fractals, cellular automata, complex multi-agent simulations |
| WebAssembly | Near-native performance for computation-heavy work, compiled from Rust, C, or Go |
