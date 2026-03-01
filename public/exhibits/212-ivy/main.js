(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";

  /** @type {SVGSVGElement} */
  const svg = /** @type {any} */ (document.getElementById("stage"));
  /** @type {SVGGElement} */
  const vinesG = /** @type {any} */ (document.getElementById("vines"));
  /** @type {SVGGElement} */
  const leavesG = /** @type {any} */ (document.getElementById("leaves"));
  /** @type {SVGRectElement} */
  const bg = /** @type {any} */ (document.getElementById("bg"));
  const hint = document.getElementById("hint");
  const soundBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById("soundBtn"));
  const clearBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById("clearBtn"));

  if (!svg || !vinesG || !leavesG || !bg) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    w: 1,
    h: 1,
    pointer: {
      x: 0.5,
      y: 0.5,
      down: false,
      ever: false,
    },
    vines: /** @type {Vine[]} */ ([]),
    leaves: /** @type {Leaf[]} */ ([]),
    audio: /** @type {AudioState} */ ({
      enabled: false,
      ctx: null,
      master: null,
      lastPing: 0,
    }),
    seed: Math.random() * 10_000,
  };

  const LIMITS = {
    maxVines: 12,
    maxPoints: 220,
    maxLeaves: 320,
  };

  /**
   * @typedef {{x:number, y:number}} Vec2
   * @typedef {{points: Vec2[], tip: Vec2, width: number, speed: number, curl: number, age: number, pathEl: SVGPathElement, nextLeafAt: number, alive: boolean, hue: number, id: number}} Vine
   * @typedef {{x:number, y:number, a:number, s:number, born:number, life:number, el: SVGGElement, fill:string}} Leaf
   * @typedef {{enabled:boolean, ctx: AudioContext | null, master: GainNode | null, lastPing: number}} AudioState
   */

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function len(x, y) {
    return Math.hypot(x, y);
  }

  function norm(vx, vy) {
    const l = Math.hypot(vx, vy) || 1;
    return { x: vx / l, y: vy / l };
  }

  function rand01() {
    state.seed = (state.seed * 1664525 + 1013904223) % 4294967296;
    return state.seed / 4294967296;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function sizeStage() {
    const r = svg.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    if (w === state.w && h === state.h) return;

    state.w = w;
    state.h = h;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    bg.setAttribute("width", String(w));
    bg.setAttribute("height", String(h));
  }

  sizeStage();
  const ro = new ResizeObserver(() => sizeStage());
  ro.observe(document.body);

  function toNorm(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const x = (clientX - r.left) / Math.max(1, r.width);
    const y = (clientY - r.top) / Math.max(1, r.height);
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  }

  function fieldAngle(x, y, t) {
    const tt = t * 0.00012;
    const a = Math.sin((x * 8.1 + y * 5.3 + tt) * Math.PI * 2);
    const b = Math.cos((x * 2.6 - y * 9.2 - tt * 0.7) * Math.PI * 2);
    const c = Math.sin((x * 12.0 - y * 3.4 + tt * 1.6) * Math.PI * 2);
    const d = Math.cos((x * 6.0 + y * 6.0 - tt * 1.1) * Math.PI * 2);
    const mix = 0.55 * a + 0.35 * b + 0.20 * c + 0.25 * d;
    return mix * 1.8;
  }

  function edgeTangent(x, y) {
    const dl = x;
    const dr = 1 - x;
    const dt = y;
    const db = 1 - y;
    const m = Math.min(dl, dr, dt, db);

    if (m === dl) return { x: 0.05, y: -1 };
    if (m === dr) return { x: -0.05, y: -1 };
    if (m === dt) return { x: (x < 0.5 ? -1 : 1), y: 0.05 };
    return { x: 0, y: -1 };
  }

  function pointsToPath(points) {
    if (points.length < 2) return "";
    const w = state.w;
    const h = state.h;

    const p0 = points[0];
    let d = `M ${(p0.x * w).toFixed(2)} ${(p0.y * h).toFixed(2)}`;
    if (points.length === 2) {
      const p1 = points[1];
      d += ` L ${(p1.x * w).toFixed(2)} ${(p1.y * h).toFixed(2)}`;
      return d;
    }

    for (let i = 1; i < points.length - 1; i++) {
      const c = points[i];
      const n = points[i + 1];
      const mx = (c.x + n.x) * 0.5;
      const my = (c.y + n.y) * 0.5;
      d += ` Q ${(c.x * w).toFixed(2)} ${(c.y * h).toFixed(2)} ${(mx * w).toFixed(2)} ${(my * h).toFixed(2)}`;
    }

    const last = points[points.length - 1];
    d += ` L ${(last.x * w).toFixed(2)} ${(last.y * h).toFixed(2)}`;
    return d;
  }

  function ensureAudio() {
    if (!state.audio.enabled) return;
    if (state.audio.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.14;
    master.connect(ctx.destination);
    state.audio.ctx = ctx;
    state.audio.master = master;
  }

  async function resumeAudio() {
    if (!state.audio.enabled) return;
    ensureAudio();
    const ctx = state.audio.ctx;
    if (!ctx) return;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  function pingAudio(t) {
    const ctx = state.audio.ctx;
    const master = state.audio.master;
    if (!state.audio.enabled || !ctx || !master) return;
    if (t - state.audio.lastPing < 120) return;
    state.audio.lastPing = t;

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();

    f.type = "lowpass";
    f.frequency.value = 900 + rand01() * 600;
    f.Q.value = 0.7;

    o.type = "triangle";
    o.frequency.value = 220 + rand01() * 420;

    const now = ctx.currentTime;
    const a = 0.001;
    const d = 0.06;
    const r = 0.12;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + a);
    g.gain.exponentialRampToValueAtTime(0.05, now + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d + r);

    o.connect(f);
    f.connect(g);
    g.connect(master);

    o.start(now);
    o.stop(now + a + d + r + 0.02);
  }

  function setSound(enabled) {
    state.audio.enabled = enabled;
    try {
      localStorage.setItem("ivy.sound", enabled ? "1" : "0");
    } catch {
      // ignore
    }
    if (soundBtn) {
      soundBtn.textContent = enabled ? "Sound: on" : "Sound: off";
      soundBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    }
    if (enabled) ensureAudio();
  }

  function initSoundFromStorage() {
    let enabled = false;
    try {
      enabled = localStorage.getItem("ivy.sound") === "1";
    } catch {
      enabled = false;
    }
    setSound(enabled);
  }

  initSoundFromStorage();

  let nextId = 1;

  function addVine(x, y) {
    while (state.vines.length >= LIMITS.maxVines) {
      const v = state.vines.shift();
      if (v) v.pathEl.remove();
    }

    /** @type {SVGPathElement} */
    const path = document.createElementNS(NS, "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "url(#vineStroke)");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.style.opacity = "0.96";

    const width = lerp(1.1, 2.9, rand01());
    path.setAttribute("stroke-width", width.toFixed(2));
    vinesG.appendChild(path);

    /** @type {Vine} */
    const vine = {
      points: [{ x, y }],
      tip: { x, y },
      width,
      speed: lerp(0.08, 0.14, rand01()) * (prefersReducedMotion ? 0.35 : 1),
      curl: lerp(0.6, 1.35, rand01()),
      age: 0,
      pathEl: path,
      nextLeafAt: lerp(0.12, 0.22, rand01()),
      alive: true,
      hue: lerp(-6, 10, rand01()),
      id: nextId++,
    };

    state.vines.push(vine);
    return vine;
  }

  function clearAll() {
    state.vines = [];
    state.leaves = [];
    while (vinesG.firstChild) vinesG.removeChild(vinesG.firstChild);
    while (leavesG.firstChild) leavesG.removeChild(leavesG.firstChild);
    seedInitial();
  }

  function seedInitial() {
    const baseY = lerp(0.86, 0.94, rand01());
    addVine(lerp(0.18, 0.26, rand01()), baseY);
    addVine(lerp(0.74, 0.82, rand01()), baseY);
    addVine(lerp(0.46, 0.54, rand01()), lerp(0.88, 0.96, rand01()));
  }

  seedInitial();

  function spawnLeaf(x, y, a, s, t) {
    while (state.leaves.length >= LIMITS.maxLeaves) {
      const old = state.leaves.shift();
      if (old) old.el.remove();
    }

    const g = document.createElementNS(NS, "g");
    const p = document.createElementNS(NS, "path");
    const stem = document.createElementNS(NS, "path");

    const tone = rand01();
    const fill = tone < 0.65 ? "rgba(42, 122, 79, 0.88)" : "rgba(31, 107, 69, 0.88)";

    p.setAttribute(
      "d",
      "M 0 0 C 7 -3 12 -10 8 -16 C 2 -25 -10 -22 -12 -10 C -13 -2 -6 2 0 0 Z"
    );
    p.setAttribute("fill", fill);
    p.setAttribute("stroke", "rgba(22, 54, 37, 0.22)");
    p.setAttribute("stroke-width", "0.6");

    stem.setAttribute("d", "M 0 0 C -2 2 -4 5 -6 8");
    stem.setAttribute("fill", "none");
    stem.setAttribute("stroke", "rgba(22, 54, 37, 0.28)");
    stem.setAttribute("stroke-width", "0.7");
    stem.setAttribute("stroke-linecap", "round");

    const ap = document.createElementNS(NS, "animate");
    ap.setAttribute("attributeName", "opacity");
    ap.setAttribute("values", "0;1");
    ap.setAttribute("dur", "320ms");
    ap.setAttribute("fill", "freeze");

    const at = document.createElementNS(NS, "animateTransform");
    at.setAttribute("attributeName", "transform");
    at.setAttribute("type", "scale");
    at.setAttribute("values", "0.45;1");
    at.setAttribute("dur", "420ms");
    at.setAttribute("fill", "freeze");
    at.setAttribute("additive", "sum");

    g.appendChild(stem);
    g.appendChild(p);
    g.appendChild(ap);
    g.appendChild(at);
    leavesG.appendChild(g);

    /** @type {Leaf} */
    const leaf = {
      x,
      y,
      a,
      s,
      born: t,
      life: 40_000 + rand01() * 30_000,
      el: g,
      fill,
    };
    state.leaves.push(leaf);
    return leaf;
  }

  function updateLeaves(t) {
    const w = state.w;
    const h = state.h;
    for (let i = state.leaves.length - 1; i >= 0; i--) {
      const leaf = state.leaves[i];
      const age = t - leaf.born;
      if (age > leaf.life) {
        leaf.el.remove();
        state.leaves.splice(i, 1);
        continue;
      }
      const fade = 1 - smoothstep(leaf.life * 0.72, leaf.life, age);
      const px = leaf.x * w;
      const py = leaf.y * h;
      leaf.el.setAttribute(
        "transform",
        `translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${(leaf.a * 180 / Math.PI).toFixed(2)}) scale(${leaf.s.toFixed(3)})`
      );
      leaf.el.setAttribute("opacity", (0.92 * fade).toFixed(3));
    }
  }

  function stepVine(vine, dt, t) {
    if (!vine.alive) return;

    vine.age += dt;

    const tip = vine.tip;
    const m = 0.04;
    const edge = edgeTangent(tip.x, tip.y);
    const edgeDir = norm(edge.x, edge.y);

    const a = fieldAngle(tip.x, tip.y, t) * vine.curl;
    const flow = { x: Math.cos(a), y: Math.sin(a) };

    const up = { x: 0, y: -1 };

    let px = 0;
    let py = 0;
    if (state.pointer.down) {
      const dx = state.pointer.x - tip.x;
      const dy = state.pointer.y - tip.y;
      const d = Math.max(0.0001, Math.hypot(dx, dy));
      const pull = smoothstep(0.20, 0.02, d) * 0.65;
      px = (dx / d) * pull;
      py = (dy / d) * pull;
    }

    const mixX = 0.62 * up.x + 0.24 * flow.x + 0.22 * edgeDir.x + px;
    const mixY = 0.62 * up.y + 0.24 * flow.y + 0.22 * edgeDir.y + py;
    const dir = norm(mixX, mixY);

    const speed = vine.speed;
    const step = speed * dt;

    const wob = (Math.sin((t * 0.001) + vine.id) + Math.sin((t * 0.0017) - vine.id * 0.7)) * 0.0025;
    let nx = tip.x + (dir.x * step) + wob;
    let ny = tip.y + (dir.y * step) - Math.abs(wob) * 0.6;

    if (nx < m) nx = m + (m - nx) * 0.35;
    if (nx > 1 - m) nx = (1 - m) - (nx - (1 - m)) * 0.35;
    if (ny < m) ny = m + (m - ny) * 0.35;
    if (ny > 1 - m) ny = (1 - m) - (ny - (1 - m)) * 0.35;

    const last = vine.points[vine.points.length - 1];
    const dd = Math.hypot((nx - last.x) * state.w, (ny - last.y) * state.h);
    const minStepPx = lerp(2.6, 4.4, clamp(vine.width / 3.0, 0, 1));
    if (dd >= minStepPx) {
      vine.tip = { x: nx, y: ny };
      vine.points.push(vine.tip);
    } else {
      vine.tip = { x: nx, y: ny };
      vine.points[vine.points.length - 1] = vine.tip;
    }

    const progress = vine.points.length / LIMITS.maxPoints;
    const th = vine.width * (1 - smoothstep(0.35, 1.0, progress) * 0.55);
    vine.pathEl.setAttribute("stroke-width", th.toFixed(2));

    const dToSpawn = Math.hypot(vine.tip.x - last.x, vine.tip.y - last.y);
    vine.nextLeafAt -= dToSpawn;
    if (vine.nextLeafAt <= 0 && vine.points.length > 10) {
      vine.nextLeafAt = lerp(0.06, 0.14, rand01());
      const p = vine.points[vine.points.length - 1];
      const pp = vine.points[vine.points.length - 3] || vine.points[vine.points.length - 2] || p;
      const ang = Math.atan2(p.y - pp.y, p.x - pp.x) + lerp(-0.9, 0.9, rand01());
      const scale = lerp(0.35, 0.72, rand01()) * (1 + vine.width * 0.08);
      spawnLeaf(p.x, p.y, ang, scale, t);
      pingAudio(t);
    }

    if (vine.points.length >= LIMITS.maxPoints) {
      vine.alive = false;
      vine.pathEl.style.opacity = "0.86";
    }
  }

  function renderVines() {
    for (const vine of state.vines) {
      const d = pointsToPath(vine.points);
      vine.pathEl.setAttribute("d", d);
    }
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    state.pointer.ever = true;
    const p = toNorm(e.clientX, e.clientY);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    addVine(p.x, p.y);
    if (hint && hint.textContent) hint.textContent = "Drag to bend the growth. Tap again to plant more.";
    resumeAudio();
  }

  function onPointerMove(e) {
    const p = toNorm(e.clientX, e.clientY);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  svg.addEventListener("pointerdown", onPointerDown, { passive: true });
  svg.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });

  if (soundBtn) {
    soundBtn.addEventListener("click", async () => {
      setSound(!state.audio.enabled);
      await resumeAudio();
      if (hint && state.audio.enabled) hint.textContent = "Sound is on. It only plays little leaf pings.";
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      clearAll();
      if (hint) hint.textContent = "Click or tap to plant. Drag to guide.";
    });
  }

  let last = performance.now();

  function tick(now) {
    sizeStage();
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
    last = now;

    const steps = prefersReducedMotion ? 1 : (dt > 0.026 ? 2 : 1);
    const sdt = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (const vine of state.vines) stepVine(vine, sdt, now);
    }

    renderVines();
    updateLeaves(now);

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
