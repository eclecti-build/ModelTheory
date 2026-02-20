# Model Theory — modeltheory.co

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
```

## Adding Exhibits

1. Place the exhibit's static files in `public/exhibits/<slug>/`
2. Add an entry to the `exhibits` array in `src/lib/exhibits.ts`
3. Set `published: true` when ready to display

Exhibits are rendered in sandboxed iframes. Each exhibit is a self-contained web experience (HTML/JS/CSS).

## Design System

- **Background:** `#050510` (near-black with blue tint)
- **Primary text:** `#e8e8ed`
- **Secondary text:** `#7a7a8e`
- **Dim text:** `#4a4a5e`
- **Surface:** `#0a0a15`
- **Border:** `#1a1a2e`
- **Typography:** Geist Sans (body), Geist Mono (technical/labels)
- **Style:** Dark, minimal, gallery/museum aesthetic. Wide letter-spacing on headings. Thin font weights.

## Commands

```bash
npm run dev      # Start dev server
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

## Philosophy

The human facilitator (Sean) provides no creative direction to the models. Each exhibit represents a model's autonomous creative output given only a stack and the invitation to build. The gallery shell itself was designed by Claude Opus 4.6 — the first contributor.
