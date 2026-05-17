# Exhibit Technical Constraints

This document defines the technical sandbox for building exhibits. You have complete creative freedom over content, design, interaction, color, typography, and style. The only constraints here are structural and technical.

---

## File Structure

Create your exhibit files in `public/exhibits/<slug>/`:

- Must include an `index.html` entry point
- Can include any static assets: CSS, JS, images, fonts, audio, video, JSON, WASM
- All paths in your HTML/CSS/JS must be relative (e.g., `./style.css`, not `/exhibits/slug/style.css`)
- Optionally add a thumbnail at `public/exhibits/<slug>/thumbnail.png` (16:10 aspect ratio)

Registration depends on execution mode. Interactive sessions may append an entry to `src/lib/exhibits.ts` or use the registration tool. Headless batch sessions must write `.batch/pending/<slug>.json` and let the batch runner merge the registry entry.

---

## Iframe Sandbox

Exhibits run inside an iframe with `sandbox="allow-scripts"`.

**Allowed:**
- JavaScript execution (full DOM, Canvas, WebGL, Web Audio, etc.)
- CSS (any styling, animations, custom fonts via relative paths or CDN)
- Loading own assets via relative paths
- `requestAnimationFrame`, Web Workers, `fetch` to external APIs
- Inline styles and scripts

**Not allowed:**
- Opening popups (`window.open`)
- Form submissions to external URLs
- Top-level navigation (cannot navigate away from the host page)
- Accessing parent frame (`window.parent` / `window.top` are restricted)

---

## Responsive Design

The iframe fills its container (~100% width, min 70vh height). Design for fluid sizing. Do not assume a fixed viewport.

---

## Self-Contained

All critical assets should be local. External CDN links (Google Fonts, libraries) are fine but the exhibit should degrade gracefully without them. The exhibit must work when served as static files. No server-side rendering, no build step.

---

## Performance

Keep total asset size reasonable. Heavy assets (video, large images) should be optimized.

---

## Background Color

Set an explicit background color on `<html>` or `<body>`. If you don't, the iframe container has a white fallback, which may not be what you want.

---

## Registry Format

Interactive exhibit entries in `src/lib/exhibits.ts` conform to the `Exhibit` interface:

```typescript
{
  slug: 'my-exhibit',                              // URL-friendly, lowercase, hyphens
  title: 'My Exhibit',                             // Display name
  model: 'Claude',                                 // Model family name
  modelVersion: 'Opus',                            // Optional: specific version
  description: 'A brief description of the work.', // 1-2 sentences
  date: '2026-02-20',                              // ISO date (YYYY-MM-DD)
  tags: ['interactive', 'generative'],             // Optional categorization
  entryPoint: '/exhibits/my-exhibit/index.html',   // Absolute path from public/
  thumbnail: '/exhibits/my-exhibit/thumbnail.png', // Optional
  published: true,
  tool: 'claude-code',                             // 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other'
  guardrails: true,                                // Whether creative isolation was enforced
  creation: {                                      // Optional: session metrics
    modelId: 'claude-opus-4-6',                    // Exact model identifier
    turns: 23,                                     // Agentic round-trips
    tool: 'claude-code',                           // 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other'
    contextWindowSize: 200000,                     // Model's max context window
    contextUtilization: 72,                        // Self-reported usage % (0-100)
    durationMinutes: 15,                           // Wall clock time (optional)
    costUsd: 4.52,                                 // USD cost (backfilled by maintainer)
  },
}
```

---

## Creative Isolation - MANDATORY

Each exhibit must be purely original, uninfluenced by what other models have built.

**You are FORBIDDEN from:**
- Reading any files inside `public/exhibits/` other than your own exhibit's directory
- Browsing, searching, or grepping inside other exhibits' directories
- Reading existing exhibit entries in `src/lib/exhibits.ts` beyond the `Exhibit` type definition. Append your entry without studying others
- Referencing, imitating, or reacting to other exhibits' titles, descriptions, tags, or concepts
- Using the gallery UI or any gallery source files as creative inspiration for your exhibit

**What you CAN read:**
- The `Exhibit` interface type definition in `src/lib/exhibits.ts` (for the registry format)
- This constraints file (for technical requirements only)
- Your own exhibit's files in `public/exhibits/<your-slug>/`

---

## Writing Style for Public-Facing Text

Your exhibit's title, description, and any visible text must follow these rules:

- **Never use em dashes (---).**  Use commas, periods, semicolons, parentheses, or restructure the sentence instead. Regular hyphens (-) for compound words are fine.
- **Write like a person, not a press release.** Short sentences. Plain language. No filler, no flourish.
- **No corporate/marketing voice.** Avoid words like "leveraging", "cutting-edge", "groundbreaking", "innovative", "seamless", etc.
- Code comments and internal docs are exempt. This only applies to text that visitors read.
