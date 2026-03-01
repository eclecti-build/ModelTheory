(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#canvas");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const ui = {
    statline: $("#statline"),
    overlay: $("#overlay"),
    footerHint: $("#footerHint"),

    btnRun: $("#btnRun"),
    btnStep: $("#btnStep"),
    btnClear: $("#btnClear"),
    btnRandomize: $("#btnRandomize"),
    btnSave: $("#btnSave"),

    ruleCount: $("#ruleCount"),
    speed: $("#speed"),
    maxPoints: $("#maxPoints"),
    quant: $("#quant"),
    showEdges: $("#showEdges"),
    softWrap: $("#softWrap"),

    vRuleCount: $("#vRuleCount"),
    vSpeed: $("#vSpeed"),
    vMaxPoints: $("#vMaxPoints"),
    vQuant: $("#vQuant"),
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function mod1(v) {
    v = v % 1;
    return v < 0 ? v + 1 : v;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, a, b) {
    return Math.floor(rng() * (b - a + 1)) + a;
  }

  function randSigned(rng) {
    return rng() * 2 - 1;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  function fmt(n) {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
    if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
    return `${n}`;
  }

  const state = {
    running: false,
    steps: 0,
    seed: 0,
    langSeed: 0,
    language: [],
    points: [],
    keyToIndex: new Map(),
    edges: [],
    lastNewAt: 0,
    hint: "",

    ruleCount: 5,
    speed: 36,
    maxPoints: 1200,
    quant: 620,
    showEdges: true,
    softWrap: true,
  };

  function quantKey(x, y) {
    const q = Math.max(16, state.quant | 0);
    const xi = Math.round(x * q);
    const yi = Math.round(y * q);
    return `${xi},${yi}`;
  }

  function resetAll(keepLanguage = true) {
    state.running = false;
    state.steps = 0;
    state.points.length = 0;
    state.keyToIndex.clear();
    state.edges.length = 0;
    state.lastNewAt = performance.now();
    ui.btnRun.textContent = "Run";
    if (!keepLanguage) {
      randomizeLanguage();
    }
    updateOverlay();
    updateStats();
  }

  function addPoint(x, y, gen, parents = null, isSeed = false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
    if (state.softWrap) {
      x = mod1(x);
      y = mod1(y);
    } else {
      x = clamp01(x);
      y = clamp01(y);
    }

    const k = quantKey(x, y);
    if (state.keyToIndex.has(k)) return state.keyToIndex.get(k);
    const idx = state.points.length;
    state.points.push({
      x,
      y,
      gen: gen | 0,
      bornAt: performance.now(),
      isSeed: !!isSeed,
      parents,
    });
    state.keyToIndex.set(k, idx);
    return idx;
  }

  function pickIndex(rng) {
    const n = state.points.length;
    if (n <= 0) return 0;
    const bias = 0.72;
    if (rng() < bias) {
      const tail = Math.min(n, 220);
      return n - 1 - randInt(rng, 0, tail - 1);
    }
    return randInt(rng, 0, n - 1);
  }

  function makeLanguage(langSeed, count) {
    const rng = mulberry32(langSeed >>> 0);
    const rules = [];
    const baseCount = Math.max(1, Math.min(12, count | 0));
    for (let i = 0; i < baseCount; i++) {
      const arity = rng() < 0.22 ? 1 : rng() < 0.72 ? 2 : 3;
      const kind = rng() < 0.55 ? "affine" : "warp";
      const a = lerp(0.25, 0.85, rng());
      const b = 1 - a;
      const rot = lerp(-Math.PI, Math.PI, randSigned(rng) * 0.65);
      const cs = Math.cos(rot);
      const sn = Math.sin(rot);
      const sx = lerp(0.55, 1.25, rng());
      const sy = lerp(0.55, 1.25, rng());
      const tx = randSigned(rng) * 0.18;
      const ty = randSigned(rng) * 0.18;
      const wx = lerp(0.6, 2.8, rng()) * (rng() < 0.5 ? -1 : 1);
      const wy = lerp(0.6, 2.8, rng()) * (rng() < 0.5 ? -1 : 1);
      const phase = rng() * Math.PI * 2;

      const name = `f${i + 1}`;
      const rule = {
        name,
        arity,
        kind,
        params: { a, b, cs, sn, sx, sy, tx, ty, wx, wy, phase },
        apply: null,
      };

      rule.apply = (...args) => {
        const p0 = args[0] || { x: 0.5, y: 0.5 };
        const p1 = args[1] || p0;
        const p2 = args[2] || p1;

        let x = p0.x;
        let y = p0.y;
        if (arity === 2) {
          x = a * p0.x + b * p1.x;
          y = a * p0.y + b * p1.y;
        } else if (arity === 3) {
          const w0 = lerp(0.18, 0.50, rng());
          const w1 = lerp(0.18, 0.50, rng());
          const w2 = Math.max(0.06, 1 - w0 - w1);
          x = w0 * p0.x + w1 * p1.x + w2 * p2.x;
          y = w0 * p0.y + w1 * p1.y + w2 * p2.y;
        }

        const dx = x - 0.5;
        const dy = y - 0.5;
        const rx = (dx * cs - dy * sn) * sx;
        const ry = (dx * sn + dy * cs) * sy;
        x = rx + 0.5 + tx;
        y = ry + 0.5 + ty;

        if (kind === "warp") {
          const warp = 0.028 + rng() * 0.022;
          x += Math.sin((y + phase) * wx) * warp;
          y += Math.cos((x - phase) * wy) * warp;
        }

        return { x, y };
      };

      rules.push(rule);
    }
    return rules;
  }

  function randomizeLanguage() {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    state.langSeed = seed;
    state.language = makeLanguage(seed, state.ruleCount);
    state.hint = `Rules: ${state.language
      .map((r) => `${r.name}:${r.arity}`)
      .slice(0, 8)
      .join(" ")}  (seed ${seed.toString(16)})`;
    ui.footerHint.textContent = state.hint;
    state.lastNewAt = performance.now();
    updateStats();
  }

  function stepOnce() {
    if (state.points.length === 0) return 0;
    if (state.points.length >= state.maxPoints) return 0;
    const rules = state.language;
    if (!rules || rules.length === 0) return 0;

    const rng = mulberry32(((state.langSeed + state.steps * 9973) ^ 0x9e3779b9) >>> 0);
    const rule = rules[randInt(rng, 0, rules.length - 1)];
    const idxs = [];
    const args = [];
    let maxGen = 0;

    for (let i = 0; i < rule.arity; i++) {
      const idx = pickIndex(rng);
      idxs.push(idx);
      const p = state.points[idx];
      args.push(p);
      if (p.gen > maxGen) maxGen = p.gen;
    }

    const out = rule.apply(...args);
    const child = addPoint(out.x, out.y, maxGen + 1, { rule: rule.name, args: idxs }, false);
    state.steps += 1;

    if (child >= 0) {
      state.lastNewAt = performance.now();
      if (state.showEdges && idxs.length >= 1) {
        state.edges.push({
          child,
          args: idxs.slice(0),
          rule: rule.name,
          at: performance.now(),
        });
        const limit = 1200;
        if (state.edges.length > limit) state.edges.splice(0, state.edges.length - limit);
      }
      return 1;
    }
    return 0;
  }

  function burst(n) {
    let added = 0;
    for (let i = 0; i < n; i++) {
      added += stepOnce();
      if (state.points.length >= state.maxPoints) break;
    }
    return added;
  }

  function updateOverlay() {
    const show = state.points.length === 0;
    ui.overlay.classList.toggle("hidden", !show);
  }

  function updateStats() {
    const pts = state.points.length;
    const steps = state.steps;
    const rules = state.language.length;
    const quietFor = Math.max(0, performance.now() - state.lastNewAt);
    const quiet = quietFor > 2200 && pts > 0 && !state.running;
    const quietLabel = quiet ? " | no new points recently" : "";

    ui.statline.textContent = `${fmt(pts)} points | ${fmt(steps)} steps | ${rules} rules${quietLabel}`;
    ui.vRuleCount.textContent = `${state.ruleCount}`;
    ui.vSpeed.textContent = `${state.speed}/frame`;
    ui.vMaxPoints.textContent = `${state.maxPoints}`;
    ui.vQuant.textContent = `${state.quant}`;

    ui.footerHint.textContent = state.hint || "";
  }

  function saveSnapshot() {
    const payload = {
      title: "Skolem Garden snapshot",
      at: new Date().toISOString(),
      langSeed: state.langSeed,
      ruleCount: state.ruleCount,
      maxPoints: state.maxPoints,
      quant: state.quant,
      softWrap: state.softWrap,
      points: state.points.map((p) => ({
        x: p.x,
        y: p.y,
        gen: p.gen,
        isSeed: p.isSeed,
      })),
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `skolem-garden-${payload.at.replace(/[:.]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  }

  function persistSettings() {
    const data = {
      ruleCount: state.ruleCount,
      speed: state.speed,
      maxPoints: state.maxPoints,
      quant: state.quant,
      showEdges: state.showEdges,
      softWrap: state.softWrap,
      langSeed: state.langSeed,
    };
    try {
      localStorage.setItem("skolemGarden.v1", JSON.stringify(data));
    } catch {}
  }

  function restoreSettings() {
    try {
      const raw = localStorage.getItem("skolemGarden.v1");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;
      if (Number.isFinite(data.ruleCount)) state.ruleCount = data.ruleCount | 0;
      if (Number.isFinite(data.speed)) state.speed = data.speed | 0;
      if (Number.isFinite(data.maxPoints)) state.maxPoints = data.maxPoints | 0;
      if (Number.isFinite(data.quant)) state.quant = data.quant | 0;
      if (typeof data.showEdges === "boolean") state.showEdges = data.showEdges;
      if (typeof data.softWrap === "boolean") state.softWrap = data.softWrap;
      if (Number.isFinite(data.langSeed)) state.langSeed = data.langSeed >>> 0;
    } catch {}
  }

  function syncUiToState() {
    ui.ruleCount.value = `${state.ruleCount}`;
    ui.speed.value = `${state.speed}`;
    ui.maxPoints.value = `${state.maxPoints}`;
    ui.quant.value = `${state.quant}`;
    ui.showEdges.checked = !!state.showEdges;
    ui.softWrap.checked = !!state.softWrap;
    updateStats();
  }

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw() {
    resize();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const now = performance.now();
    const pts = state.points;
    const edges = state.showEdges ? state.edges : [];

    ctx.save();
    ctx.globalCompositeOperation = "source-over";

    if (edges.length > 0 && pts.length > 0) {
      const fadeMs = 2600;
      ctx.lineWidth = Math.max(1, Math.floor(DPR()));
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const age = now - e.at;
        if (age > fadeMs) continue;
        const a = 1 - age / fadeMs;
        const child = pts[e.child];
        if (!child) continue;
        const cx = child.x * w;
        const cy = child.y * h;
        const hue = (child.gen * 24 + 210) % 360;
        ctx.strokeStyle = hsl(hue, 85, 68, 0.18 * a);
        ctx.beginPath();
        for (let j = 0; j < e.args.length; j++) {
          const p = pts[e.args[j]];
          if (!p) continue;
          ctx.moveTo(p.x * w, p.y * h);
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    }

    if (pts.length > 0) {
      const rBase = 2.2 * DPR();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const x = p.x * w;
        const y = p.y * h;
        const age = now - p.bornAt;
        const pop = age < 900 ? (1 - age / 900) : 0;
        const hue = (p.gen * 22 + 205) % 360;
        const sat = p.isSeed ? 92 : 78;
        const light = p.isSeed ? 70 : 62;
        const alpha = p.isSeed ? 0.92 : 0.78;
        const rr = p.isSeed ? rBase * 1.45 : rBase;

        if (pop > 0.001) {
          ctx.fillStyle = hsl(hue, 95, 72, 0.15 * pop);
          ctx.beginPath();
          ctx.arc(x, y, rr * (2.8 + 4.5 * pop), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = hsl(hue, sat, light, alpha);
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  let lastFrame = performance.now();
  function tick() {
    const now = performance.now();
    const dt = now - lastFrame;
    lastFrame = now;

    if (state.running) {
      const n = Math.max(1, state.speed | 0);
      const added = burst(n);
      if (state.points.length >= state.maxPoints) {
        state.running = false;
        ui.btnRun.textContent = "Run";
      }
      if (added === 0 && dt > 0 && state.points.length > 0) {
        const quietFor = now - state.lastNewAt;
        if (quietFor > 1400 && state.points.length > 40) {
          state.running = false;
          ui.btnRun.textContent = "Run";
        }
      }
      updateStats();
    }

    draw();
    requestAnimationFrame(tick);
  }

  function plantFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width;
    const y = (ev.clientY - rect.top) / rect.height;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const cluster = ev.shiftKey ? 7 : 1;
    const rng = mulberry32((((x * 1e6) | 0) ^ ((y * 1e6) | 0) ^ state.langSeed) >>> 0);
    for (let i = 0; i < cluster; i++) {
      const jx = (randSigned(rng) * 0.022) / (cluster > 1 ? 1 : 2);
      const jy = (randSigned(rng) * 0.022) / (cluster > 1 ? 1 : 2);
      addPoint(x + jx, y + jy, 0, null, true);
    }
    updateOverlay();
    state.lastNewAt = performance.now();
    updateStats();
  }

  function wireUi() {
    ui.btnRun.addEventListener("click", () => {
      if (state.points.length === 0) return;
      state.running = !state.running;
      ui.btnRun.textContent = state.running ? "Pause" : "Run";
      updateStats();
      persistSettings();
    });

    ui.btnStep.addEventListener("click", () => {
      if (state.points.length === 0) return;
      state.running = false;
      ui.btnRun.textContent = "Run";
      burst(1);
      updateOverlay();
      updateStats();
      persistSettings();
    });

    ui.btnClear.addEventListener("click", () => {
      resetAll(true);
      persistSettings();
    });

    ui.btnRandomize.addEventListener("click", () => {
      state.running = false;
      ui.btnRun.textContent = "Run";
      randomizeLanguage();
      state.language = makeLanguage(state.langSeed, state.ruleCount);
      state.edges.length = 0;
      state.lastNewAt = performance.now();
      updateStats();
      persistSettings();
    });

    ui.btnSave.addEventListener("click", () => {
      saveSnapshot();
    });

    ui.ruleCount.addEventListener("input", () => {
      state.ruleCount = parseInt(ui.ruleCount.value, 10) | 0;
      state.language = makeLanguage(state.langSeed, state.ruleCount);
      state.hint = `Rules: ${state.language
        .map((r) => `${r.name}:${r.arity}`)
        .slice(0, 8)
        .join(" ")}  (seed ${state.langSeed.toString(16)})`;
      updateStats();
    });
    ui.ruleCount.addEventListener("change", persistSettings);

    ui.speed.addEventListener("input", () => {
      state.speed = parseInt(ui.speed.value, 10) | 0;
      updateStats();
    });
    ui.speed.addEventListener("change", persistSettings);

    ui.maxPoints.addEventListener("input", () => {
      state.maxPoints = parseInt(ui.maxPoints.value, 10) | 0;
      updateStats();
    });
    ui.maxPoints.addEventListener("change", persistSettings);

    ui.quant.addEventListener("input", () => {
      state.quant = parseInt(ui.quant.value, 10) | 0;
      state.keyToIndex.clear();
      for (let i = 0; i < state.points.length; i++) {
        const p = state.points[i];
        state.keyToIndex.set(quantKey(p.x, p.y), i);
      }
      updateStats();
    });
    ui.quant.addEventListener("change", persistSettings);

    ui.showEdges.addEventListener("change", () => {
      state.showEdges = !!ui.showEdges.checked;
      updateStats();
      persistSettings();
    });

    ui.softWrap.addEventListener("change", () => {
      state.softWrap = !!ui.softWrap.checked;
      updateStats();
      persistSettings();
    });

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      plantFromEvent(ev);
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        if (state.points.length === 0) return;
        state.running = !state.running;
        ui.btnRun.textContent = state.running ? "Pause" : "Run";
        updateStats();
        persistSettings();
        return;
      }
      const k = (ev.key || "").toLowerCase();
      if (k === "s") {
        if (state.points.length === 0) return;
        state.running = false;
        ui.btnRun.textContent = "Run";
        burst(1);
        updateStats();
        persistSettings();
      } else if (k === "c") {
        resetAll(true);
        persistSettings();
      } else if (k === "r") {
        state.running = false;
        ui.btnRun.textContent = "Run";
        randomizeLanguage();
        state.language = makeLanguage(state.langSeed, state.ruleCount);
        state.edges.length = 0;
        updateStats();
        persistSettings();
      }
    });

    window.addEventListener("resize", () => {
      resize();
    });
  }

  function init() {
    restoreSettings();
    if (!state.langSeed) randomizeLanguage();
    state.language = makeLanguage(state.langSeed, state.ruleCount);
    state.hint = `Rules: ${state.language
      .map((r) => `${r.name}:${r.arity}`)
      .slice(0, 8)
      .join(" ")}  (seed ${state.langSeed.toString(16)})`;
    ui.footerHint.textContent = state.hint;

    syncUiToState();
    wireUi();
    updateOverlay();
    resize();
    requestAnimationFrame(tick);
  }

  init();
})();
