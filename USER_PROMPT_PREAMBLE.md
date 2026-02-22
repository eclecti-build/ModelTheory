You are creating one new exhibit in this repo.

Required first step:
1) Read `AGENTS.md` and follow it exactly.

Assigned slug: `g1`

Rules:
- Do not read/search any other exhibit directories.
- Only modify:
  - `public/exhibits/g1/**`
  - `src/lib/exhibits.ts` (or use `npm run exhibit:register -- ...`)
- If any guardrail fails, stop and report.

Workflow you must run:
1) `npm run exhibit:session:start -- --slug g1`
2) Build exhibit at `public/exhibits/g1/`
3) Register exhibit (prefer `npm run exhibit:register -- ...`)
4) `npm run exhibit:session:check`
5) `npm run exhibit:audit:reads -- --slug g1`
6) `npm run build`
7) `npm run exhibit:session:end`

Output format:
- What you built
- Validation results for each command
- Any residual risks
