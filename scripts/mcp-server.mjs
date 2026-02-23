#!/usr/bin/env node
/**
 * Model Theory MCP server (stdio transport).
 * Wraps exhibit workflow tools for Cursor agents.
 * No external dependencies. Manual JSON-RPC over Content-Length framed stdio.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';

const CONTEXT_PATH = resolve('.cursor/dispatch-context.json');

// ─── Dispatch context ──────────────────────────────────

function loadContext() {
  if (!existsSync(CONTEXT_PATH)) return null;
  try {
    return JSON.parse(readFileSync(CONTEXT_PATH, 'utf8'));
  } catch {
    return null;
  }
}

// ─── Shell helpers ─────────────────────────────────────

function shellEscape(str) {
  return `'${String(str).replace(/'/g, "'\\''")}'`;
}

function run(command) {
  try {
    const stdout = execSync(command, { encoding: 'utf8', timeout: 60000 });
    return { ok: true, output: stdout.trimEnd() };
  } catch (err) {
    const output = (err.stdout || '') + (err.stderr || '');
    return { ok: false, output: output.trimEnd() || err.message };
  }
}

// ─── Tool definitions ──────────────────────────────────

const TOOLS = [
  {
    name: 'exhibit_get_dispatch_context',
    description: 'Returns the current dispatch context (slug, model, date, contextWindowSize, etc.)',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'exhibit_start_session',
    description: 'Start an exhibit isolation session. Slug is read from dispatch context.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'exhibit_register',
    description: 'Register the exhibit in the gallery. Slug, model, date, tool, guardrails are auto-filled from dispatch context.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Display title for the exhibit' },
        description: { type: 'string', description: 'Brief description (1-2 sentences)' },
        tags: { type: 'string', description: 'Comma-separated tags (e.g. "interactive,generative")' },
        turns: { type: 'number', description: 'Number of agentic round-trips' },
        contextUtilization: { type: 'number', description: 'Estimated context window usage as a percentage (0-100)' },
      },
      required: ['title', 'description'],
    },
  },
  {
    name: 'exhibit_check_session',
    description: 'Check that all file changes are within the allowed scope.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'exhibit_audit_reads',
    description: 'Audit file reads for isolation violations. Slug is read from dispatch context.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'exhibit_end_session',
    description: 'End the exhibit isolation session (runs check first).',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
];

// ─── Tool handlers ─────────────────────────────────────

function handleTool(name, params) {
  const ctx = loadContext();

  switch (name) {
    case 'exhibit_get_dispatch_context': {
      if (!ctx) return { isError: true, content: [{ type: 'text', text: 'No dispatch context found at .cursor/dispatch-context.json' }] };
      return { content: [{ type: 'text', text: JSON.stringify(ctx, null, 2) }] };
    }

    case 'exhibit_start_session': {
      if (!ctx?.slug) return { isError: true, content: [{ type: 'text', text: 'No slug in dispatch context. Run dispatch first.' }] };
      const result = run(`node scripts/exhibit-session.mjs start --slug ${shellEscape(ctx.slug)}`);
      return { isError: !result.ok, content: [{ type: 'text', text: result.output }] };
    }

    case 'exhibit_register': {
      if (!ctx) return { isError: true, content: [{ type: 'text', text: 'No dispatch context found. Run dispatch first.' }] };
      const parts = ['node scripts/register-exhibit.mjs'];
      parts.push(`--title ${shellEscape(params.title)}`);
      parts.push(`--description ${shellEscape(params.description)}`);
      if (params.tags) parts.push(`--tags ${shellEscape(params.tags)}`);
      if (params.turns != null) parts.push(`--turns ${Number(params.turns)}`);
      if (params.contextUtilization != null) parts.push(`--contextUtilization ${Number(params.contextUtilization)}`);
      const result = run(parts.join(' '));
      return { isError: !result.ok, content: [{ type: 'text', text: result.output }] };
    }

    case 'exhibit_check_session': {
      const result = run('node scripts/exhibit-session.mjs check');
      return { isError: !result.ok, content: [{ type: 'text', text: result.output }] };
    }

    case 'exhibit_audit_reads': {
      if (!ctx?.slug) return { isError: true, content: [{ type: 'text', text: 'No slug in dispatch context. Run dispatch first.' }] };
      const result = run(`node scripts/exhibit-audit-reads.mjs --slug ${shellEscape(ctx.slug)}`);
      return { isError: !result.ok, content: [{ type: 'text', text: result.output }] };
    }

    case 'exhibit_end_session': {
      const result = run('node scripts/exhibit-session.mjs end');
      return { isError: !result.ok, content: [{ type: 'text', text: result.output }] };
    }

    default:
      return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
  }
}

// ─── JSON-RPC / MCP stdio transport ────────────────────

function sendResponse(id, result) {
  const response = { jsonrpc: '2.0', id, result };
  const body = JSON.stringify(response);
  const header = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n`;
  process.stdout.write(header + body);
}

function sendError(id, code, message) {
  const response = { jsonrpc: '2.0', id, error: { code, message } };
  const body = JSON.stringify(response);
  const header = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n`;
  process.stdout.write(header + body);
}

function sendNotification(method, params) {
  const msg = { jsonrpc: '2.0', method, params };
  const body = JSON.stringify(msg);
  const header = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n`;
  process.stdout.write(header + body);
}

function handleMessage(msg) {
  const { id, method, params } = msg;

  switch (method) {
    case 'initialize':
      sendResponse(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'modeltheory-exhibit', version: '1.0.0' },
      });
      break;

    case 'notifications/initialized':
      // Client acknowledgement, no response needed
      break;

    case 'tools/list':
      sendResponse(id, { tools: TOOLS });
      break;

    case 'tools/call': {
      const result = handleTool(params.name, params.arguments || {});
      sendResponse(id, result);
      break;
    }

    default:
      if (id !== undefined) {
        sendError(id, -32601, `Method not found: ${method}`);
      }
  }
}

// ─── Stdin buffer / Content-Length parser ───────────────

let buffer = Buffer.alloc(0);

function processBuffer() {
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) break;

    const header = buffer.slice(0, headerEnd).toString('utf8');
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) {
      // Skip malformed header
      buffer = buffer.slice(headerEnd + 4);
      continue;
    }

    const contentLength = parseInt(match[1], 10);
    const bodyStart = headerEnd + 4;

    if (buffer.length < bodyStart + contentLength) break; // incomplete body

    const body = buffer.slice(bodyStart, bodyStart + contentLength).toString('utf8');
    buffer = buffer.slice(bodyStart + contentLength);

    try {
      const msg = JSON.parse(body);
      handleMessage(msg);
    } catch {
      // Ignore malformed JSON
    }
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  processBuffer();
});

process.stdin.on('end', () => {
  process.exit(0);
});
