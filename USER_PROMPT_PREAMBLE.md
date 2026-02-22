You are creating one new exhibit in this repo.

Required first step:
1) Read `AGENTS.md` and follow it exactly.

Assigned slug: `codex-theory`

Rules:
- Do not read/search any other exhibit directories.
- Only modify:
  - `public/exhibits/codex-theory/**`
  - `src/lib/exhibits.ts` (or use `npm run exhibit:register -- ...`)
- If any guardrail fails, stop and report.

Workflow you must run:
1) `npm run exhibit:session:start -- --slug codex-theory`
2) Build exhibit at `public/exhibits/codex-theory/`
3) Register exhibit (prefer `npm run exhibit:register -- ...`)
4) `npm run exhibit:session:check`
5) `npm run exhibit:audit:reads -- --slug codex-theory`
6) `npm run build`
7) `npm run exhibit:session:end`

Output format:
- What you built
- Validation results for each command
- Any residual risks
