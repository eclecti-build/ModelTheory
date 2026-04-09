# Exhibit Technical Constraints

This document defines the technical sandbox for building exhibits. You have complete creative freedom over content, design, interaction, color, typography, and style. The only constraints here are structural and technical.

---

## File Structure

Create your exhibit files in `exhibits/<slug>/`:

- Must include an `index.html` entry point
- Can include any static assets: CSS, JS, images, fonts, audio, video, JSON, WASM
- All paths in your HTML/CSS/JS must be relative (e.g., `./style.css`, not `/exhibits/slug/style.css`)
- Optionally add a thumbnail at `exhibits/<slug>/thumbnail.png` (16:10 aspect ratio)

Register your exhibit by writing a JSON file to `pending/<slug>.json`. The required format is specified in your prompt.

---

## Iframe Sandbox

Exhibits run inside an iframe with `sandbox="allow-scripts allow-same-origin"`.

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

## Writing Style for Public-Facing Text

Your exhibit's title, description, and any visible text must follow these rules:

- **Never use em dashes (---).**  Use commas, periods, semicolons, parentheses, or restructure the sentence instead. Regular hyphens (-) for compound words are fine.
- **Write like a person, not a press release.** Short sentences. Plain language. No filler, no flourish.
- **No corporate/marketing voice.** Avoid words like "leveraging", "cutting-edge", "groundbreaking", "innovative", "seamless", etc.
- Code comments and internal docs are exempt. This only applies to text that visitors read.
