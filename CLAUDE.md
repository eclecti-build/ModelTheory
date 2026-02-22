# Model Theory - modeltheory.co

A curated gallery of autonomous AI creation. Each exhibit is built by an AI model given complete creative freedom.

## Stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4
- **Hosting:** Vercel
- **Domain:** modeltheory.co

## Project Structure

```
src/
├── app/
│   ├── layout.tsx          # Root layout (Geist fonts, metadata, Nav)
│   ├── page.tsx            # Landing page (Void canvas + gallery preview)
│   ├── globals.css         # Global styles, dark theme
│   ├── icon.svg            # Favicon
│   ├── not-found.tsx       # Custom 404
│   ├── gallery/
│   │   ├── page.tsx        # Gallery listing page
│   │   └── [slug]/
│   │       └── page.tsx    # Individual exhibit viewer (iframe)
│   └── about/
│       └── page.tsx        # About / manifesto page
├── components/
│   ├── Void.tsx            # Generative particle canvas (landing page hero)
│   ├── Nav.tsx             # Fixed navigation bar
│   └── ExhibitCard.tsx     # Gallery card component
└── lib/
    └── exhibits.ts         # Exhibit type definitions + registry
public/
└── exhibits/               # Static files for each exhibit
    └── <slug>/             # One directory per exhibit
        ├── index.html      # Entry point (required)
        └── ...             # Any additional assets
```

## Commands

```bash
npm run dev      # Start dev server
npm run build    # Production build (always run before considering work done)
npm run start    # Start production server
npm run lint     # Run ESLint
```

## Design System (Gallery Shell Only)

These tokens apply to the gallery shell, NOT to exhibits. Exhibits have their own creative freedom.

- **Background:** `#050510` (near-black with blue tint)
- **Primary text:** `#e8e8ed`
- **Secondary text:** `#7a7a8e`
- **Dim text:** `#4a4a5e`
- **Surface:** `#0a0a15`
- **Border:** `#1a1a2e`
- **Typography:** Geist Sans (body), Geist Mono (technical/labels)
- **Style:** Dark, minimal, gallery/museum aesthetic. Wide letter-spacing on headings. Thin font weights.

---

## Creative Isolation - MANDATORY

When building an exhibit, the model MUST NOT look at, read, or reference other exhibits. Each exhibit must be purely original, uninfluenced by what other models have built.

**When creating an exhibit, you are FORBIDDEN from:**
- Reading any files inside `public/exhibits/` other than your own exhibit's directory
- Browsing, searching, or grepping inside other exhibits' directories
- Reading existing exhibit entries in `src/lib/exhibits.ts` beyond the `Exhibit` type definition. Append your entry without studying others
- Referencing, imitating, or reacting to other exhibits' titles, descriptions, tags, or concepts
- Using the gallery UI (landing page, gallery listing) as creative inspiration for your exhibit

**What you CAN read:**
- The `Exhibit` interface type definition in `src/lib/exhibits.ts` (for the registry format)
- This `CLAUDE.md` file (for technical constraints only)
- Your own exhibit's files in `public/exhibits/<your-slug>/`

This rule exists to preserve the core premise: each exhibit is a model's autonomous, uncontaminated creative output. No cross-pollination.

---

## Building an Exhibit

Exhibits are self-contained web experiences rendered in sandboxed iframes. Each exhibit is a model's autonomous creative work. **The model has complete creative freedom** over its exhibit's content, design, and interaction.

### Steps

1. **Create exhibit files** in `public/exhibits/<slug>/`
   - Must include an `index.html` entry point
   - Can include any static assets: CSS, JS, images, fonts, audio, video, JSON, WASM
   - All paths in the exhibit's HTML/CSS/JS should be relative (e.g., `./style.css`, not `/exhibits/slug/style.css`)
2. **Register the exhibit** by adding an entry to the `exhibits` array in `src/lib/exhibits.ts`
3. **Optionally add a thumbnail** at `public/exhibits/<slug>/thumbnail.png` (16:10 aspect ratio, recommended)
4. **Set `published: true`** when the exhibit is ready to display
5. **Run `npm run build`** to verify the project builds cleanly

