# Batch Pipeline Blocker: `agent --force` Does Not Auto-Approve Shell Commands

## Status: RESOLVED (2026-02-25)

**Resolution:** Restructured the batch preamble to be entirely shell-free. Agents now use only file read/write/edit/glob tools. No shell commands are attempted. The batch script handles build validation after each agent session.

See "Resolution Details" at the bottom for the full fix.

---

## Original Problem

The automated batch exhibit pipeline (`scripts/batch.mjs`) could not run because the Cursor Agent CLI's `--force` flag does not actually auto-approve shell tool calls in headless (`--print`) mode. The agent hangs indefinitely waiting for interactive approval that can never arrive.

## Symptoms

- Agent process starts, reads files (read tool works fine), begins thinking
- On first shell tool call (e.g. `npm run exhibit:session:start`), emits `tool_call` with `subtype: "started"` and then **never emits `subtype: "completed"`**
- Process hangs until timeout kills it
- No exhibit files are ever created
- The `init` event always reports `"permissionMode": "default"` regardless of `--force`/`--yolo` flags

## Root Cause

The `--force` (`-f`) and `--yolo` flags in Cursor Agent CLI version `2026.02.13-41ac335` do not change the permission mode for shell tool calls. Evidence:

```jsonc
// Init event always shows this, even with --force --yolo --trust --sandbox disabled:
{"type":"system","subtype":"init","permissionMode":"default"}

// Shell tool calls always show this:
{"tool_call":{"shellToolCall":{"args":{"skipApproval":false}}}}
```

**Tested flags that did NOT work**:
- `--force` / `-f`
- `--yolo`
- `--sandbox disabled`
- `--trust`
- `CURSOR_FORCE_ALLOW=1` env var
- Direct Node binary call (bypassing .cmd/.ps1 wrappers)
- Multiple models (GPT-5.3 Codex, Gemini 3 Flash)

**Tool calls that DO work in headless mode (no approval needed)**:
- `readToolCall` (file reads)
- `globToolCall` (file search)
- `editToolCall` (file write/create)

**Tool calls that DO NOT work (hang forever)**:
- `shellToolCall` (any terminal/shell command)

## Agent CLI Details

- **Binary location**: `C:\Users\seans\AppData\Local\cursor-agent\agent.cmd`
- **Version**: `2026.02.13-41ac335` (latest as of 2026-02-25)
- **Wrapper chain**: `agent.cmd` (batch) -> `cursor-agent.ps1` (PowerShell) -> `node.exe index.js`

## Resolution Details

### What changed

1. **`scripts/batch.mjs` `buildPreamble()`**: Rewritten to generate a shell-free preamble. The preamble now:
   - Opens with `CRITICAL: Do NOT run any shell commands` warning
   - Instructs agents to use only file read/write/edit/glob tools
   - Provides the exact TypeScript registry entry format with pre-filled metadata
   - Removes all references to `npm run` commands, MCP tools, and session guardrails
   - Tells agents to read `CLAUDE.md` for technical details instead of running guardrail scripts

2. **`AGENTS.md`**: Updated with three workflow paths in priority order:
   - Path 1: Headless/batch mode (file tools only, no shell)
   - Path 2: MCP tools (interactive Cursor sessions)
   - Path 3: CLI commands (interactive fallback)

3. **`scripts/batch.mjs`**: Added `reset` command to handle stalled "running" items. Updated `retry` to also reset "running" items (not just "failed").

### What we traded off

- Agents no longer run the guardrail npm scripts (session start/end, audit reads, check session) during batch runs. The batch script's `verifyCompletion()` check (index.html exists + registry entry present) and final `npm run build` serve as the validation layer instead.
- Interactive Cursor sessions still have the full guardrail workflow available (MCP tools or CLI commands).

### Test result

Gemini 3 Flash completed "Primordial Automata" exhibit in ~2 minutes via the shell-free preamble. Created 3 files, registered in exhibits.ts, build passed.

## Reproduce the original bug

```bash
agent --print --force --trust --output-format stream-json --model gemini-3-flash "Run: echo hello"
```

Expected: agent runs `echo hello` and exits.
Actual: agent hangs after emitting `tool_call started` for the shell command.

This bug should be reported to the Cursor team. The `--force` flag is documented as "Force allow commands unless explicitly denied" but has no effect on `shellToolCall.skipApproval` in `--print` mode.
