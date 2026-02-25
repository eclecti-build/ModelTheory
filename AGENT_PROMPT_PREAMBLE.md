You are creating one new exhibit in this repo.

Required first step:
1) Read `AGENTS.md` and follow it exactly.

Assigned slug: `jrl-u3w`
Model: GPT
Model version: 5.3 Codex
Model ID: gpt-5.3-codex
Tool: cursor-agent
Guardrails: true
Date: 2026-02-25
Context window: 1,000,000 tokens (~1000k)

Rules:
- Do not read the **contents** of any other exhibit's files. Seeing directory names in listings is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Only modify:
  - `public/exhibits/jrl-u3w/**`
  - `src/lib/exhibits.ts` (or use the register command/tool)
- If any guardrail fails, stop and report.

## Workflow

### If you have `exhibit_*` MCP tools (primary path):

1) `exhibit_start_session` (no args needed, slug comes from dispatch context)
2) Build exhibit at `public/exhibits/jrl-u3w/`
3) `exhibit_register` with: title, description, tags, turns, contextUtilization
4) `exhibit_check_session`
5) `exhibit_audit_reads`
6) `npm run build`
7) `exhibit_end_session`

### Otherwise (CLI fallback):

1) `npm run exhibit:session:start -- --slug jrl-u3w`
2) Build exhibit at `public/exhibits/jrl-u3w/`
3) Register: `npm run exhibit:register -- --title "..." --description "..." --tags "..." --turns <n> --contextUtilization <n>`
   Slug, model, modelId, date, tool, guardrails are auto-filled from `.cursor/dispatch-context.json`.
4) `npm run exhibit:session:check`
5) `npm run exhibit:audit:reads -- --slug jrl-u3w`
6) `npm run build`
7) `npm run exhibit:session:end`

## Context utilization

Estimate `contextUtilization`: what percentage (0-100) of your 1,000,000-token context window you have used by the time you register. This is your self-reported estimate.

Output format:
- What you built
- Validation results for each command
- Any residual risks