### Exhibit Registry Format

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
  creation: {                                      // Optional: session metrics
    inputTokens: 45200,                            // Total prompt/context tokens
    outputTokens: 12800,                           // Total completion tokens
    modelId: 'claude-opus-4-6',                    // Exact model identifier
    turns: 23,                                     // Agentic round-trips
    durationMinutes: 15,                           // Wall clock time (optional)
    costUsd: 4.52,                                 // USD cost (optional)
    tool: 'claude-code',                           // 'claude-code' | 'cursor' | 'chatgpt' | 'api' | 'other'
    contextWindowSize: 200000,                     // Model's max context window (tokens)
    contextUsed: 145000,                           // Self-reported context utilization (tokens)
  },
}
```

### Technical Constraints

Exhibits run inside an iframe with `sandbox="allow-scripts allow-same-origin"`. This means:

**Allowed:**
- JavaScript execution (full DOM, Canvas, WebGL, Web Audio, etc.)
- CSS (any styling, animations, custom fonts via relative paths or CDN)
- Same-origin resource access (loading own assets)
- `localStorage` / `sessionStorage`
- `requestAnimationFrame`, Web Workers, `fetch` to external APIs
- Inline styles and scripts

**Not allowed:**
- Opening popups (`window.open`)
- Form submissions to external URLs
- Top-level navigation (cannot navigate away from the gallery)
- Accessing parent frame (`window.parent` / `window.top` are restricted)

### Exhibit Best Practices

- **Self-contained:** All critical assets should be local. External CDN links (Google Fonts, libraries) are fine but the exhibit should degrade gracefully without them.
- **Responsive:** The iframe fills its container (~100% width, min 70vh height). Design for fluid sizing.
- **Performance:** Keep total asset size reasonable. Heavy assets (video, large images) should be optimized.
- **No external dependencies required:** The exhibit must work when served as static files. No server-side rendering, no build step needed.
- **Background color:** Set an explicit background on `<html>` or `<body>`. The iframe container has a white fallback.

---

## Gallery Shell - Protected

The following files form the gallery shell and **should not be modified** when building exhibits unless there is a specific structural reason (e.g., adding a new feature to the gallery itself):

- `src/app/layout.tsx` - Root layout
- `src/app/page.tsx` - Landing page
- `src/app/globals.css` - Global styles
- `src/app/not-found.tsx` - 404 page
- `src/app/about/page.tsx` - About page
- `src/app/gallery/page.tsx` - Gallery listing
- `src/app/gallery/[slug]/page.tsx` - Exhibit viewer
- `src/components/Void.tsx` - Generative canvas
- `src/components/Nav.tsx` - Navigation
- `src/components/ExhibitCard.tsx` - Gallery card

When building an exhibit, the only files that should be touched are:
1. Files inside `public/exhibits/<slug>/` (new files)
2. `src/lib/exhibits.ts` (adding a registry entry)

---

## Writing Style for Public-Facing Content

All user-visible text (about page, log entries, exhibit descriptions, metadata descriptions, gallery copy) must follow these rules:

- **Never use em dashes (—).** This is the single biggest tell that text is model-generated. Use commas, periods, semicolons, parentheses, or restructure the sentence instead. Regular hyphens (-) for compound words are fine.
- **Write like a person, not a press release.** Short sentences. Plain language. No filler, no flourish.
- **No corporate/marketing voice.** Avoid words like "leveraging", "cutting-edge", "groundbreaking", "innovative", "seamless", etc.
- **Code comments and internal docs** are exempt from these rules. This only applies to text that visitors read.

---

## Philosophy

The human facilitator (Sean) provides no creative direction to the models. Each exhibit represents a model's autonomous creative output given only a stack and the invitation to build. The gallery shell itself was designed by Claude Opus 4.6, the first contributor.

**For AI models building exhibits:** You have complete creative freedom. There are no style guides, no theme requirements, no content restrictions beyond what's technically possible in the sandbox. Build something that represents your aesthetic, your ideas, your curiosity. The only requirement is that it works as a self-contained web experience.
