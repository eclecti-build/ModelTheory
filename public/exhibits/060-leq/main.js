(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {HTMLDivElement} */
  const statusPill = document.getElementById("statusPill");
  /** @type {HTMLButtonElement} */
  const resetBtn = document.getElementById("resetBtn");
  /** @type {HTMLButtonElement} */
  const soundBtn = document.getElementById("soundBtn");
  /** @type {HTMLButtonElement} */
  const helpBtn = document.getElementById("helpBtn");
  /** @type {HTMLButtonElement} */
  const closeHelpBtn = document.getElementById("closeHelpBtn");
  /** @type {HTMLDivElement} */
  const help = document.getElementById("help");

  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));
  if (!ctx) return;

  const STORAGE_KEY = "modeltheory:060-leq:state:v1";

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  /** @type {{w: number, h: number, dpr: number}} */
  const view = { w: 0, h: 0, dpr: 1 };

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  class AudioBits {
    constructor() {
      /** @type {AudioContext | null} */
      this.ac = null;
      /** @type {GainNode | null} */
      this.master = null;
      this.enabled = false;
    }

    async toggle() {
      if (!this.enabled) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          this.ac = new AC();
          this.master = this.ac.createGain();
          this.master.gain.value = 0.0;
          this.master.connect(this.ac.destination);
          this.enabled = true;
          await this._fadeTo(0.18, 0.12);
          return true;
        } catch {
          this.enabled = false;
          this.ac = null;
          this.master = null;
          return false;
        }
      } else {
        await this._fadeTo(0.0, 0.1);
        try {
          await this.ac?.close();
        } catch {
          // ignore
        }
        this.enabled = false;
        this.ac = null;
        this.master = null;
        return true;
      }
    }

    async _fadeTo(target, seconds) {
      if (!this.ac || !this.master) return;
      const now = this.ac.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(target, now + seconds);
      await new Promise((r) => setTimeout(r, Math.max(1, seconds * 1000)));
    }

    ping(freq, dur = 0.08, amp = 0.35) {
      if (!this.enabled || !this.ac || !this.master) return;
      const ac = this.ac;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.value = freq;

      const t0 = ac.currentTime;
      const a0 = this.master.gain.value * amp;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, a0), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    }
  }

  const audio = new AudioBits();

  /** @type {{id: string, label: string, x: number, y: number, vx: number, vy: number, r: number, hue: number, pinned: boolean}[]} */
  let nodes = [];
  /** @type {{a: string, b: string}[]} */
  let edges = [];

  /** @type {string | null} */
  let selected = null;
  /** @type {{id: string, dx: number, dy: number} | null} */
  let drag = null;
  /** @type {{pointerId: number, x0: number, y0: number, t0: number, hitId: string | null} | null} */
  let tap = null;

  const gap = 18;
  const baseRadius = 16;

  function nodeById(id) {
    return nodes.find((n) => n.id === id) || null;
  }

  function uid() {
    return Math.random().toString(16).slice(2, 9);
  }

  function addNode(x, y) {
    const id = uid();
    const idx = nodes.length;
    const hue = (idx * 47 + Math.floor(rand(0, 50))) % 360;
    const label = String.fromCharCode(65 + (idx % 26)) + (idx >= 26 ? String(Math.floor(idx / 26)) : "");
    nodes.push({
      id,
      label,
      x,
      y,
      vx: rand(-30, 30),
      vy: rand(-30, 30),
      r: baseRadius + rand(-2, 3),
      hue,
      pinned: false,
    });
    return id;
  }

  function hasEdge(a, b) {
    return edges.some((e) => e.a === a && e.b === b);
  }

  function addEdge(a, b) {
    if (a === b) return false;
    if (!nodeById(a) || !nodeById(b)) return false;
    if (hasEdge(a, b)) return false;
    edges.push({ a, b });
    audio.ping(160 + ((a.charCodeAt(0) + b.charCodeAt(0)) % 7) * 45, 0.09, 0.5);
    return true;
  }

  function removeSelectedNode() {
    if (!selected) return false;
    const id = selected;
    const before = nodes.length;
    nodes = nodes.filter((n) => n.id !== id);
    edges = edges.filter((e) => e.a !== id && e.b !== id);
    selected = null;
    if (nodes.length !== before) {
      audio.ping(92, 0.11, 0.45);
      return true;
    }
    return false;
  }

  function clearEdges() {
    edges = [];
    selected = null;
    audio.ping(120, 0.07, 0.4);
  }

  function randomize() {
    for (const n of nodes) {
      n.x = rand(70, view.w - 70);
      n.y = rand(90, view.h - 90);
      n.vx = rand(-120, 120);
      n.vy = rand(-120, 120);
    }
    audio.ping(220, 0.08, 0.35);
  }

  function defaultState() {
    nodes = [];
    edges = [];
    selected = null;
    drag = null;

    const padX = Math.max(70, view.w * 0.12);
    const padY = Math.max(90, view.h * 0.14);
    const w = Math.max(300, view.w - padX * 2);
    const h = Math.max(240, view.h - padY * 2);

    const ids = [];
    for (let i = 0; i < 7; i++) {
      const x = padX + (i / 6) * w + rand(-22, 22);
      const y = padY + rand(0, h);
      ids.push(addNode(x, y));
    }

    // A small lattice-like hint, but not a full order.
    addEdge(ids[0], ids[3]);
    addEdge(ids[1], ids[3]);
    addEdge(ids[2], ids[4]);
    addEdge(ids[3], ids[5]);
    addEdge(ids[4], ids[6]);
  }

  function saveState() {
    try {
      const payload = {
        v: 1,
        nodes: nodes.map((n) => ({ id: n.id, label: n.label, x: n.x, y: n.y, hue: n.hue, r: n.r })),
        edges: edges.slice(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      status("Saved");
      audio.ping(300, 0.08, 0.35);
      return true;
    } catch {
      status("Could not save");
      return false;
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) return false;

      nodes = data.nodes.map((n) => ({
        id: String(n.id),
        label: String(n.label || ""),
        x: Number(n.x),
        y: Number(n.y),
        vx: rand(-30, 30),
        vy: rand(-30, 30),
        r: clamp(Number(n.r) || baseRadius, 10, 26),
        hue: clamp(Number(n.hue) || 210, 0, 359),
        pinned: false,
      }));

      const okIds = new Set(nodes.map((n) => n.id));
      edges = data.edges
        .map((e) => ({ a: String(e.a), b: String(e.b) }))
        .filter((e) => okIds.has(e.a) && okIds.has(e.b) && e.a !== e.b)
        .filter((e, i, arr) => arr.findIndex((x) => x.a === e.a && x.b === e.b) === i);

      selected = null;
      drag = null;
      return nodes.length > 0;
    } catch {
      return false;
    }
  }

  function status(text) {
    statusPill.textContent = text;
  }

  function toggleHelp(on) {
    const show = typeof on === "boolean" ? on : help.classList.contains("hidden");
    help.classList.toggle("hidden", !show);
  }

  function toCanvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function hitNode(x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= (n.r + 9) * (n.r + 9)) return n;
    }
    return null;
  }

  function edgeViolation(e) {
    const a = nodeById(e.a);
    const b = nodeById(e.b);
    if (!a || !b) return 0;
    // a ≤ b means a should not be above b. Canvas y grows downward, so "above" means smaller y.
    const want = b.y + gap;
    return Math.max(0, want - a.y);
  }

  function step(dt) {
    const w = view.w;
    const h = view.h;

    const repulsion = 2200;
    const pullToCenter = 0.08;
    const damping = 0.92;
    const maxV = 900;

    // Soft centering and repulsion.
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      if (a.pinned) continue;

      const cx = w * 0.5;
      const cy = h * 0.55;
      a.vx += (cx - a.x) * pullToCenter * dt;
      a.vy += (cy - a.y) * pullToCenter * dt;

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 10;
        const minD = a.r + b.r + 10;
        const inv = 1 / Math.sqrt(d2);
        const d = 1 / inv;
        const s = (repulsion / d2) * dt;
        const ox = dx * inv;
        const oy = dy * inv;

        if (!a.pinned) {
          a.vx += ox * s;
          a.vy += oy * s;
        }
        if (!b.pinned) {
          b.vx -= ox * s;
          b.vy -= oy * s;
        }

        // Gentle overlap correction.
        if (d < minD) {
          const k = (minD - d) * 0.6;
          if (!a.pinned) {
            a.x += ox * k;
            a.y += oy * k;
          }
          if (!b.pinned) {
            b.x -= ox * k;
            b.y -= oy * k;
          }
        }
      }
    }

    // Project constraints (iterated a few times).
    for (let iter = 0; iter < 4; iter++) {
      for (const e of edges) {
        const a = nodeById(e.a);
        const b = nodeById(e.b);
        if (!a || !b) continue;
        const want = b.y + gap;
        const v = want - a.y;
        if (v <= 0) continue;

        const shareA = a.pinned ? 0 : 0.5;
        const shareB = b.pinned ? 0 : 0.5;
        const denom = shareA + shareB || 1;
        const da = (v * shareA) / denom;
        const db = (v * shareB) / denom;

        if (!a.pinned) a.y += da;
        if (!b.pinned) b.y -= db;
      }
    }

    // Integrate.
    for (const n of nodes) {
      if (n.pinned) continue;
      n.vx *= damping;
      n.vy *= damping;
      n.vx = clamp(n.vx, -maxV, maxV);
      n.vy = clamp(n.vy, -maxV, maxV);
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      // Bounds with a soft bounce.
      const pad = n.r + 14;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.55;
      }
      if (n.x > w - pad) {
        n.x = w - pad;
        n.vx *= -0.55;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.55;
      }
      if (n.y > h - pad) {
        n.y = h - pad;
        n.vy *= -0.55;
      }
    }
  }

  function draw(t) {
    const w = view.w;
    const h = view.h;
    ctx.clearRect(0, 0, w, h);

    // Background micro-grid.
    const grid = 44;
    ctx.save();
    ctx.globalAlpha = 0.11;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (t * 0.02) % grid; x < w; x += grid) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (t * 0.015) % grid; y < h; y += grid) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();

    // Edge glow pass.
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const e of edges) {
      const a = nodeById(e.a);
      const b = nodeById(e.b);
      if (!a || !b) continue;

      const v = edgeViolation(e);
      const k = clamp(v / 80, 0, 1);
      const alpha = 0.28 + 0.5 * k;
      const width = 1.2 + 2.8 * k;

      const midx = (a.x + b.x) * 0.5;
      const midy = (a.y + b.y) * 0.5;
      const bend = clamp((b.x - a.x) * 0.18, -80, 80);
      const c1x = midx + bend;
      const c1y = midy - 26 - 24 * k;

      ctx.strokeStyle = `rgba(${Math.floor(lerp(140, 255, k))}, ${Math.floor(
        lerp(200, 120, k),
      )}, ${Math.floor(lerp(255, 120, k))}, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(c1x, c1y, b.x, b.y);
      ctx.stroke();

      // Arrow head.
      const tt = 0.86;
      const px = (1 - tt) * (1 - tt) * a.x + 2 * (1 - tt) * tt * c1x + tt * tt * b.x;
      const py = (1 - tt) * (1 - tt) * a.y + 2 * (1 - tt) * tt * c1y + tt * tt * b.y;
      const tx = 2 * (1 - tt) * (c1x - a.x) + 2 * tt * (b.x - c1x);
      const ty = 2 * (1 - tt) * (c1y - a.y) + 2 * tt * (b.y - c1y);
      const tl = Math.hypot(tx, ty) || 1;
      const ux = tx / tl;
      const uy = ty / tl;
      const ah = 9 + 6 * k;
      const aw = 7 + 5 * k;

      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - ux * ah - uy * aw, py - uy * ah + ux * aw);
      ctx.lineTo(px - ux * ah + uy * aw, py - uy * ah - ux * aw);
      ctx.closePath();
      ctx.fill();

      // ≤ glyph at curve mid.
      ctx.save();
      ctx.translate(midx, midy);
      ctx.rotate(Math.atan2(ty, tx));
      ctx.globalAlpha = 0.35 + 0.35 * k;
      ctx.fillStyle = "rgba(232,232,237,0.9)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("≤", 0, -10 - 4 * k);
      ctx.restore();
    }

    ctx.restore();

    // Nodes.
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const n of nodes) {
      const isSel = n.id === selected;
      const glow = isSel ? 1 : 0;

      let tension = 0;
      for (const e of edges) {
        if (e.a === n.id || e.b === n.id) tension += edgeViolation(e);
      }
      const tk = clamp(tension / 140, 0, 1);
      const ring = 2 + 3 * tk;

      // Outer glow.
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 10 + 8 * tk, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${Math.floor(lerp(120, 255, tk))}, ${Math.floor(lerp(150, 120, tk))}, ${Math.floor(
        lerp(255, 120, tk),
      )}, ${0.06 + 0.08 * tk + 0.06 * glow})`;
      ctx.fill();

      // Body.
      const grad = ctx.createRadialGradient(n.x - n.r * 0.35, n.y - n.r * 0.5, 2, n.x, n.y, n.r + 6);
      grad.addColorStop(0, `hsla(${n.hue}, 90%, 74%, ${0.9})`);
      grad.addColorStop(1, `hsla(${(n.hue + 30) % 360}, 85%, 52%, ${0.92})`);
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Ring.
      ctx.lineWidth = ring;
      ctx.strokeStyle = isSel ? "rgba(255,255,255,0.95)" : `rgba(255,255,255,${0.38 + 0.32 * tk})`;
      ctx.stroke();

      // Label.
      ctx.fillStyle = "rgba(5,5,16,0.85)";
      ctx.font = `600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.fillText(n.label, n.x, n.y + 0.5);

      if (n.pinned) {
        ctx.fillStyle = "rgba(232,232,237,0.9)";
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
        ctx.fillText("•", n.x, n.y - n.r - 12);
      }
    }
    ctx.restore();

    // Status.
    let sum = 0;
    for (const e of edges) sum += edgeViolation(e);
    const avg = edges.length ? sum / edges.length : 0;
    const tensionWord = avg < 2 ? "settled" : avg < 10 ? "soft" : avg < 22 ? "pulled" : "strained";
    const selLabel = selected ? nodeById(selected)?.label || "?" : "none";
    status(`Nodes: ${nodes.length}, Constraints: ${edges.length}, Tension: ${tensionWord}, Selected: ${selLabel}`);
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.03);
    last = now;
    step(dt);
    draw(now / 1000);
    requestAnimationFrame(frame);
  }

  function handleNodeTap(id, shiftKey) {
    if (selected && selected !== id) {
      const a = shiftKey ? id : selected;
      const b = shiftKey ? selected : id;
      if (addEdge(a, b)) status("Constraint added");
      selected = id;
      return;
    }
    selected = id;
  }

  function onPointerDown(ev) {
    if (help && !help.classList.contains("hidden")) return;
    const p = toCanvasPos(ev);
    const hit = hitNode(p.x, p.y);
    tap = { pointerId: ev.pointerId, x0: p.x, y0: p.y, t0: performance.now(), hitId: hit ? hit.id : null };

    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // ignore
    }

    if (!hit) {
      selected = null;
      return;
    }

    drag = { id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y };
    hit.pinned = true;
  }

  function onPointerMove(ev) {
    if (!drag) return;
    const n = nodeById(drag.id);
    if (!n) return;
    const p = toCanvasPos(ev);
    n.x = clamp(p.x - drag.dx, 0, view.w);
    n.y = clamp(p.y - drag.dy, 0, view.h);
    n.vx *= 0.4;
    n.vy *= 0.4;
  }

  function onPointerUp(ev) {
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }

    if (ev.type === "pointerup" && tap && tap.pointerId === ev.pointerId) {
      const dt = (performance.now() - tap.t0) / 1000;
      const p = toCanvasPos(ev);
      const dx = p.x - tap.x0;
      const dy = p.y - tap.y0;
      const isTap = dx * dx + dy * dy < 64 && dt < 0.55;
      if (isTap && tap.hitId) handleNodeTap(tap.hitId, ev.shiftKey);
      tap = null;
    }

    if (drag) {
      const n = nodeById(drag.id);
      if (n) n.pinned = false;
      drag = null;
    }
  }

  function onDblClick(ev) {
    if (help && !help.classList.contains("hidden")) return;
    const p = toCanvasPos(ev);
    const hit = hitNode(p.x, p.y);
    if (hit) return;
    const id = addNode(p.x, p.y);
    selected = id;
    audio.ping(260, 0.08, 0.35);
  }

  function onKeyDown(ev) {
    const k = ev.key.toLowerCase();

    if (k === "?" || (k === "h" && !ev.metaKey && !ev.ctrlKey)) {
      ev.preventDefault();
      toggleHelp();
      return;
    }

    if (k === "delete" || k === "backspace") {
      if (removeSelectedNode()) status("Deleted");
      return;
    }

    if (k === "c") {
      clearEdges();
      status("Constraints cleared");
      return;
    }

    if (k === "r") {
      randomize();
      status("Randomized");
      return;
    }

    if (k === "s" && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
      ev.preventDefault();
      saveState();
      return;
    }

    if (k === "m") {
      soundBtn.click();
      return;
    }

    if (k === "n") {
      const id = addNode(rand(80, view.w - 80), rand(80, view.h - 80));
      selected = id;
      status("Node added");
      return;
    }
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("dblclick", onDblClick);
  window.addEventListener("keydown", onKeyDown);

  resetBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    defaultState();
    status("Reset");
    audio.ping(180, 0.08, 0.35);
  });

  soundBtn.addEventListener("click", async () => {
    const ok = await audio.toggle();
    if (!ok) {
      status("Sound not available");
      return;
    }
    soundBtn.textContent = audio.enabled ? "Sound: on" : "Sound: off";
    status(audio.enabled ? "Sound on" : "Sound off");
    if (audio.enabled) audio.ping(240, 0.09, 0.5);
  });

  helpBtn.addEventListener("click", () => toggleHelp(true));
  closeHelpBtn.addEventListener("click", () => toggleHelp(false));
  help.addEventListener("click", (ev) => {
    if (ev.target === help) toggleHelp(false);
  });

  // Initialize.
  if (!loadState()) defaultState();
  requestAnimationFrame(frame);
})();
