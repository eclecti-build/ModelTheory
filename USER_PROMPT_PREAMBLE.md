You are creating one new exhibit in this repo.

Required first step:
1) Read `AGENTS.md` and follow it exactly.

Assigned slug: `yih-g5n`
Model: Claude
Model version: Sonnet 4.6
Model ID: claude-sonnet-4-6
Tool: cursor
Guardrails: true
Date: 2026-02-23
Context window: 200,000 tokens (~200k)

Rules:
- Do not read/search any other exhibit directories.
- Only modify:
  - `public/exhibits/yih-g5n/**`
  - `src/lib/exhibits.ts` (or use the register command/tool)
- If any guardrail fails, stop and report.

## Workflow

### If you have `exhibit_*` MCP tools (primary path):

1) `exhibit_start_session` (no args needed, slug comes from dispatch context)
2) Build exhibit at `public/exhibits/yih-g5n/`
3) `exhibit_register` with: title, description, tags, turns, contextUtilization
4) `exhibit_check_session`
5) `exhibit_audit_reads`
6) `npm run build`
7) `exhibit_end_session`

### Otherwise (CLI fallback):

1) `npm run exhibit:session:start -- --slug yih-g5n`
2) Build exhibit at `public/exhibits/yih-g5n/`
3) Register: `npm run exhibit:register -- --title "..." --description "..." --tags "..." --turns <n> --contextUtilization <n>`
   Slug, model, modelId, date, tool, guardrails are auto-filled from `.cursor/dispatch-context.json`.
4) `npm run exhibit:session:check`
5) `npm run exhibit:audit:reads -- --slug yih-g5n`
6) `npm run build`
7) `npm run exhibit:session:end`

## Context utilization

Estimate `contextUtilization`: what percentage (0-100) of your 200,000-token context window you have used by the time you register. This is your self-reported estimate. For example, if you've used roughly half your context, pass 50.

Output format:
- What you built
- Validation results for each command
- Any residual risks
