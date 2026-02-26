(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true });

  const el = {
    reflexive: document.getElementById("reflexive"),
    symmetric: document.getElementById("symmetric"),
    transitive: document.getElementById("transitive"),
    commitBtn: document.getElementById("commitBtn"),
    randomBtn: document.getElementById("randomBtn"),
    clearEdgesBtn: document.getElementById("clearEdgesBtn"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    stats: document.getElementById("stats"),
    copyBtn: document.getElementById("copyBtn"),
    pasteBtn: document.getElementById("pasteBtn"),
    ioText: document.getElementById("ioText"),
    ioMsg: document.getElementById("ioMsg"),
    helpBtn: document.getElementById("helpBtn"),
    help: document.getElementById("help"),
  };

  const STORAGE_KEY = "mt_54p_mx6_state_v1";
  const MAX_NODES_SOFT = 80;

  let dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;
  let t0 = performance.now();

  let nodes = [];
  let nextId = 1;
  let edges = new Set(); // "a>b"
  let armed = null;

  let flags = { reflexive: false, symmetric: false, transitive: false };
  let closureDirty = true;
  let closure = {
    derivedSet: new Set(),
    impliedSet: new Set(),
    adds: 0,
    checks: { reflexiveOk: true, symmetricOk: true, transitiveOk: true },
    missing: { reflexive: 0, symmetric: 0 },
    heavy: false,
  };

  let drag = {
    active: false,
    id: null,
    dx: 0,
    dy: 0,
  };

  let press = null; // {x,y,id}

  let audio = {
    ctx: null,
    unlocked: false,
  };

  function msg(text) {
    el.ioMsg.textContent = text;
    window.clearTimeout(msg._t);
    msg._t = window.setTimeout(() => {
      if (el.ioMsg.textContent === text) el.ioMsg.textContent = "";
    }, 2200);
  }

  function ensureAudio() {
    if (audio.ctx) return audio.ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audio.ctx = new Ctx();
      return audio.ctx;
    } catch {
      return null;
    }
  }

  function blip(kind = "soft") {
    if (!audio.unlocked) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    const f = kind === "hard" ? 260 : kind === "edge" ? 320 : 440;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.7, now + 0.06);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(kind === "hard" ? 0.09 : 0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function key(a, b) {
    return `${a}>${b}`;
  }

  function parseKey(k) {
    const i = k.indexOf(">");
    return [Number(k.slice(0, i)), Number(k.slice(i + 1))];
  }

  function nodeLabel(id) {
    return id.toString(36).toUpperCase();
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(r.width));
    h = Math.max(1, Math.floor(r.height));
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    closureDirty = true;
  }

  function nearestNode(x, y) {
    let best = null;
    let bestD2 = Infinity;
    const r = 18;
    const rr = r * r;
    for (const n of nodes) {
      const dx = n.x - x;
      const dy = n.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr && d2 < bestD2) {
        best = n;
        bestD2 = d2;
      }
    }
    return best;
  }

  function addNode(x, y) {
    if (nodes.length >= 160) {
      msg("Too many nodes.");
      blip("hard");
      return;
    }
    const margin = 22;
    const nx = clamp(x, margin, w - margin);
    const ny = clamp(y, margin, h - margin);
    nodes.push({ id: nextId++, x: nx, y: ny });
    armed = nodes[nodes.length - 1].id;
    closureDirty = true;
    saveSoon();
    blip("soft");
  }

  function removeNode(id) {
    nodes = nodes.filter((n) => n.id !== id);
    const next = new Set();
    for (const e of edges) {
      const [a, b] = parseKey(e);
      if (a === id || b === id) continue;
      next.add(e);
    }
    edges = next;
    if (armed === id) armed = null;
    closureDirty = true;
    saveSoon();
    blip("hard");
  }

  function toggleEdge(a, b) {
    const k = key(a, b);
    if (edges.has(k)) edges.delete(k);
    else edges.add(k);
    closureDirty = true;
    saveSoon();
    blip("edge");
  }

  function clearEdges() {
    edges.clear();
    closureDirty = true;
    saveSoon();
    blip("hard");
  }

  function clearAll() {
    nodes = [];
    edges.clear();
    armed = null;
    nextId = 1;
    closureDirty = true;
    saveSoon();
    blip("hard");
  }

  function randomize() {
    const count = clamp(8 + Math.floor(Math.random() * 10), 4, 18);
    nodes = [];
    edges.clear();
    armed = null;
    nextId = 1;

    for (let i = 0; i < count; i++) {
      addNode(60 + (Math.random() * (w - 120)), 70 + (Math.random() * (h - 150)));
    }

    const ids = nodes.map((n) => n.id);
    const p = 0.14 + Math.random() * 0.12;
    for (const a of ids) {
      for (const b of ids) {
        if (Math.random() < p) edges.add(key(a, b));
      }
    }
    armed = ids[Math.floor(Math.random() * ids.length)] || null;
    closureDirty = true;
    saveSoon();
    blip("soft");
  }

  function buildIndex() {
    const ids = nodes.map((n) => n.id);
    const idx = new Map();
    for (let i = 0; i < ids.length; i++) idx.set(ids[i], i);
    return { ids, idx };
  }

  function computeClosure() {
    closureDirty = false;
    closure.heavy = nodes.length > MAX_NODES_SOFT && flags.transitive;

    const n = nodes.length;
    const { ids, idx } = buildIndex();

    const mat = Array.from({ length: n }, () => Array(n).fill(false));
    for (const e of edges) {
      const [a, b] = parseKey(e);
      const ia = idx.get(a);
      const ib = idx.get(b);
      if (ia == null || ib == null) continue;
      mat[ia][ib] = true;
    }

    if (flags.reflexive) {
      for (let i = 0; i < n; i++) mat[i][i] = true;
    }

    if (flags.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (mat[i][j]) mat[j][i] = true;
        }
      }
    }

    if (flags.transitive) {
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < n; i++) {
          if (!mat[i][k]) continue;
          for (let j = 0; j < n; j++) {
            if (mat[k][j]) mat[i][j] = true;
          }
        }
      }
    }

    const derivedSet = new Set();
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (mat[i][j]) derivedSet.add(key(ids[i], ids[j]));
      }
    }

    const impliedSet = new Set();
    for (const e of derivedSet) if (!edges.has(e)) impliedSet.add(e);

    closure.derivedSet = derivedSet;
    closure.impliedSet = impliedSet;
    closure.adds = impliedSet.size;

    closure.checks.reflexiveOk = checkReflexive();
    closure.checks.symmetricOk = checkSymmetric();
    closure.checks.transitiveOk = checkTransitive();
    closure.missing.reflexive = countMissingReflexive();
    closure.missing.symmetric = countMissingSymmetric();
  }

  function countMissingReflexive() {
    let m = 0;
    for (const n of nodes) {
      if (!edges.has(key(n.id, n.id))) m++;
    }
    return m;
  }

  function countMissingSymmetric() {
    let m = 0;
    for (const e of edges) {
      const [a, b] = parseKey(e);
      if (a === b) continue;
      if (!edges.has(key(b, a))) m++;
    }
    return m;
  }

  function checkReflexive() {
    return countMissingReflexive() === 0;
  }

  function checkSymmetric() {
    return countMissingSymmetric() === 0;
  }

  function checkTransitive() {
    const out = new Map();
    for (const n of nodes) out.set(n.id, new Set());
    for (const e of edges) {
      const [a, b] = parseKey(e);
      if (!out.has(a)) out.set(a, new Set());
      out.get(a).add(b);
    }
    for (const [a, bs] of out) {
      for (const b of bs) {
        const cs = out.get(b);
        if (!cs) continue;
        for (const c of cs) {
          if (!out.get(a).has(c)) return false;
        }
      }
    }
    return true;
  }

  function commitClosure() {
    if (closureDirty) computeClosure();
    edges = new Set(closure.derivedSet);
    closureDirty = true;
    saveSoon();
    blip("edge");
  }

  function statsText() {
    if (closureDirty) computeClosure();
    const n = nodes.length;
    const e = edges.size;
    const adds = closure.adds;

    const rs = flags.reflexive
      ? closure.checks.reflexiveOk
        ? "Reflexive ok"
        : `Reflexive needs ${closure.missing.reflexive}`
      : "Reflexive off";
    const ss = flags.symmetric
      ? closure.checks.symmetricOk
        ? "Symmetric ok"
        : `Symmetric needs ${closure.missing.symmetric}`
      : "Symmetric off";
    const ts = flags.transitive
      ? closure.checks.transitiveOk
        ? "Transitive ok"
        : "Transitive not yet"
      : "Transitive off";

    const warn = closure.heavy ? " (may lag)" : "";
    return `Nodes ${n} | Edges ${e} | Closure adds ${adds}${warn} | ${rs}, ${ss}, ${ts}`;
  }

  function serializeState() {
    const o = {
      v: 1,
      nextId,
      nodes: nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
      edges: Array.from(edges),
      flags: { ...flags },
    };
    return JSON.stringify(o);
  }

  function applyState(text) {
    let o;
    try {
      o = JSON.parse(text);
    } catch {
      msg("That did not parse as JSON.");
      blip("hard");
      return false;
    }
    if (!o || o.v !== 1 || !Array.isArray(o.nodes) || !Array.isArray(o.edges)) {
      msg("Wrong format.");
      blip("hard");
      return false;
    }
    const nn = [];
    let maxId = 0;
    for (const n of o.nodes) {
      if (!n || typeof n.id !== "number" || typeof n.x !== "number" || typeof n.y !== "number") continue;
      maxId = Math.max(maxId, n.id);
      nn.push({ id: n.id, x: n.x, y: n.y });
    }
    const es = new Set();
    for (const e of o.edges) {
      if (typeof e !== "string" || e.indexOf(">") === -1) continue;
      es.add(e);
    }
    nodes = nn;
    edges = es;
    nextId = typeof o.nextId === "number" ? Math.max(o.nextId, maxId + 1) : maxId + 1;

    if (o.flags && typeof o.flags === "object") {
      flags.reflexive = !!o.flags.reflexive;
      flags.symmetric = !!o.flags.symmetric;
      flags.transitive = !!o.flags.transitive;
      el.reflexive.checked = flags.reflexive;
      el.symmetric.checked = flags.symmetric;
      el.transitive.checked = flags.transitive;
    }

    armed = nodes.length ? nodes[0].id : null;
    closureDirty = true;
    saveSoon();
    blip("soft");
    msg("Loaded.");
    return true;
  }

  function copyState() {
    const text = serializeState();
    el.ioText.value = text;
    const doCopy = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          msg("Copied to clipboard.");
          return;
        }
      } catch {
        // fall through
      }
      el.ioText.focus();
      el.ioText.select();
      try {
        document.execCommand("copy");
        msg("Copied.");
      } catch {
        msg("Select and copy manually.");
      }
    };
    doCopy();
  }

  function pasteState() {
    const fromBox = el.ioText.value.trim();
    if (fromBox) {
      applyState(fromBox);
      return;
    }
    const doPaste = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const text = await navigator.clipboard.readText();
          if (!text.trim()) {
            msg("Clipboard was empty.");
            return;
          }
          applyState(text);
          return;
        }
      } catch {
        msg("Paste into the box first.");
      }
    };
    doPaste();
  }

  let savePending = false;
  function saveSoon() {
    if (savePending) return;
    savePending = true;
    window.setTimeout(() => {
      savePending = false;
      try {
        localStorage.setItem(STORAGE_KEY, serializeState());
      } catch {
        // ignore
      }
    }, 180);
  }

  function loadSaved() {
    try {
      const text = localStorage.getItem(STORAGE_KEY);
      if (text) applyState(text);
    } catch {
      // ignore
    }
  }

  function setFlagsFromUI() {
    flags.reflexive = !!el.reflexive.checked;
    flags.symmetric = !!el.symmetric.checked;
    flags.transitive = !!el.transitive.checked;
    closureDirty = true;
    saveSoon();
  }

  function drawGrid() {
    const step = 42;
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = "rgba(255,255,255,0.11)";
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    for (let x = 0; x <= w; x += step) {
      ctx.moveTo(x * dpr, 0);
      ctx.lineTo(x * dpr, h * dpr);
    }
    for (let y = 0; y <= h; y += step) {
      ctx.moveTo(0, y * dpr);
      ctx.lineTo(w * dpr, y * dpr);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawEdge(a, b, style, derivedSet) {
    const na = nodes.find((n) => n.id === a);
    const nb = nodes.find((n) => n.id === b);
    if (!na || !nb) return;

    const ax = na.x,
      ay = na.y;
    const bx = nb.x,
      by = nb.y;

    const r = 17;
    const bi = a !== b && derivedSet && derivedSet.has(key(b, a));
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const side = bi ? (a < b ? 1 : -1) : 0;
    const off = bi ? 7 * side : 0;

    ctx.save();
    ctx.strokeStyle = style.stroke;
    ctx.fillStyle = style.stroke;
    ctx.lineWidth = style.width * dpr;
    ctx.globalAlpha = style.alpha;
    if (style.dash) ctx.setLineDash(style.dash.map((v) => v * dpr));

    if (a === b) {
      const loopR = 12;
      const cx = ax + 12;
      const cy = ay - 14;
      ctx.beginPath();
      ctx.arc(cx * dpr, cy * dpr, loopR * dpr, 0.1, Math.PI * 2 - 0.1);
      ctx.stroke();

      const hx = cx + loopR * 0.95;
      const hy = cy;
      drawArrowHead(hx, hy, 1, 0, style);
      ctx.restore();
      return;
    }

    const sx = ax + ux * (r + 2) + px * off;
    const sy = ay + uy * (r + 2) + py * off;
    const ex = bx - ux * (r + 10) + px * off;
    const ey = by - uy * (r + 10) + py * off;

    ctx.beginPath();
    ctx.moveTo(sx * dpr, sy * dpr);
    ctx.lineTo(ex * dpr, ey * dpr);
    ctx.stroke();
    drawArrowHead(ex, ey, ux, uy, style);
    ctx.restore();
  }

  function drawArrowHead(x, y, ux, uy, style) {
    const size = style.head || 10;
    const px = -uy;
    const py = ux;
    const tipX = x;
    const tipY = y;
    const bX = x - ux * size;
    const bY = y - uy * size;
    const lX = bX + px * (size * 0.55);
    const lY = bY + py * (size * 0.55);
    const rX = bX - px * (size * 0.55);
    const rY = bY - py * (size * 0.55);
    ctx.beginPath();
    ctx.moveTo(tipX * dpr, tipY * dpr);
    ctx.lineTo(lX * dpr, lY * dpr);
    ctx.lineTo(rX * dpr, rY * dpr);
    ctx.closePath();
    ctx.fill();
  }

  function drawNode(n, now) {
    const r = 17;
    const isArmed = armed === n.id;

    if (isArmed) {
      const pulse = 0.55 + 0.45 * Math.sin((now - t0) * 0.006);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = `rgba(125,123,255,${0.35 + 0.25 * pulse})`;
      ctx.beginPath();
      ctx.arc(n.x * dpr, n.y * dpr, (r + 9 + 4 * pulse) * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const g = ctx.createRadialGradient(
      (n.x - 6) * dpr,
      (n.y - 8) * dpr,
      3 * dpr,
      n.x * dpr,
      n.y * dpr,
      (r + 8) * dpr
    );
    g.addColorStop(0, "rgba(255,255,255,0.20)");
    g.addColorStop(1, "rgba(255,255,255,0.06)");

    ctx.save();
    ctx.fillStyle = g;
    ctx.strokeStyle = isArmed ? "rgba(190,190,255,0.95)" : "rgba(255,255,255,0.22)";
    ctx.lineWidth = (isArmed ? 2.2 : 1.2) * dpr;
    ctx.beginPath();
    ctx.arc(n.x * dpr, n.y * dpr, r * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(233,233,242,0.92)";
    ctx.font = `${12 * dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(nodeLabel(n.id), n.x * dpr, n.y * dpr + 0.5 * dpr);
    ctx.restore();
  }

  function draw(now) {
    if (closureDirty) computeClosure();
    el.stats.textContent = statsText();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();

    const impliedStyle = {
      stroke: "rgba(125,123,255,0.9)",
      width: 1.3,
      alpha: 0.55,
      dash: [6, 6],
      head: 9,
    };
    const solidStyle = {
      stroke: "rgba(233,233,242,0.92)",
      width: 1.7,
      alpha: 0.9,
      dash: null,
      head: 10,
    };

    for (const e of closure.impliedSet) {
      const [a, b] = parseKey(e);
      drawEdge(a, b, impliedStyle, closure.derivedSet);
    }

    for (const e of edges) {
      const [a, b] = parseKey(e);
      drawEdge(a, b, solidStyle, closure.derivedSet);
    }

    for (const n of nodes) drawNode(n, now);

    if (!nodes.length) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "rgba(233,233,242,0.62)";
      ctx.font = `${13 * dpr}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Click to add nodes. Click node, then node, to add edges.", (w * 0.5) * dpr, (h * 0.55) * dpr);
      ctx.restore();
    }
  }

  function toCanvasCoords(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left),
      y: (e.clientY - r.top),
    };
  }

  function onPointerDown(e) {
    const p = toCanvasCoords(e);
    const hit = nearestNode(p.x, p.y);
    press = { x: p.x, y: p.y, id: hit ? hit.id : null };
    if (hit) {
      drag.active = true;
      drag.id = hit.id;
      drag.dx = hit.x - p.x;
      drag.dy = hit.y - p.y;
    } else {
      drag.active = false;
      drag.id = null;
    }
    canvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!drag.active || drag.id == null) return;
    const p = toCanvasCoords(e);
    const hit = nodes.find((n) => n.id === drag.id);
    if (!hit) return;
    const margin = 22;
    hit.x = clamp(p.x + drag.dx, margin, w - margin);
    hit.y = clamp(p.y + drag.dy, margin, h - margin);
    closureDirty = true;
    saveSoon();
  }

  function onPointerUp(e) {
    const p = toCanvasCoords(e);
    const moved = press ? Math.hypot(p.x - press.x, p.y - press.y) : 999;
    const wasDrag = moved > 4;
    const hit = nearestNode(p.x, p.y);

    if (!wasDrag) {
      if (hit) {
        if (armed == null) {
          armed = hit.id;
          blip("soft");
        } else {
          toggleEdge(armed, hit.id);
          armed = hit.id;
        }
      } else {
        addNode(p.x, p.y);
      }
    }

    drag.active = false;
    drag.id = null;
    press = null;
    canvas.releasePointerCapture(e.pointerId);
  }

  function onKeyDown(e) {
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const inText = tag === "TEXTAREA" || tag === "INPUT";
    if (inText) return;

    const k = e.key.toLowerCase();
    if (k === "escape") {
      armed = null;
      blip("soft");
      return;
    }

    if (k === "delete" || k === "backspace") {
      if (armed != null) removeNode(armed);
      return;
    }

    if (k === "x") {
      clearAll();
      return;
    }
    if (k === "c") {
      clearEdges();
      return;
    }
    if (k === "r") {
      randomize();
      return;
    }

    if (k === "1") {
      el.reflexive.checked = !el.reflexive.checked;
      setFlagsFromUI();
      return;
    }
    if (k === "2") {
      el.symmetric.checked = !el.symmetric.checked;
      setFlagsFromUI();
      return;
    }
    if (k === "3") {
      el.transitive.checked = !el.transitive.checked;
      setFlagsFromUI();
      return;
    }
  }

  function tick(now) {
    draw(now);
    requestAnimationFrame(tick);
  }

  function wireUI() {
    el.reflexive.addEventListener("change", setFlagsFromUI);
    el.symmetric.addEventListener("change", setFlagsFromUI);
    el.transitive.addEventListener("change", setFlagsFromUI);

    el.commitBtn.addEventListener("click", () => commitClosure());
    el.randomBtn.addEventListener("click", () => randomize());
    el.clearEdgesBtn.addEventListener("click", () => clearEdges());
    el.clearAllBtn.addEventListener("click", () => clearAll());

    el.copyBtn.addEventListener("click", () => copyState());
    el.pasteBtn.addEventListener("click", () => pasteState());

    el.helpBtn.addEventListener("click", () => {
      el.help.open = !el.help.open;
      el.helpBtn.setAttribute("aria-expanded", el.help.open ? "true" : "false");
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", resize);

    // User gesture unlock for audio
    window.addEventListener(
      "pointerdown",
      () => {
        audio.unlocked = true;
        const ac = ensureAudio();
        if (ac && ac.state === "suspended") ac.resume().catch(() => {});
      },
      { once: true }
    );
  }

  function boot() {
    resize();
    wireUI();
    loadSaved();
    if (!nodes.length) {
      // A small default so it is not empty if autosave is blocked.
      addNode(w * 0.35, h * 0.45);
      addNode(w * 0.62, h * 0.52);
      edges.add(key(nodes[0].id, nodes[1].id));
      armed = nodes[0].id;
      closureDirty = true;
      saveSoon();
    }
    requestAnimationFrame(tick);
  }

  boot();
})();
