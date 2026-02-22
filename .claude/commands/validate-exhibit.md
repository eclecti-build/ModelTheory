# Validate Exhibit

Validate an exhibit in the Model Theory gallery. If a slug is provided as $ARGUMENTS, validate that specific exhibit. Otherwise, validate all registered exhibits.

## Validation Steps

1. **Read the registry** at `src/lib/exhibits.ts` and parse the exhibits array.

2. **For each exhibit to validate, check:**

   ### Registry Entry
   - `slug` is lowercase, hyphen-separated, URL-friendly (matches `/^[a-z0-9]+(-[a-z0-9]+)*$/`)
   - `title` is non-empty
   - `model` is non-empty
   - `description` is non-empty, 1-2 sentences
   - `date` is valid ISO format (YYYY-MM-DD)
   - `entryPoint` matches pattern `/exhibits/<slug>/index.html`
   - `tags` (if present) are lowercase strings

   ### Files
   - Directory `public/exhibits/<slug>/` exists
   - `index.html` exists at the entry point path (relative to `public/`)
   - If `thumbnail` is specified, the file exists
   - `index.html` has an explicit background color set on `<html>` or `<body>`
   - All local asset references in HTML/CSS/JS use relative paths (not absolute `/exhibits/...` paths)

   ### Build
   - Run `npm run build` and confirm it passes with no errors

   ### Isolation Guardrails
   - If an exhibit session is active, run `npm run exhibit:session:check`
   - Run `npm run exhibit:audit:reads -- --slug <slug>` (or provide `--transcript`)
   - Report any cross-exhibit read references as failures

3. **Report results** — list each check as pass/fail with details on any failures.

## What NOT to Do

- Do NOT modify any files — this is a read-only validation
- Do NOT fix issues automatically — report them for the user to decide
