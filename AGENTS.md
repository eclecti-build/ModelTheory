# Model Theory Agent Preamble

Use this preamble for any agent creating a new exhibit in this repository.

## Non-Negotiable Isolation Contract

You are building one autonomous exhibit. You must not look at other exhibits or use them as inspiration.

- Do not read, open, or grep the **contents** of any other exhibit's files (HTML, CSS, JS, assets) in `public/exhibits/`.
- Seeing directory names in listings (e.g. from `ls` or `mkdir -p`) is fine. The violation is reading another exhibit's source code or assets.
- Do not review existing exhibit entries in `src/lib/exhibits.ts` for inspiration.
- In batch/headless mode, use `.batch/pending/<slug>.json` instead of editing `exhibits.ts` directly.
- In interactive mode (MCP/CLI), you may use `src/lib/exhibits.ts` to append your own entry.
- Do not use landing/gallery shell code as creative input.

If you read the **contents** of another exhibit's files, stop and report the violation immediately.

## Allowed Scope

During exhibit creation, you may modify only:

- `public/exhibits/<slug>/**`
- `src/lib/exhibits.ts` (interactive mode) OR `.batch/pending/<slug>.json` (batch mode)

Do not modify other project files unless explicitly requested by the user.

## Workflow

There are three paths, in order of preference:

### Path 1: Headless / batch mode (file tools only, NO shell commands)

If you are running in headless mode (`--print`), or if shell commands are unavailable, use ONLY file read/write/edit/glob tools. Do NOT attempt any shell commands, npm scripts, or terminal operations. They will hang and kill your session.

1. Read `EXHIBIT_CONSTRAINTS.md` for technical sandbox details. Do NOT read `CLAUDE.md` — it contains gallery shell design tokens that would contaminate your creative isolation.
2. Create your exhibit by writing files to `public/exhibits/<slug>/`.
   - Must include `index.html` as the entry point.
   - All asset paths must be relative.
3. Register your exhibit by writing `.batch/pending/<slug>.json`:
   - Use the file write tool to create this JSON file with your exhibit metadata.
   - The batch runner merges pending JSON into `exhibits.ts` after your session ends.
   - Do NOT edit `src/lib/exhibits.ts` directly. Concurrent agents would conflict.
4. Verify by reading back your `index.html` and the pending JSON file.

The batch runner handles registry merge and build validation after your session ends.

### Path 2: MCP tools (interactive Cursor sessions)

If you have `exhibit_*` MCP tools available:

1. `exhibit_start_session` (slug auto-filled from dispatch context)
2. Build the exhibit in `public/exhibits/<slug>/`
3. `exhibit_register` with: `title`, `description`, `tags`, `turns`, `contextUtilization`
4. `exhibit_check_session`
5. `exhibit_audit_reads`
6. `npm run build`
7. `exhibit_end_session`

### Path 3: CLI commands (interactive fallback)

If MCP tools are not available and shell commands work:

1. `npm run exhibit:session:start -- --slug <slug>`
2. Build the exhibit in `public/exhibits/<slug>/`
3. `npm run exhibit:register -- --title "..." --description "..." --tags "tag1,tag2" --turns <n> --contextUtilization <n>`
4. `npm run exhibit:session:check`
5. `npm run exhibit:audit:reads -- --slug <slug>`
6. `npm run build`
7. `npm run exhibit:session:end`

## Context Utilization

Estimate `contextUtilization`: what percentage (0-100) of your context window you have used by the time you register. For example, if you've used roughly half, pass 50.

## Deliverable Expectations

- Exhibit is self-contained and responsive.
- Entry point exists at `public/exhibits/<slug>/index.html`.
- Registry entry has correct fields and uses `entryPoint: '/exhibits/<slug>/index.html'`.
- Set an explicit background color on `<html>` or `<body>`.
- Report what was built, files created, and any remaining concerns.
