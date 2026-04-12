(() => {
  "use strict";

  const canvas = document.getElementById("scene");
  const hud = document.getElementById("hud");
  const modeLabel = document.getElementById("modeLabel");
  const nodeCount = document.getElementById("nodeCount");
  const selectedLabel = document.getElementById("selectedLabel");
  const relaxToggle = document.getElementById("relaxToggle");
  const sentenceList = document.getElementById("sentenceList");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });

  const STORAGE_KEY = "exhibit-5di-byv:model:v1";

  const view = {
    x: 0,
    y: 0,
    scale: 1,
  };

  const state = {
    mode: "add", // add | select | connect
    relax: true,
    nodes: /** @type {{id:string,label:string,x:number,y:number,vx:number,vy:number}[]} */ ([]),
    edges: /** @type {{from:string,to:string}[]} */ ([]),
    selectedId: /** @type {string|null} */ (null),
    hoverId: /** @type {string|null} */ (null),
    connectFromId: /** @type {string|null} */ (null),
    dragging: /** @type {null | {kind:"node"|"pan", id?:string, dx:number, dy:number, vx:number, vy:number}} */ (null),
    nextLabelIndex: 0,
    dirtyUI: true,
  };

  const metrics = {
    cssW: 0,
    cssH: 0,
    dpr: 1,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function uid() {
    return Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  }

  function labelFor(i) {
    const alphabet = "abcdefghijklmnopqrstuvwxyz";
    if (i < alphabet.length) return alphabet[i];
    const q = Math.floor(i / alphabet.length);
    const r = i % alphabet.length;
    return `${alphabet[r]}${q}`;
  }

  function setMode(mode) {
    state.mode = mode;
    state.connectFromId = null;
    state.dirtyUI = true;
    toast(mode === "add" ? "Add points by clicking." : mode === "select" ? "Drag points to move them." : "Click two points to connect them.");
    syncModeButtons();
  }

  function syncModeButtons() {
    for (const btn of document.querySelectorAll('[data-action="mode"]')) {
      const m = btn.getAttribute("data-mode");
      btn.classList.toggle("is-active", m === state.mode);
      btn.setAttribute("aria-pressed", String(m === state.mode));
    }
  }

  function toast(text) {
    hud.textContent = text;
    hud.classList.add("is-on");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => hud.classList.remove("is-on"), 1700);
  }
  toast._t = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    metrics.cssW = Math.max(1, Math.floor(rect.width));
    metrics.cssH = Math.max(1, Math.floor(rect.height));
    metrics.dpr = clamp(window.devicePixelRatio || 1, 1, 2);

    canvas.width = Math.floor(metrics.cssW * metrics.dpr);
    canvas.height = Math.floor(metrics.cssH * metrics.dpr);
    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  }

  function worldToScreen(x, y) {
    return {
      x: (x - view.x) * view.scale + metrics.cssW / 2,
      y: (y - view.y) * view.scale + metrics.cssH / 2,
    };
  }

  function screenToWorld(x, y) {
    return {
      x: (x - metrics.cssW / 2) / view.scale + view.x,
      y: (y - metrics.cssH / 2) / view.scale + view.y,
    };
  }

  function nodeRadius() {
    return 18;
  }

  function findNodeAtScreen(sx, sy) {
    let best = null;
    let bestD2 = Infinity;
    const r = nodeRadius() * view.scale;
    const r2 = r * r;
    for (const n of state.nodes) {
      const p = worldToScreen(n.x, n.y);
      const dx = sx - p.x;
      const dy = sy - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2 && d2 < bestD2) {
        best = n;
        bestD2 = d2;
      }
    }
    return best;
  }

  function edgeKey(from, to) {
    return `${from}→${to}`;
  }

  function edgeSet() {
    const s = new Set();
    for (const e of state.edges) s.add(edgeKey(e.from, e.to));
    return s;
  }

  function addEdge(from, to) {
    const key = edgeKey(from, to);
    for (const e of state.edges) {
      if (edgeKey(e.from, e.to) === key) return false;
    }
    state.edges.push({ from, to });
    state.dirtyUI = true;
    return true;
  }

  function removeSelected() {
    if (!state.selectedId) return;
    const id = state.selectedId;
    const beforeN = state.nodes.length;
    state.nodes = state.nodes.filter((n) => n.id !== id);
    state.edges = state.edges.filter((e) => e.from !== id && e.to !== id);
    state.selectedId = null;
    state.connectFromId = null;
    state.dirtyUI = true;
    if (state.nodes.length !== beforeN) toast("Removed.");
  }

  function clearEdges() {
    const had = state.edges.length;
    state.edges = [];
    state.connectFromId = null;
    state.dirtyUI = true;
    if (had) toast("Edges cleared.");
  }

  function resetView() {
    if (state.nodes.length === 0) {
      view.x = 0;
      view.y = 0;
      view.scale = 1;
      toast("Centered.");
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of state.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x);
      maxY = Math.max(maxY, n.y);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    view.x = cx;
    view.y = cy;
    const pad = 160;
    const w = Math.max(1, maxX - minX + pad);
    const h = Math.max(1, maxY - minY + pad);
    const sx = metrics.cssW / w;
    const sy = metrics.cssH / h;
    view.scale = clamp(Math.min(sx, sy), 0.45, 1.35);
    toast("Centered.");
  }

  function save() {
    const payload = {
      v: 1,
      view: { x: view.x, y: view.y, scale: view.scale },
      nextLabelIndex: state.nextLabelIndex,
      nodes: state.nodes.map((n) => ({ ...n })),
      edges: state.edges.map((e) => ({ ...e })),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      toast("Saved to this browser.");
    } catch {
      toast("Could not save here.");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        toast("Nothing saved yet.");
        return;
      }
      const p = JSON.parse(raw);
      if (!p || p.v !== 1) {
        toast("Saved data did not match.");
        return;
      }
      state.nodes = Array.isArray(p.nodes) ? p.nodes : [];
      state.edges = Array.isArray(p.edges) ? p.edges : [];
      state.nextLabelIndex = typeof p.nextLabelIndex === "number" ? p.nextLabelIndex : state.nodes.length;
      view.x = p.view?.x ?? 0;
      view.y = p.view?.y ?? 0;
      view.scale = clamp(p.view?.scale ?? 1, 0.25, 2.2);
      state.selectedId = null;
      state.connectFromId = null;
      state.dirtyUI = true;
      toast("Loaded.");
    } catch {
      toast("Could not load saved data.");
    }
  }

  function preset(kind) {
    state.nodes = [];
    state.edges = [];
    state.selectedId = null;
    state.connectFromId = null;
    state.nextLabelIndex = 0;
    view.x = 0;
    view.y = 0;
    view.scale = 1;

    if (kind === "empty") {
      state.dirtyUI = true;
      toast("Cleared.");
      return;
    }

    const count = kind === "chain" ? 9 : 10;
    const spread = 300;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const x = kind === "chain" ? (t - 0.5) * spread * 1.4 : (Math.random() - 0.5) * spread * 1.4;
      const y = kind === "chain" ? (Math.sin(t * Math.PI * 2) * 0.25) * spread : (Math.random() - 0.5) * spread;
      state.nodes.push({
        id: uid(),
        label: labelFor(state.nextLabelIndex++),
        x,
        y,
        vx: 0,
        vy: 0,
      });
    }

    if (kind === "chain") {
      for (let i = 0; i < state.nodes.length - 1; i++) {
        addEdge(state.nodes[i].id, state.nodes[i + 1].id);
      }
      toast("A simple chain.");
    } else {
      for (let i = 0; i < state.nodes.length; i++) {
        for (let j = 0; j < state.nodes.length; j++) {
          if (i === j) continue;
          if (Math.random() < 0.16) addEdge(state.nodes[i].id, state.nodes[j].id);
        }
      }
      toast("Random graph.");
    }
    state.dirtyUI = true;
    resetView();
  }

  function closure(kind) {
    if (kind === "sym") {
      const add = [];
      const have = edgeSet();
      for (const e of state.edges) {
        const k = edgeKey(e.to, e.from);
        if (!have.has(k)) add.push({ from: e.to, to: e.from });
      }
      if (add.length) state.edges.push(...add);
      state.dirtyUI = true;
      toast(add.length ? "Added reverse edges." : "Already symmetric enough.");
      return;
    }

    if (kind === "removeLoops") {
      const before = state.edges.length;
      state.edges = state.edges.filter((e) => e.from !== e.to);
      state.dirtyUI = true;
      toast(before !== state.edges.length ? "Removed loops." : "No loops to remove.");
      return;
    }

    if (kind === "addLoops") {
      const have = edgeSet();
      let added = 0;
      for (const n of state.nodes) {
        const k = edgeKey(n.id, n.id);
        if (!have.has(k)) {
          state.edges.push({ from: n.id, to: n.id });
          added++;
        }
      }
      state.dirtyUI = true;
      toast(added ? "Added loops." : "Loops already present.");
      return;
    }

    if (kind === "trans") {
      const ids = state.nodes.map((n) => n.id);
      const idx = new Map(ids.map((id, i) => [id, i]));
      const n = ids.length;
      const reach = Array.from({ length: n }, () => Array(n).fill(false));
      for (let i = 0; i < n; i++) reach[i][i] = false;
      for (const e of state.edges) {
        const i = idx.get(e.from);
        const j = idx.get(e.to);
        if (i != null && j != null) reach[i][j] = true;
      }

      // Floyd-Warshall, small n only
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < n; i++) {
          if (!reach[i][k]) continue;
          for (let j = 0; j < n; j++) {
            if (reach[i][j]) continue;
            if (reach[k][j]) reach[i][j] = true;
          }
        }
      }

      const have = edgeSet();
      let added = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!reach[i][j]) continue;
          const k = edgeKey(ids[i], ids[j]);
          if (!have.has(k)) {
            state.edges.push({ from: ids[i], to: ids[j] });
            have.add(k);
            added++;
          }
        }
      }
      state.dirtyUI = true;
      toast(added ? `Added ${added} implied edges.` : "Already transitive enough.");
      return;
    }
  }

  function buildAdj() {
    const out = new Map();
    for (const n of state.nodes) out.set(n.id, new Set());
    for (const e of state.edges) {
      if (!out.has(e.from)) continue;
      out.get(e.from).add(e.to);
    }
    return out;
  }

  function updateSentences() {
    const out = buildAdj();
    const byId = new Map(state.nodes.map((n) => [n.id, n]));
    const ids = state.nodes.map((n) => n.id);

    function name(id) {
      return byId.get(id)?.label ?? "?";
    }

    /** @type {{key:string,title:string,detail:string,ok:boolean,na?:boolean}[]} */
    const checks = [];

    // Irreflexive: ∀x ¬R(x,x)
    {
      const loops = [];
      for (const id of ids) {
        if (out.get(id)?.has(id)) loops.push(name(id));
      }
      const ok = loops.length === 0;
      checks.push({
        key: "irreflexive",
        title: "Irreflexive: for all x, not R(x,x)",
        ok,
        detail: ok ? "No loops." : `Loops at ${loops.slice(0, 4).join(", ")}${loops.length > 4 ? ", ..." : ""}.`,
      });
    }

    // Symmetric: ∀x∀y (R(x,y) → R(y,x))
    {
      let witness = null;
      let missing = 0;
      for (const e of state.edges) {
        if (!out.get(e.to)?.has(e.from)) {
          missing++;
          if (!witness) witness = e;
        }
      }
      const ok = missing === 0;
      checks.push({
        key: "symmetric",
        title: "Symmetric: if R(x,y) then R(y,x)",
        ok,
        detail: ok
          ? "Every arrow has a reverse arrow."
          : `Missing reverse for ${name(witness.from)} → ${name(witness.to)}${missing > 1 ? ` (and ${missing - 1} more)` : ""}.`,
      });
    }

    // Antisymmetric: ∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)
    {
      let bad = null;
      let pairs = 0;
      const seen = new Set();
      for (const e of state.edges) {
        if (e.from === e.to) continue;
        const a = e.from, b = e.to;
        const k = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (seen.has(k)) continue;
        if (out.get(a)?.has(b) && out.get(b)?.has(a)) {
          pairs++;
          if (!bad) bad = { a, b };
        }
        seen.add(k);
      }
      const ok = pairs === 0;
      checks.push({
        key: "antisymmetric",
        title: "Antisymmetric: mutual arrows force equality",
        ok,
        detail: ok
          ? "No distinct pair has arrows both ways."
          : `Mutual arrows between ${name(bad.a)} and ${name(bad.b)}${pairs > 1 ? ` (and ${pairs - 1} more)` : ""}.`,
      });
    }

    // Transitive: ∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))
    {
      let witness = null;
      outer: for (const x of ids) {
        const outX = out.get(x);
        for (const y of outX) {
          const outY = out.get(y);
          for (const z of outY) {
            if (!outX.has(z)) {
              witness = { x, y, z };
              break outer;
            }
          }
        }
      }
      const ok = witness == null;
      checks.push({
        key: "transitive",
        title: "Transitive: x→y and y→z forces x→z",
        ok,
        detail: ok ? "No missing implied arrow." : `Witness: ${name(witness.x)} → ${name(witness.y)} and ${name(witness.y)} → ${name(witness.z)}, but not ${name(witness.x)} → ${name(witness.z)}.`,
      });
    }

    // Serial: ∀x ∃y R(x,y)
    {
      if (ids.length === 0) {
        checks.push({
          key: "serial",
          title: "Serial: every x has some outgoing arrow",
          ok: true,
          na: true,
          detail: "No points yet.",
        });
      } else {
        const empties = [];
        for (const id of ids) {
          if ((out.get(id)?.size ?? 0) === 0) empties.push(name(id));
        }
        const ok = empties.length === 0;
        checks.push({
          key: "serial",
          title: "Serial: every x has some outgoing arrow",
          ok,
          detail: ok ? "Everyone points to someone." : `No outgoing arrow from ${empties.slice(0, 4).join(", ")}${empties.length > 4 ? ", ..." : ""}.`,
        });
      }
    }

    sentenceList.innerHTML = "";
    for (const c of checks) {
      const li = document.createElement("li");
      li.className = "check " + (c.na ? "" : c.ok ? "check--true" : "check--false");
      const dot = document.createElement("div");
      dot.className = "check__dot";
      const main = document.createElement("div");
      main.className = "check__main";
      const nameEl = document.createElement("div");
      nameEl.className = "check__name";
      nameEl.textContent = c.title;
      const detail = document.createElement("div");
      detail.className = "check__detail";
      detail.textContent = c.detail;
      main.appendChild(nameEl);
      main.appendChild(detail);
      li.appendChild(dot);
      li.appendChild(main);
      sentenceList.appendChild(li);
    }
  }

  function updateUI() {
    nodeCount.textContent = String(state.nodes.length);
    modeLabel.textContent = state.mode === "add" ? "Add" : state.mode === "select" ? "Move" : "Connect";
    relaxToggle.checked = state.relax;
    if (!state.selectedId) selectedLabel.textContent = "None";
    else selectedLabel.textContent = state.nodes.find((n) => n.id === state.selectedId)?.label ?? "None";

    updateSentences();
    state.dirtyUI = false;
  }

  function drawGrid() {
    const step = 60;
    const leftTop = screenToWorld(0, 0);
    const rightBottom = screenToWorld(metrics.cssW, metrics.cssH);
    const minX = Math.min(leftTop.x, rightBottom.x);
    const maxX = Math.max(leftTop.x, rightBottom.x);
    const minY = Math.min(leftTop.y, rightBottom.y);
    const maxY = Math.max(leftTop.y, rightBottom.y);

    const x0 = Math.floor(minX / step) * step;
    const y0 = Math.floor(minY / step) * step;

    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    for (let x = x0; x <= maxX; x += step) {
      const a = worldToScreen(x, minY);
      const b = worldToScreen(x, maxY);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let y = y0; y <= maxY; y += step) {
      const a = worldToScreen(minX, y);
      const b = worldToScreen(maxX, y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEdges() {
    const out = buildAdj();
    const byId = new Map(state.nodes.map((n) => [n.id, n]));

    function arrow(from, to, mutual) {
      const a = worldToScreen(from.x, from.y);
      const b = worldToScreen(to.x, to.y);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const r = nodeRadius() * view.scale;

      const startX = a.x + ux * r;
      const startY = a.y + uy * r;
      const endX = b.x - ux * r;
      const endY = b.y - uy * r;

      const mx = (startX + endX) / 2;
      const my = (startY + endY) / 2;
      const bend = mutual ? 18 : 10;
      const nx = -uy;
      const ny = ux;
      const cx = mx + nx * bend;
      const cy = my + ny * bend;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(cx, cy, endX, endY);
      ctx.stroke();

      const t = 0.92;
      const qx = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * cx + t * t * endX;
      const qy = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * cy + t * t * endY;
      const tx = endX - qx;
      const ty = endY - qy;
      const td = Math.hypot(tx, ty) || 1;
      const tux = tx / td;
      const tuy = ty / td;
      const ah = 8;
      const aw = 5;

      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - tux * ah - tuy * aw, endY - tuy * ah + tux * aw);
      ctx.lineTo(endX - tux * ah + tuy * aw, endY - tuy * ah - tux * aw);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(135,183,255,0.45)";
    ctx.fillStyle = "rgba(135,183,255,0.60)";

    for (const e of state.edges) {
      const from = byId.get(e.from);
      const to = byId.get(e.to);
      if (!from || !to) continue;

      if (e.from === e.to) {
        const p = worldToScreen(from.x, from.y);
        const r = nodeRadius() * view.scale;
        ctx.beginPath();
        ctx.arc(p.x + r * 0.65, p.y - r * 0.65, r * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }

      const mutual = out.get(e.to)?.has(e.from) ?? false;
      arrow(from, to, mutual);
    }

    ctx.restore();
  }

  function drawNodes() {
    const r = nodeRadius();
    ctx.save();
    for (const n of state.nodes) {
      const p = worldToScreen(n.x, n.y);
      const isSel = n.id === state.selectedId;
      const isHover = n.id === state.hoverId;
      const isFrom = n.id === state.connectFromId;

      const base = isSel ? "rgba(79,227,162,0.20)" : isFrom ? "rgba(255,211,122,0.22)" : "rgba(255,255,255,0.08)";
      const stroke = isSel ? "rgba(79,227,162,0.85)" : isFrom ? "rgba(255,211,122,0.85)" : isHover ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.26)";

      ctx.beginPath();
      ctx.arc(p.x, p.y, r * view.scale, 0, Math.PI * 2);
      ctx.fillStyle = base;
      ctx.fill();
      ctx.lineWidth = isSel ? 2.6 : 1.6;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.font = `${Math.round(12 * view.scale + 6)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(233,238,252,0.95)";
      ctx.fillText(n.label, p.x, p.y + 0.5);
    }
    ctx.restore();
  }

  function render() {
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(0, 0, metrics.cssW, metrics.cssH);
    drawGrid();
    drawEdges();
    drawNodes();
  }

  function tickRelax(dt) {
    const n = state.nodes.length;
    if (!state.relax || n === 0) return;
    if (state.dragging?.kind === "node") return;

    const kRepel = 21000;
    const kCenter = 1.4;
    const kEdge = 6.0;
    const maxV = 420;

    const out = buildAdj();

    // Repulsion
    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      let fx = 0, fy = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = state.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 140;
        const f = kRepel / d2;
        fx += (dx / Math.sqrt(d2)) * f;
        fy += (dy / Math.sqrt(d2)) * f;
      }

      // Soft pull toward current view center
      fx += (view.x - a.x) * kCenter;
      fy += (view.y - a.y) * kCenter;

      // Edge springs
      for (const toId of out.get(a.id) ?? []) {
        const b = state.nodes.find((x) => x.id === toId);
        if (!b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const target = 160;
        const f = (d - target) * kEdge;
        fx += (dx / d) * f;
        fy += (dy / d) * f;
      }

      a.vx = (a.vx + fx * dt) * 0.90;
      a.vy = (a.vy + fy * dt) * 0.90;
      const sp = Math.hypot(a.vx, a.vy);
      if (sp > maxV) {
        a.vx = (a.vx / sp) * maxV;
        a.vy = (a.vy / sp) * maxV;
      }
    }

    for (const a of state.nodes) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
    }
  }

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    if (state.dragging?.kind === "node") {
      const w = screenToWorld(sx, sy);
      const n = state.nodes.find((x) => x.id === state.dragging.id);
      if (n) {
        n.x = w.x + state.dragging.dx;
        n.y = w.y + state.dragging.dy;
        n.vx = 0;
        n.vy = 0;
        state.dirtyUI = true;
      }
      return;
    }

    if (state.dragging?.kind === "pan") {
      const dx = sx - state.dragging.dx;
      const dy = sy - state.dragging.dy;
      view.x = state.dragging.vx - dx / view.scale;
      view.y = state.dragging.vy - dy / view.scale;
      return;
    }

    const hit = findNodeAtScreen(sx, sy);
    const nextHover = hit ? hit.id : null;
    if (nextHover !== state.hoverId) {
      state.hoverId = nextHover;
      state.dirtyUI = true;
    }
  }

  function onPointerDown(ev) {
    canvas.setPointerCapture(ev.pointerId);
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const hit = findNodeAtScreen(sx, sy);

    if (hit && state.mode === "connect") {
      state.selectedId = hit.id;
      if (!state.connectFromId) {
        state.connectFromId = hit.id;
        toast(`From ${hit.label}. Pick a target.`);
      } else {
        const from = state.connectFromId;
        const to = hit.id;
        const ok = addEdge(from, to);
        const fromLabel = state.nodes.find((n) => n.id === from)?.label ?? "?";
        state.connectFromId = null;
        toast(ok ? `Added ${fromLabel} → ${hit.label}.` : "Edge already exists.");
      }
      state.dirtyUI = true;
      return;
    }

    if (hit && state.mode !== "add") {
      const w = screenToWorld(sx, sy);
      state.selectedId = hit.id;
      state.connectFromId = null;
      state.dragging = { kind: "node", id: hit.id, dx: hit.x - w.x, dy: hit.y - w.y, vx: 0, vy: 0 };
      state.dirtyUI = true;
      return;
    }

    if (!hit && state.mode === "add") {
      const w = screenToWorld(sx, sy);
      const n = {
        id: uid(),
        label: labelFor(state.nextLabelIndex++),
        x: w.x,
        y: w.y,
        vx: 0,
        vy: 0,
      };
      state.nodes.push(n);
      state.selectedId = n.id;
      state.connectFromId = null;
      state.dirtyUI = true;
      toast(`Added ${n.label}.`);
      return;
    }

    // Pan with shift-drag or middle button
    if (ev.shiftKey || ev.button === 1) {
      state.dragging = { kind: "pan", dx: sx, dy: sy, vx: view.x, vy: view.y };
      return;
    }

    // Click empty space clears selection
    state.selectedId = null;
    state.connectFromId = null;
    state.dirtyUI = true;
  }

  function onPointerUp(ev) {
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
    state.dragging = null;
  }

  function onWheel(ev) {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const before = screenToWorld(sx, sy);
    const dz = -ev.deltaY;
    const zoom = dz > 0 ? 1.08 : 1 / 1.08;
    view.scale = clamp(view.scale * zoom, 0.25, 2.2);
    const after = screenToWorld(sx, sy);
    view.x += before.x - after.x;
    view.y += before.y - after.y;
  }

  function wireControls() {
    document.addEventListener("click", (ev) => {
      const t = /** @type {HTMLElement} */ (ev.target);
      const btn = t.closest("[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      if (action === "mode") return setMode(btn.getAttribute("data-mode"));
      if (action === "preset") return preset(btn.getAttribute("data-preset"));
      if (action === "removeSelected") return removeSelected();
      if (action === "clearEdges") return clearEdges();
      if (action === "closure") return closure(btn.getAttribute("data-kind"));
      if (action === "save") return save();
      if (action === "load") return load();
      if (action === "resetView") return resetView();
    });

    relaxToggle.addEventListener("change", () => {
      state.relax = relaxToggle.checked;
      state.dirtyUI = true;
      toast(state.relax ? "Relax on." : "Relax off.");
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === "a" || ev.key === "A") return setMode("add");
      if (ev.key === "m" || ev.key === "M") return setMode("select");
      if (ev.key === "k" || ev.key === "K") return setMode("connect");
      if (ev.key === "r" || ev.key === "R") {
        state.relax = !state.relax;
        state.dirtyUI = true;
        relaxToggle.checked = state.relax;
        toast(state.relax ? "Relax on." : "Relax off.");
        return;
      }
      if (ev.key === "c" || ev.key === "C") return clearEdges();
      if (ev.key === "Escape") {
        state.connectFromId = null;
        state.dirtyUI = true;
        toast("Cancelled.");
        return;
      }
      if (ev.key === "Backspace") {
        ev.preventDefault();
        removeSelected();
        return;
      }
    });

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

    window.addEventListener("resize", () => {
      resize();
      resetView();
    });
  }

  function loop(now) {
    const dt = clamp((now - loop._last) / 1000, 0, 0.05) || 0.016;
    loop._last = now;
    tickRelax(dt);
    render();
    if (state.dirtyUI) updateUI();
    requestAnimationFrame(loop);
  }
  loop._last = performance.now();

  function init() {
    resize();
    wireControls();
    syncModeButtons();
    toast("Tip: hold Shift and drag to pan. Use the wheel to zoom.");
    updateUI();
    requestAnimationFrame(loop);
  }

  init();
})();
