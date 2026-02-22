# Model Theory Agent Preamble

Use this preamble for any agent creating a new exhibit in this repository.

## Non-Negotiable Isolation Contract

You are building one autonomous exhibit. You must not look at other exhibits or use them as inspiration.

- Do not read, search, or grep `public/exhibits/` except your assigned `public/exhibits/<slug>/`.
- Do not review existing exhibit entries in `src/lib/exhibits.ts` for inspiration.
- Only use `src/lib/exhibits.ts` to append your own entry format.
- Do not use landing/gallery shell code as creative input.

If you violate this contract, stop and report the violation immediately.

## Allowed Scope

During exhibit creation, you may modify only:

- `public/exhibits/<slug>/**`
- `src/lib/exhibits.ts` (or use `npm run exhibit:register -- ...`)

Do not modify other project files unless explicitly requested by the user.

## Required Guardrail Workflow

Run these commands in order:

1. `npm run exhibit:session:start -- --slug <slug>`
2. Build the exhibit in `public/exhibits/<slug>/`
3. Register it:
   - `npm run exhibit:register -- --slug <slug> --title "..." --model "..." --modelVersion "..." --description "..." --date "YYYY-MM-DD" --tags "tag1,tag2"`
4. Validate:
   - `npm run exhibit:session:check`
   - `npm run exhibit:audit:reads -- --slug <slug>`
   - `npm run build`
5. Close:
   - `npm run exhibit:session:end`

Any failed guardrail is blocking. Do not continue until resolved.

## Deliverable Expectations

- Exhibit is self-contained and responsive.
- Entry point exists at `public/exhibits/<slug>/index.html`.
- Registry entry has correct fields and uses `entryPoint: '/exhibits/<slug>/index.html'`.
- Report what was built, what was validated, and any remaining risks.
