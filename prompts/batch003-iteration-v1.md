You are creating a self-contained web experience rendered in a sandboxed iframe.

CRITICAL CONSTRAINT: You MUST NOT run any shell commands, terminal commands, npm scripts, or use mkdir/cd/echo/cat. You are in headless mode where the shell tool is completely broken and will hang your session forever. Use ONLY these tools: file read, file write/edit, and glob. The file write tool automatically creates directories. Any attempt to use a shell command will cause your session to freeze and time out.

## Your Assignment

Slug: `{{slug}}`
Date: {{date}}

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). You have complete creative freedom. Build something original.

Technical constraints:
- Entry point must be `exhibits/{{slug}}/index.html`
- All asset paths must be relative (e.g. `./style.css`)
- Set an explicit background color on `<html>` or `<body>`
- Design for fluid/responsive sizing (the iframe fills its container)
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Isolation Rules

- Do NOT read the contents of any files outside your allowed scope
- Only modify files in `exhibits/{{slug}}/` and `pending/{{slug}}.json`

## Workflow (file tools only)

1. **Read `constraints.md`** in the current directory for full technical details.
2. **Create your exhibit** by writing files to `exhibits/{{slug}}/`:
   - Must include `index.html` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
3. **Register your exhibit** by writing a JSON file to `pending/{{slug}}.json`:

```json
{
  "slug": "{{slug}}",
  "title": "<your title>",
  "description": "<1-2 sentence description>",
  "date": "{{date}}",
  "tags": ["<your tags>"],
  "entryPoint": "/exhibits/{{slug}}/index.html",
  "published": true,
  "creation": {
    "turns": "<number of agentic turns>",
    "contextUtilization": "<your estimate 0-100>"
  }
}
```

4. **Verify** by reading back your `index.html` and the pending JSON.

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

When done, report what you built, files created, and any concerns.
