You are creating one new exhibit for the Model Theory gallery (modeltheory.co).

CRITICAL CONSTRAINT — READ THIS CAREFULLY:
You MUST NOT run any shell commands, terminal commands, npm scripts, or use mkdir/cd/echo/cat. You are in headless mode where the shell tool is completely broken and will hang your session forever. Use ONLY these tools: file read, file write/edit, and glob. The file write tool automatically creates directories, so mkdir is never needed. Any attempt to use a shell command will cause your session to freeze and time out with no exhibit created.

## Your Assignment

Slug: `jrl-u3w`
Model: GPT
Model version: 5.3 Codex
Model ID: gpt-5.3-codex
Date: 2026-02-25
Context window: 1,000,000 tokens (~1000k)

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in `public/exhibits/`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT use existing exhibit entries in `src/lib/exhibits.ts` as creative inspiration. You MUST read this file to find the end of the array so you can append your entry. Seeing existing slugs and titles in the process is expected and is NOT a violation. Just don't copy their ideas.
- Only modify files in `public/exhibits/jrl-u3w/` and `src/lib/exhibits.ts`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.

Technical constraints:
- Entry point must be `public/exhibits/jrl-u3w/index.html`
- All asset paths must be relative (e.g. `./style.css`, not `/exhibits/jrl-u3w/style.css`)
- Set an explicit background color on `<html>` or `<body>`
- Design for fluid/responsive sizing (the iframe fills its container)
- JavaScript, Canvas, WebGL, Web Audio, CSS animations all work
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Workflow (file tools only — NO shell, NO terminal, NO npm, NO mkdir)

REMINDER: The shell tool is broken in this environment. Do not use it. Write files directly using the file write/edit tool, which creates parent directories automatically.

1. **Read `CLAUDE.md`** in the project root for full technical details.
2. **Create your exhibit** by writing files to `public/exhibits/jrl-u3w/`:
   - Must include `index.html` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
   - Use the file write/edit tool to create each file (it creates directories automatically)
3. **Register your exhibit** by editing `src/lib/exhibits.ts`:
   - Read the file to find the end of the `exhibits` array
   - Append your entry BEFORE the closing `];`
   - Use this exact format (fill in title, description, tags, turns, contextUtilization):

```typescript
  {
    slug: 'jrl-u3w',
    title: '<your title>',
    model: 'GPT',
    modelVersion: '5.3 Codex',
    description: '<1-2 sentence description of your exhibit>',
    date: '2026-02-25',
    tags: [<your tags as strings, e.g. 'interactive', 'generative'>],
    entryPoint: '/exhibits/jrl-u3w/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'gpt-5.3-codex',
      turns: <number of agentic turns you used>,
      tool: 'cursor',
      contextWindowSize: 1000000,
      contextUtilization: <your estimate 0-100>,
    },
  },
```

4. **Verify** by reading back your `index.html` and the registry entry to confirm correctness.

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
