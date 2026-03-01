(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const phraseInput = /** @type {HTMLInputElement} */ ($("phraseInput"));
  const btnAdd = /** @type {HTMLButtonElement} */ ($("btnAdd"));
  const btnShuffle = /** @type {HTMLButtonElement} */ ($("btnShuffle"));
  const btnSound = /** @type {HTMLButtonElement} */ ($("btnSound"));
  const btnHelp = /** @type {HTMLButtonElement} */ ($("btnHelp"));
  const btnCloseHelp = /** @type {HTMLButtonElement} */ ($("btnCloseHelp"));

  const help = $("help");
  const seedLabel = $("seedLabel");
  const modeLabel = $("modeLabel");
  const nodeCount = $("nodeCount");
  const edgeCount = $("edgeCount");
  const saveLabel = $("saveLabel");

  /** @typedef {{id:number,x:number,y:number,vx:number,vy:number,r:number,h:number,label:string,pin:number}} Node */
  /** @typedef {{a:number,b:number,rest:number,k:number}} Edge */

  const STORE_KEY = "yhc-n8g-state-v1";
  const SOUND_KEY = "yhc-n8g-sound-v1";

  let W = 1;
  let H = 1;
  let DPR = 1;

  let seedStr = "";
  /** @type {() => number} */
  let rand = Math.random;

  /** @type {Node[]} */
  let nodes = [];
  /** @type {Edge[]} */
  let edges = [];

  /** @type {number | null} */
  let selectedId = null;
  /** @type {number | null} */
  let hoveredId = null;

  let pointerDown = false;
  let draggingId = null;
  let dragStarted = false;
  let dragDx = 0;
  let dragDy = 0;
  let downX = 0;
  let downY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;

  let lastT = performance.now();
  let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function cyrb128(str) {
    let h1 = 1779033703,
      h2 = 3144134277,
      h3 = 1013904242,
      h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function setSeed(s) {
    seedStr = s || "seed";
    const h = cyrb128(seedStr);
    rand = mulberry32(h[0] ^ h[1] ^ h[2] ^ h[3]);
    seedLabel.textContent = `seed ${seedStr}`;
  }

  function newSeed() {
    const s = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    location.hash = encodeURIComponent(s);
    setSeed(s);
    resetGarden();
  }

  /** @type {{x:number,y:number,a:number,s:number}[]} */
  let stars = [];

  function buildStars() {
    const count = Math.round(120 + rand() * 160);
    stars = [];
    for (let i = 0; i < count; i++) {
      const x = rand();
      const y = rand();
      const a = 0.04 + rand() * 0.22;
      const s = 0.2 + rand() * 1.9;
      stars.push({ x, y, a, s });
    }
  }

  class Chirp {
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      this.enabled = false;
      this.unlocked = false;
    }
    async ensure() {
      if (!this.enabled) return;
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.unlocked = true;
    }
    setEnabled(on) {
      this.enabled = on;
    }
    ping(kind = 0) {
      if (!this.enabled || !this.ctx || !this.unlocked) return;
      const now = this.ctx.currentTime;

      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f0 = kind === 0 ? 440 : kind === 1 ? 330 : 550;
      o.type = "sine";
      o.frequency.setValueAtTime(f0, now);
      o.frequency.exponentialRampToValueAtTime(f0 * (kind === 2 ? 1.65 : 1.35), now + 0.08);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.07, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(140, now);

      o.connect(g);
      g.connect(hp);
      hp.connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.14);
    }
  }

  const chirp = new Chirp();

  function readSoundPref() {
    try {
      return localStorage.getItem(SOUND_KEY) === "1";
    } catch {
      return false;
    }
  }

  function writeSoundPref(on) {
    try {
      localStorage.setItem(SOUND_KEY, on ? "1" : "0");
    } catch {
      // ignore
    }
  }

  let soundOn = readSoundPref();
  chirp.setEnabled(soundOn);
  btnSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
  btnSound.textContent = soundOn ? "sound on" : "sound off";

  let nextId = 1;

  function addNode(x, y, label) {
    const clean = (label || "").trim();
    const txt = clean.length ? clean : autoPhrase();
    const h = Math.floor(rand() * 360);
    const r = 10 + rand() * 10;
    /** @type {Node} */
    const n = {
      id: nextId++,
      x,
      y,
      vx: (rand() - 0.5) * 20,
      vy: (rand() - 0.5) * 20,
      r,
      h,
      label: txt,
      pin: 0,
    };
    nodes.push(n);
    chirp.ping(0);
    return n.id;
  }

  function hasEdge(a, b) {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return edges.some((e) => Math.min(e.a, e.b) === lo && Math.max(e.a, e.b) === hi);
  }

  function addEdge(a, b) {
    if (a === b) return false;
    if (hasEdge(a, b)) return false;
    const na = nodes.find((n) => n.id === a);
    const nb = nodes.find((n) => n.id === b);
    if (!na || !nb) return false;
    const dx = nb.x - na.x;
    const dy = nb.y - na.y;
    const d = Math.hypot(dx, dy);
    const rest = clamp(d * (0.7 + rand() * 0.2) + 18, 34, 260);
    edges.push({ a, b, rest, k: 0.0022 + rand() * 0.0016 });
    chirp.ping(1);
    return true;
  }

  function autoPhrase() {
    const A = ["if", "not", "some", "every", "almost", "this", "that", "only", "either", "both"];
    const B = ["structure", "world", "sentence", "shape", "proof", "shadow", "map", "garden", "thread", "signal"];
    const C = ["holds", "breaks", "moves", "echoes", "compiles", "drifts", "returns", "refuses", "stabilizes", "leaks"];
    const a = A[Math.floor(rand() * A.length)];
    const b = B[Math.floor(rand() * B.length)];
    const c = C[Math.floor(rand() * C.length)];
    return `${a} ${b} ${c}`;
  }

  function center() {
    return { x: W * 0.5, y: H * 0.54 };
  }

  function resetGarden() {
    nodes = [];
    edges = [];
    selectedId = null;
    hoveredId = null;
    draggingId = null;
    dragStarted = false;
    pointerDown = false;
    nextId = 1;
    buildStars();

    const c = center();
    const base = [
      "a small axiom",
      "a quiet lemma",
      "a stubborn model",
      "a new symbol",
      "a soft contradiction",
    ];
    const ids = [];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const rr = 90 + rand() * 30;
      const x = c.x + Math.cos(ang) * rr;
      const y = c.y + Math.sin(ang) * rr;
      ids.push(addNode(x, y, base[i]));
    }
    for (let i = 0; i < ids.length; i++) {
      addEdge(ids[i], ids[(i + 1) % ids.length]);
      if (rand() < 0.45) addEdge(ids[i], ids[(i + 2) % ids.length]);
    }
    updateHud();
    updateSaveStatus();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    DPR = clamp(window.devicePixelRatio || 1, 1, 2.5);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function findNodeAt(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const n of nodes) {
      const dx = x - n.x;
      const dy = y - n.y;
      const d2 = dx * dx + dy * dy;
      const r = n.r + 12;
      if (d2 <= r * r && d2 < bestD2) {
        best = n;
        bestD2 = d2;
      }
    }
    return best;
  }

  function updateHud() {
    nodeCount.textContent = String(nodes.length);
    edgeCount.textContent = String(edges.length);
    modeLabel.textContent = selectedId ? "link" : "grow";
  }

  function updateSaveStatus() {
    let ok = false;
    try {
      ok = localStorage.getItem(STORE_KEY) != null;
    } catch {
      ok = false;
    }
    saveLabel.textContent = ok ? "yes" : "no";
  }

  function saveState() {
    const payload = {
      v: 1,
      seedStr,
      nextId,
      nodes: nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, vx: n.vx, vy: n.vy, r: n.r, h: n.h, label: n.label })),
      edges: edges.map((e) => ({ a: e.a, b: e.b, rest: e.rest, k: e.k })),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
    updateSaveStatus();
    chirp.ping(2);
  }

  function loadState() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch {
      raw = null;
    }
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      if (!data || data.v !== 1) return false;
      if (typeof data.seedStr === "string") {
        location.hash = encodeURIComponent(data.seedStr);
        setSeed(data.seedStr);
        buildStars();
      }
      nextId = typeof data.nextId === "number" ? data.nextId : 1;
      nodes =
        Array.isArray(data.nodes) ?
          data.nodes
            .map((n) => ({
              id: Number(n.id),
              x: Number(n.x),
              y: Number(n.y),
              vx: Number(n.vx),
              vy: Number(n.vy),
              r: Number(n.r),
              h: Number(n.h),
              label: String(n.label || ""),
              pin: 0,
            }))
            .filter((n) => Number.isFinite(n.id) && Number.isFinite(n.x) && Number.isFinite(n.y)) :
          [];
      edges =
        Array.isArray(data.edges) ?
          data.edges
            .map((e) => ({ a: Number(e.a), b: Number(e.b), rest: Number(e.rest), k: Number(e.k) }))
            .filter((e) => Number.isFinite(e.a) && Number.isFinite(e.b) && e.a !== e.b) :
          [];
      selectedId = null;
      hoveredId = null;
      draggingId = null;
      dragStarted = false;
      pointerDown = false;
      updateHud();
      updateSaveStatus();
      chirp.ping(2);
      return true;
    } catch {
      return false;
    }
  }

  function toggleHelp(force) {
    const open = force ?? help.hidden;
    help.hidden = !open;
    btnHelp.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function onPointerDown(ev) {
    pointerDown = true;
    dragStarted = false;
    const p = toLocal(ev);
    downX = p.x;
    downY = p.y;
    lastPointerX = p.x;
    lastPointerY = p.y;
    const hit = findNodeAt(p.x, p.y);
    if (hit) {
      draggingId = hit.id;
      dragDx = hit.x - p.x;
      dragDy = hit.y - p.y;
      hit.pin = 1;
    } else {
      draggingId = null;
    }

    if (soundOn) chirp.ensure().catch(() => {});
  }

  function onPointerMove(ev) {
    const p = toLocal(ev);
    lastPointerX = p.x;
    lastPointerY = p.y;

    if (!pointerDown) {
      const hit = findNodeAt(p.x, p.y);
      hoveredId = hit ? hit.id : null;
      return;
    }

    if (draggingId != null) {
      const n = nodes.find((x) => x.id === draggingId);
      if (!n) return;
      const dx = p.x - downX;
      const dy = p.y - downY;
      if (!dragStarted && dx * dx + dy * dy > 16) dragStarted = true;
      if (dragStarted) {
        n.x = p.x + dragDx;
        n.y = p.y + dragDy;
        n.vx = 0;
        n.vy = 0;
      }
    }
  }

  function onPointerUp(ev) {
    const p = toLocal(ev);
    pointerDown = false;

    if (draggingId != null) {
      const n = nodes.find((x) => x.id === draggingId);
      if (n) n.pin = 0;
    }

    const click = !dragStarted && Math.hypot(p.x - downX, p.y - downY) < 6;
    const hit = findNodeAt(p.x, p.y);

    if (click) {
      if (hit) {
        if (selectedId == null) {
          selectedId = hit.id;
          chirp.ping(1);
        } else if (selectedId === hit.id) {
          selectedId = null;
        } else {
          addEdge(selectedId, hit.id);
          selectedId = null;
        }
      } else {
        const phrase = phraseInput.value;
        addNode(p.x, p.y, phrase);
        if (phrase.trim().length) phraseInput.value = "";
        selectedId = null;
      }
      updateHud();
    }

    draggingId = null;
    dragStarted = false;
  }

  function toLocal(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left);
    const y = (ev.clientY - r.top);
    return { x, y };
  }

  function step(dt) {
    const nCount = nodes.length;
    const eCount = edges.length;

    if (nCount === 0) return;

    const c = center();
    const repulse = nCount < 60 ? 4800 : nCount < 100 ? 3200 : 2200;
    const repelCut = nCount < 80 ? 220 : 170;
    const repelCut2 = repelCut * repelCut;
    const damp = reducedMotion ? 0.88 : 0.93;

    for (let i = 0; i < nCount; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nCount; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1 || d2 > repelCut2) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const f = repulse / (d2 + 60);
        a.vx -= nx * f * dt;
        a.vy -= ny * f * dt;
        b.vx += nx * f * dt;
        b.vy += ny * f * dt;
      }
    }

    for (let i = 0; i < eCount; i++) {
      const e = edges[i];
      const a = nodes.find((n) => n.id === e.a);
      const b = nodes.find((n) => n.id === e.b);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      const stretch = d - e.rest;
      const f = e.k * stretch;
      a.vx += nx * f * dt;
      a.vy += ny * f * dt;
      b.vx -= nx * f * dt;
      b.vy -= ny * f * dt;
    }

    for (let i = 0; i < nCount; i++) {
      const n = nodes[i];
      if (!n.pin) {
        const toCx = c.x - n.x;
        const toCy = c.y - n.y;
        n.vx += (toCx * 0.0008) * dt;
        n.vy += (toCy * 0.0008) * dt;
      }

      const speed = Math.hypot(n.vx, n.vy);
      const maxSpeed = 520;
      if (speed > maxSpeed) {
        const s = maxSpeed / speed;
        n.vx *= s;
        n.vy *= s;
      }

      if (!n.pin) {
        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }

      n.vx *= damp;
      n.vy *= damp;

      const pad = 22;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.55;
      } else if (n.x > W - pad) {
        n.x = W - pad;
        n.vx *= -0.55;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.55;
      } else if (n.y > H - pad) {
        n.y = H - pad;
        n.vy *= -0.55;
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // vignette
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0.0)");
    g.addColorStop(1, "rgba(0,0,0,0.32)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // stars
    ctx.save();
    const sx = (W * 0.5 - lastPointerX) * 0.002;
    const sy = (H * 0.5 - lastPointerY) * 0.002;
    for (const s of stars) {
      const x = (s.x + sx) * W;
      const y = (s.y + sy) * H;
      ctx.fillStyle = `rgba(240,246,255,${s.a})`;
      ctx.beginPath();
      ctx.arc(x, y, s.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // edges
    for (const e of edges) {
      const a = nodes.find((n) => n.id === e.a);
      const b = nodes.find((n) => n.id === e.b);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const t = clamp(Math.abs(d - e.rest) / 120, 0, 1);
      const alpha = lerp(0.09, 0.22, t);
      ctx.strokeStyle = `rgba(122,240,192,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // nodes
    for (const n of nodes) {
      const isSel = selectedId === n.id;
      const isHover = hoveredId === n.id;
      const glow = isSel ? 0.55 : isHover ? 0.35 : 0.18;

      ctx.fillStyle = `hsla(${n.h}, 80%, 60%, ${glow})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${n.h}, 75%, 58%, 0.95)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSel ? "rgba(255,201,102,0.95)" : "rgba(240,246,255,0.18)";
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // labels
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.textBaseline = "middle";
    for (const n of nodes) {
      if (nodes.length > 55 && selectedId !== n.id && hoveredId !== n.id) continue;
      const padX = 8;
      const padY = 6;
      const t = n.label || "";
      if (!t) continue;
      const m = ctx.measureText(t);
      const w = m.width + padX * 2;
      const h = 22;
      const x = n.x + n.r + 10;
      const y = n.y;

      const bx = clamp(x, 10, W - w - 10);
      const by = clamp(y - h / 2, 10, H - h - 10);

      ctx.fillStyle = "rgba(5,8,14,0.42)";
      roundRect(ctx, bx, by, w, h, 10);
      ctx.fill();

      ctx.strokeStyle = "rgba(240,246,255,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "rgba(240,246,255,0.78)";
      ctx.fillText(t, bx + padX, by + h / 2 + 0.5);
    }
    ctx.restore();
  }

  function roundRect(c2d, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c2d.beginPath();
    c2d.moveTo(x + rr, y);
    c2d.arcTo(x + w, y, x + w, y + h, rr);
    c2d.arcTo(x + w, y + h, x, y + h, rr);
    c2d.arcTo(x, y + h, x, y, rr);
    c2d.arcTo(x, y, x + w, y, rr);
    c2d.closePath();
  }

  function tick(tNow) {
    const dtRaw = (tNow - lastT) / 1000;
    lastT = tNow;
    const dt = clamp(dtRaw, 0, 1 / 20);
    const steps = reducedMotion ? 1 : dt > 1 / 50 ? 2 : 1;
    for (let i = 0; i < steps; i++) step(dt / steps);
    draw();
    requestAnimationFrame(tick);
  }

  function initSeedFromHash() {
    const h = (location.hash || "").slice(1);
    if (h) return decodeURIComponent(h);
    const s = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    location.hash = encodeURIComponent(s);
    return s;
  }

  function wireUi() {
    btnAdd.addEventListener("click", () => {
      const c = center();
      const x = c.x + (rand() - 0.5) * 40;
      const y = c.y + (rand() - 0.5) * 40;
      const phrase = phraseInput.value;
      addNode(x, y, phrase);
      if (phrase.trim().length) phraseInput.value = "";
      selectedId = null;
      updateHud();
    });

    btnShuffle.addEventListener("click", () => newSeed());

    btnSound.addEventListener("click", async () => {
      soundOn = !soundOn;
      chirp.setEnabled(soundOn);
      btnSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
      btnSound.textContent = soundOn ? "sound on" : "sound off";
      writeSoundPref(soundOn);
      if (soundOn) await chirp.ensure().catch(() => {});
    });

    btnHelp.addEventListener("click", () => toggleHelp());
    btnCloseHelp.addEventListener("click", () => toggleHelp(false));
    help.addEventListener("click", (ev) => {
      if (ev.target === help) toggleHelp(false);
    });

    phraseInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        btnAdd.click();
      } else if (ev.key === "Escape") {
        phraseInput.blur();
      }
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.target === phraseInput) return;
      if (ev.key === "?" ) {
        ev.preventDefault();
        toggleHelp();
        return;
      }
      if (ev.key === "Escape") {
        selectedId = null;
        toggleHelp(false);
        updateHud();
        return;
      }
      if (ev.key === "r" || ev.key === "R") {
        ev.preventDefault();
        newSeed();
        return;
      }
      if (ev.key === "s" || ev.key === "S") {
        ev.preventDefault();
        saveState();
        return;
      }
      if (ev.key === "l" || ev.key === "L") {
        ev.preventDefault();
        loadState();
        return;
      }
    });

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      onPointerDown(ev);
    });
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", () => {
      pointerDown = false;
      draggingId = null;
      dragStarted = false;
    });

    window.addEventListener("resize", () => resize());
  }

  // boot
  resize();
  setSeed(initSeedFromHash());
  buildStars();
  wireUi();

  // Prefer stored state if present.
  const loaded = loadState();
  if (!loaded) resetGarden();

  requestAnimationFrame((t) => {
    lastT = t;
    requestAnimationFrame(tick);
  });
})();
