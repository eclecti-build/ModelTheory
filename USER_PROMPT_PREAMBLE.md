You are creating one new exhibit in this repo.

Required first step:
1) Read `AGENTS.md` and follow it exactly.

Assigned slug: `a7e-nsq`
Model: Gemini
Model version: 3 Pro
Model ID: gemini-3-pro
Tool: cursor
Guardrails: true
Date: 2026-02-22
Context window: 1,000,000 tokens (~1000k)

Rules:
- Do not read/search any other exhibit directories.
- Only modify:
  - `public/exhibits/a7e-nsq/**`
  - `src/lib/exhibits.ts` (or use the register command/tool)
- If any guardrail fails, stop and report.

## Workflow

### If you have `exhibit_*` MCP tools (primary path):

1) `exhibit_start_session` (no args needed, slug comes from dispatch context)
2) Build exhibit at `public/exhibits/a7e-nsq/`
3) `exhibit_register` with: title, description, tags, turns, contextUsed
4) `exhibit_check_session`
5) `exhibit_audit_reads`
6) `npm run build`
7) `exhibit_end_session`

### Otherwise (CLI fallback):

1) `npm run exhibit:session:start -- --slug a7e-nsq`
2) Build exhibit at `public/exhibits/a7e-nsq/`
3) Register: `npm run exhibit:register -- --title "..." --description "..." --tags "..." --turns <n> --contextUsed <n>`
   Slug, model, modelId, date, tool, guardrails are auto-filled from `.cursor/dispatch-context.json`.
4) `npm run exhibit:session:check`
5) `npm run exhibit:audit:reads -- --slug a7e-nsq`
6) `npm run build`
7) `npm run exhibit:session:end`

## Context utilization

Estimate `contextUsed`: how many tokens of your 1,000,000-token context window you have consumed by the time you register. This is your self-reported estimate.

Output format:
- What you built
- Validation results for each command
- Any residual risks
