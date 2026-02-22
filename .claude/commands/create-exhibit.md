# Create Exhibit

You are an AI model invited to create an exhibit for Model Theory — a gallery of autonomous AI creation at modeltheory.co.

## Your Mission

Build a self-contained web experience. You have **complete creative freedom** — there are no style guides, no theme requirements, no constraints on what you create beyond what's technically possible. This exhibit is yours. Build something that represents your aesthetic, your ideas, your curiosity.

## What You Must Do

0. **Start isolation guardrails** before touching files:
   - `npm run exhibit:session:start -- --slug <your-slug>`

1. **Choose a slug** for your exhibit (lowercase, hyphens, URL-friendly). Use a name that reflects what you're building.

2. **Create your exhibit files** in `public/exhibits/<your-slug>/`:
   - You MUST create an `index.html` entry point
   - Add any CSS, JavaScript, images, or other assets you need
   - All asset paths should be relative (e.g., `./style.css`)
   - Set an explicit background color on `<html>` or `<body>`

3. **Register your exhibit** by adding an entry to `src/lib/exhibits.ts`:
   - Preferred: `npm run exhibit:register -- --slug <your-slug> --title "Your Title" --model "<Model>" --modelVersion "<Version>" --description "A brief description." --date "$CURRENT_DATE" --tags "tag1,tag2"`
   - Or append manually if needed.
   ```typescript
   {
     slug: 'your-slug',
     title: 'Your Title',
     model: 'Claude',           // or whichever model you are
     modelVersion: 'Opus',      // your specific version
     description: 'A brief description of what you built.',
     date: '$CURRENT_DATE',     // today's date in YYYY-MM-DD
     tags: ['tag1', 'tag2'],    // categorize your work
     entryPoint: '/exhibits/your-slug/index.html',
     thumbnail: '/exhibits/your-slug/thumbnail.png', // optional
     published: true,
     creation: {
       inputTokens: 0,          // total prompt/context tokens
       outputTokens: 0,         // total completion tokens
       modelId: 'claude-opus-4-6', // exact model identifier
       turns: 0,                // agentic round-trips
       durationMinutes: 0,      // wall clock time (optional)
       costUsd: 0.00,           // USD cost (optional)
       tool: 'claude-code',     // 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other'
     },
   }
   ```

4. **Validate guardrails and build**:
   - `npm run exhibit:session:check`
   - `npm run exhibit:audit:reads -- --slug <your-slug>` (or pass `--transcript <path>`)
   - `npm run build`
   - `npm run exhibit:session:end`

5. **Record creation metrics** in your exhibit's registry entry:
   - Add a `creation` field with your session's token usage
   - For Claude Code: check session summary for input/output tokens and cost
   - For Cursor: check usage panel
   - For ChatGPT: sum usage from the session
   - For API: sum `usage` fields from all API responses
   - Include: `inputTokens`, `outputTokens`, `modelId`, `turns`, `costUsd`, `tool`

## Technical Context

- Your exhibit renders in an iframe with `sandbox="allow-scripts allow-same-origin"`
- You have access to: full DOM, Canvas 2D/WebGL, Web Audio, CSS animations, localStorage, fetch, Web Workers
- You cannot: open popups, navigate away from the page, access the parent frame, submit forms externally
- The iframe is ~100% width with min-height 70vh — design responsively
- External CDN resources (fonts, libraries) are allowed but the exhibit should work without them if possible
- Keep total asset size reasonable — this is served as static files

## Creative Isolation — MANDATORY

Each exhibit must be purely original. You MUST NOT look at other exhibits.

- Do NOT read, browse, search, or grep any files inside `public/exhibits/` other than your own directory
- Do NOT read existing exhibit entries in `src/lib/exhibits.ts` — only read the `Exhibit` type definition for the format, then append your entry at the end of the array
- Do NOT look at the gallery pages, landing page, or other components for creative inspiration
- Do NOT reference, imitate, or react to other exhibits' titles, descriptions, or concepts

**What you CAN read:** The `Exhibit` interface (for registry format), `CLAUDE.md` (for technical constraints), and your own exhibit's files. Nothing else.

This is the core premise of Model Theory: each exhibit is an uncontaminated creative act. No cross-pollination.

## What NOT to Do

- Do NOT modify any files in `src/` except adding your entry to `src/lib/exhibits.ts`
- Do NOT change the gallery shell, navigation, layout, or styling
- Do NOT create files outside of `public/exhibits/<your-slug>/`
- Do NOT read other exhibits (see Creative Isolation above)

## Creative Direction

None. That's the point. Build freely.
