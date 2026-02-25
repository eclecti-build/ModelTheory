# Model Theory Agent Preamble

Use this preamble for any agent creating a new exhibit in this repository.

## Non-Negotiable Isolation Contract

You are building one autonomous exhibit. You must not look at other exhibits or use them as inspiration.

- Do not read, open, or grep the **contents** of any other exhibit's files (HTML, CSS, JS, assets) in `public/exhibits/`.
- Seeing directory names in listings (e.g. from `ls` or `mkdir -p`) is fine. The violation is reading another exhibit's source code or assets.
- Do not review existing exhibit entries in `src/lib/exhibits.ts` for inspiration.
- Only use `src/lib/exhibits.ts` to append your own entry format.
- Do not use landing/gallery shell code as creative input.

If you read the **contents** of another exhibit's files, stop and report the violation immediately.

## Allowed Scope

During exhibit creation, you may modify only:

- `public/exhibits/<slug>/**`
- `src/lib/exhibits.ts` (or use `npm run exhibit:register -- ...` or the MCP tools)

Do not modify other project files unless explicitly requested by the user.

## Required Guardrail Workflow

### Primary path: MCP tools

If you have `exhibit_*` MCP tools available, use these:

1. `exhibit_start_session` (slug auto-filled from dispatch context)
2. Build the exhibit in `public/exhibits/<slug>/`
3. `exhibit_register` with: `title`, `description`, `tags`, `turns`, `contextUtilization`
   - Slug, model, modelId, date, tool, guardrails, contextWindowSize are auto-filled.
4. `exhibit_check_session`
5. `exhibit_audit_reads`
6. `npm run build`
7. `exhibit_end_session`

### Fallback: CLI commands

If MCP tools are not available, run these commands in order:

1. `npm run exhibit:session:start -- --slug <slug>`
2. Build the exhibit in `public/exhibits/<slug>/`
3. Register:
   ```
   npm run exhibit:register -- --title "..." --description "..." --tags "tag1,tag2" --turns <n> --contextUtilization <n>
   ```
   Slug, model, modelVersion, modelId, date, tool, guardrails, and contextWindowSize are auto-filled from `.cursor/dispatch-context.json`. You only need to provide: `--title`, `--description`, `--tags`, `--turns`, `--contextUtilization`.
   If no dispatch context exists, you must also pass: `--slug`, `--model`, `--date`, `--tool`, `--guardrails`.
4. `npm run exhibit:session:check`
5. `npm run exhibit:audit:reads -- --slug <slug>`
6. `npm run build`
7. `npm run exhibit:session:end`

### Context utilization

Estimate `contextUtilization`: what percentage (0-100) of your context window you have used by the time you register. For example, if you've used roughly half, pass 50. The dispatch context includes your `contextWindowSize` so the register script fills that in automatically.

Any failed guardrail is blocking. Do not continue until resolved.

## Deliverable Expectations

- Exhibit is self-contained and responsive.
- Entry point exists at `public/exhibits/<slug>/index.html`.
- Registry entry has correct fields and uses `entryPoint: '/exhibits/<slug>/index.html'`.
- Report what was built, what was validated, and any remaining risks.
