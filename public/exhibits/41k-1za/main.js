(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const atlasCanvas = $("atlas");
  const focusCanvas = $("focus");
  const regenBtn = $("regen");
  const nSlider = $("n");
  const pSlider = $("p");
  const nOut = $("nOut");
  const pOut = $("pOut");
  const phiSel = $("phi");
  const badge = $("badge");
  const explain = $("explain");
  const soundBtn = $("sound");
  const helpBtn = $("help");
  const modal = $("modal");
  const closeHelp = $("closeHelp");
  const seedOut = $("seed");

  const DPR = Math.min(2, window.devicePixelRatio || 1);

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  // Deterministic PRNG (mulberry32) to make a stable "seed" line.
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function resizeCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * DPR));
    const h = Math.max(1, Math.floor(rect.height * DPR));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return ctx;
  }

  function makeModel(n, p, rnd) {
    const R = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      for (let j = 0; j < n; j++) {
        row[j] = rnd() < p;
      }
      R[i] = row;
    }
    return { n, R };
  }

  function pickWitness(witness) {
    if (!witness) return "";
    const parts = [];
    for (const k of Object.keys(witness)) {
      parts.push(`${k}=${witness[k]}`);
    }
    return parts.join(", ");
  }

  // A tiny first-order evaluator for a fixed relation symbol R(x,y).
  // Variables are indices 0..n-1. Environments are plain objects: {x: 0, y: 2, ...}
  function atomR(model, env, x, y) {
    return !!model.R[env[x]][env[y]];
  }
  function atomEq(env, x, y) {
    return env[x] === env[y];
  }

  function evalFormula(formula, model) {
    const env = Object.create(null);
    return formula.eval(model, env);
  }

  function Forall(v, sub) {
    return {
      kind: "forall",
      v,
      sub,
      eval(model, env) {
        for (let a = 0; a < model.n; a++) {
          env[v] = a;
          const r = sub.eval(model, env);
          if (!r.value) {
            return { value: false, witness: { [v]: a, ...(r.witness || {}) } };
          }
        }
        return { value: true, witness: null };
      },
    };
  }

  function Exists(v, sub) {
    return {
      kind: "exists",
      v,
      sub,
      eval(model, env) {
        for (let a = 0; a < model.n; a++) {
          env[v] = a;
          const r = sub.eval(model, env);
          if (r.value) {
            return { value: true, witness: { [v]: a, ...(r.witness || {}) } };
          }
        }
        return { value: false, witness: null };
      },
    };
  }

  function Not(sub) {
    return {
      kind: "not",
      sub,
      eval(model, env) {
        const r = sub.eval(model, env);
        return { value: !r.value, witness: null };
      },
    };
  }

  function And(a, b) {
    return {
      kind: "and",
      a,
      b,
      eval(model, env) {
        const ra = a.eval(model, env);
        if (!ra.value) return ra;
        const rb = b.eval(model, env);
        if (!rb.value) return rb;
        return { value: true, witness: { ...(ra.witness || {}), ...(rb.witness || {}) } };
      },
    };
  }

  function Or(a, b) {
    return {
      kind: "or",
      a,
      b,
      eval(model, env) {
        const ra = a.eval(model, env);
        if (ra.value) return ra;
        const rb = b.eval(model, env);
        if (rb.value) return rb;
        return { value: false, witness: ra.witness || rb.witness || null };
      },
    };
  }

  function Imp(a, b) {
    return Or(Not(a), b);
  }

  function Rxy(x, y) {
    return {
      kind: "R",
      x,
      y,
      eval(model, env) {
        return { value: atomR(model, env, x, y), witness: null };
      },
    };
  }

  function Eq(x, y) {
    return {
      kind: "eq",
      x,
      y,
      eval(_model, env) {
        return { value: atomEq(env, x, y), witness: null };
      },
    };
  }

  function fmt(formula) {
    return formula.text;
  }

  const FORMULAS = [
    {
      key: "serial",
      text: "∀x ∃y R(x,y)",
      detail: "Every node points to some node.",
      eval: (model, env) => Forall("x", Exists("y", Rxy("x", "y"))).eval(model, env),
    },
    {
      key: "inverse-serial",
      text: "∀y ∃x R(x,y)",
      detail: "Every node has some incoming edge.",
      eval: (model, env) => Forall("y", Exists("x", Rxy("x", "y"))).eval(model, env),
    },
    {
      key: "irreflexive",
      text: "∀x ¬R(x,x)",
      detail: "No self loops.",
      eval: (model, env) => Forall("x", Not(Rxy("x", "x"))).eval(model, env),
    },
    {
      key: "reflexive",
      text: "∀x R(x,x)",
      detail: "Every node has a loop.",
      eval: (model, env) => Forall("x", Rxy("x", "x")).eval(model, env),
    },
    {
      key: "antisymm",
      text: "∀x∀y (R(x,y) ∧ R(y,x) → x=y)",
      detail: "Two way edges only happen on equal nodes.",
      eval: (model, env) =>
        Forall(
          "x",
          Forall("y", Imp(And(Rxy("x", "y"), Rxy("y", "x")), Eq("x", "y")))
        ).eval(model, env),
    },
    {
      key: "triangle",
      text: "∃x∃y∃z (x≠y ∧ y≠z ∧ z≠x ∧ R(x,y) ∧ R(y,z) ∧ R(z,x))",
      detail: "A directed 3 cycle exists.",
      eval: (model, env) =>
        Exists(
          "x",
          Exists(
            "y",
            Exists(
              "z",
              And(
                And(And(Not(Eq("x", "y")), Not(Eq("y", "z"))), Not(Eq("z", "x"))),
                And(And(Rxy("x", "y"), Rxy("y", "z")), Rxy("z", "x"))
              )
            )
          )
        ).eval(model, env),
    },
    {
      key: "two-colorable",
      text: "∃a∃b (a≠b ∧ ¬R(a,b) ∧ ¬R(b,a))",
      detail: "Two distinct nodes avoid each other.",
      eval: (model, env) =>
        Exists(
          "a",
          Exists(
            "b",
            And(Not(Eq("a", "b")), And(Not(Rxy("a", "b")), Not(Rxy("b", "a"))))
          )
        ).eval(model, env),
    },
  ].map((f) => ({ ...f, toString: () => f.text }));

  // Atlas state
  const ATLAS = {
    cols: 6,
    rows: 4,
    worlds: [],
    focusIndex: 0,
    rotation: 0,
    drag: { on: false, x0: 0, r0: 0 },
  };

  function makeAtlas(n, p, seed) {
    const rnd = mulberry32(seed >>> 0);
    const worlds = [];
    const total = ATLAS.cols * ATLAS.rows;
    for (let i = 0; i < total; i++) {
      // Each tile gets its own sub-seed.
      const s = ((seed ^ (i * 0x9e3779b9)) + (rnd() * 1e9) + 0x7f4a7c15) >>> 0;
      const rndi = mulberry32(s);
      const model = makeModel(n, p, rndi);
      worlds.push({ seed: s, model, lastValue: null });
    }
    ATLAS.worlds = worlds;
    ATLAS.focusIndex = clamp(ATLAS.focusIndex, 0, worlds.length - 1);
  }

  function nodePositions(n, cx, cy, radius, rot) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i * Math.PI * 2) / n;
      pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
    }
    return pts;
  }

  function drawWorld(ctx, model, rect, rot, truth, focused, witness) {
    const { x, y, w, h } = rect;
    const pad = Math.max(8, Math.min(w, h) * 0.08);
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const r = Math.max(10, Math.min(w, h) * 0.32);
    const pts = nodePositions(model.n, cx, cy, r, rot);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 14);
    ctx.clip();

    const base = truth ? "rgba(86,240,178,0.08)" : "rgba(255,93,108,0.06)";
    const base2 = focused ? "rgba(138,168,255,0.10)" : "rgba(255,255,255,0.03)";
    ctx.fillStyle = base2;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h);

    // Edges
    ctx.lineWidth = Math.max(1, Math.min(2.2, (w + h) * 0.0022));
    ctx.strokeStyle = truth ? "rgba(86,240,178,0.28)" : "rgba(255,255,255,0.16)";
    for (let i = 0; i < model.n; i++) {
      for (let j = 0; j < model.n; j++) {
        if (!model.R[i][j]) continue;
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[j];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const L = Math.hypot(dx, dy) || 1;
        const ux = dx / L;
        const uy = dy / L;
        const s1 = 6 + pad * 0.12;
        const s2 = 10 + pad * 0.12;
        ctx.beginPath();
        ctx.moveTo(x1 + ux * s1, y1 + uy * s1);
        ctx.lineTo(x2 - ux * s2, y2 - uy * s2);
        ctx.stroke();
      }
    }

    // Nodes
    const nodeR = Math.max(2.8, Math.min(5.2, (w + h) * 0.006));
    for (let i = 0; i < model.n; i++) {
      const [px, py] = pts[i];
      ctx.beginPath();
      ctx.arc(px, py, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();
      if (witness && (witness.x === i || witness.y === i || witness.z === i || witness.a === i || witness.b === i)) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(255,210,93,0.85)";
        ctx.stroke();
      }
    }

    // Border
    ctx.lineWidth = focused ? 2 : 1;
    ctx.strokeStyle = focused ? "rgba(138,168,255,0.45)" : "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 14);
    ctx.stroke();

    // Caption
    ctx.font = `${Math.max(10, Math.floor((w + h) * 0.018))}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
    ctx.fillStyle = "rgba(255,255,255,0.60)";
    ctx.textBaseline = "alphabetic";
    const cap = truth ? "true" : "false";
    ctx.fillText(cap, x + pad, y + h - pad * 0.6);

    ctx.restore();
  }

  function layoutAtlas(ctx) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const gap = Math.floor(Math.min(W, H) * 0.02);
    const pad = gap;
    const cols = ATLAS.cols;
    const rows = ATLAS.rows;
    const tileW = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols);
    const tileH = Math.floor((H - pad * 2 - gap * (rows - 1)) / rows);
    const rects = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = pad + c * (tileW + gap);
        const y = pad + r * (tileH + gap);
        rects.push({ x, y, w: tileW, h: tileH });
      }
    }
    return rects;
  }

  function drawAtlas() {
    const ctx = resizeCanvas(atlasCanvas);
    const rects = layoutAtlas(ctx);
    const f = FORMULAS[phiSel.selectedIndex] || FORMULAS[0];
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    for (let i = 0; i < ATLAS.worlds.length; i++) {
      const world = ATLAS.worlds[i];
      const res = evalFormula(f, world.model);
      world.lastValue = res.value;
      drawWorld(ctx, world.model, rects[i], ATLAS.rotation * 0.15 + i * 0.02, res.value, i === ATLAS.focusIndex, null);
    }
    ATLAS._rects = rects;
  }

  function drawFocus() {
    const ctx = resizeCanvas(focusCanvas);
    const world = ATLAS.worlds[ATLAS.focusIndex];
    const f = FORMULAS[phiSel.selectedIndex] || FORMULAS[0];
    if (!world) return;

    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.clearRect(0, 0, W, H);

    const res = evalFormula(f, world.model);
    const focusedRect = { x: 0, y: 0, w: W, h: H };
    drawWorld(ctx, world.model, focusedRect, ATLAS.rotation, res.value, true, res.witness);

    const t = res.value ? "true" : "false";
    badge.textContent = t;
    badge.style.borderColor = res.value ? "rgba(86,240,178,0.45)" : "rgba(255,93,108,0.45)";
    badge.style.background = res.value ? "rgba(86,240,178,0.08)" : "rgba(255,93,108,0.06)";
    badge.style.color = res.value ? "rgba(86,240,178,0.95)" : "rgba(255,93,108,0.95)";

    const wit = pickWitness(res.witness);
    const detail = f.detail ? ` ${f.detail}` : "";
    if (wit) {
      explain.textContent = res.value ? `Witness: ${wit}.${detail}` : `Counterexample: ${wit}.${detail}`;
    } else {
      explain.textContent = res.value ? `No witness needed.${detail}` : `No witness found.${detail}`;
    }

    // Truth-change sound for focus
    if (SOUND.on) {
      const prev = world._prevTruth;
      if (prev !== undefined && prev !== res.value) {
        SOUND.ping(res.value);
      }
      world._prevTruth = res.value;
    } else {
      world._prevTruth = res.value;
    }
  }

  function render() {
    drawAtlas();
    drawFocus();
  }

  function hitTestAtlas(px, py) {
    const rects = ATLAS._rects || [];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return i;
    }
    return -1;
  }

  function canvasPoint(canvas, ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * DPR;
    const y = (ev.clientY - rect.top) * DPR;
    return [x, y];
  }

  // Optional short tones, no background audio.
  const SOUND = {
    on: false,
    ctx: null,
    master: null,
    ping(ok) {
      const ctx = this.ctx;
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      const f1 = ok ? 294 : 196;
      const f2 = ok ? 440 : 233;
      o1.type = ok ? "sine" : "triangle";
      o2.type = ok ? "sine" : "square";
      o1.frequency.setValueAtTime(f1, t0);
      o2.frequency.setValueAtTime(f2, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(ok ? 0.10 : 0.065, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o1.connect(g);
      o2.connect(g);
      g.connect(this.master);
      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + 0.19);
      o2.stop(t0 + 0.19);
    },
    async enable() {
      if (this.on) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.6;
        this.master.connect(this.ctx.destination);
      }
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
      this.on = true;
    },
    disable() {
      this.on = false;
    },
  };

  // UI wiring
  function updateSliders() {
    const n = parseInt(nSlider.value, 10);
    const p = parseInt(pSlider.value, 10) / 100;
    nOut.textContent = String(n);
    pOut.textContent = p.toFixed(2);
    return { n, p };
  }

  function setSeedLine(seed, n, p, phiKey) {
    const s = `seed=${seed.toString(16).padStart(8, "0")} n=${n} p=${p.toFixed(2)} phi=${phiKey}`;
    seedOut.textContent = s;
  }

  function newSessionSeed() {
    const raw = `${Date.now()}|${Math.random()}|${navigator.userAgent}|${screen.width}x${screen.height}`;
    return hash32(raw);
  }

  let sessionSeed = newSessionSeed();

  function rebuild() {
    const { n, p } = updateSliders();
    const phi = FORMULAS[phiSel.selectedIndex] || FORMULAS[0];
    const seed = (sessionSeed ^ hash32(`${n}|${p}|${phi.key}`)) >>> 0;
    makeAtlas(n, p, seed);
    setSeedLine(seed, n, p, phi.key);
    render();
  }

  // Populate sentences.
  function initFormulas() {
    phiSel.innerHTML = "";
    for (const f of FORMULAS) {
      const opt = document.createElement("option");
      opt.value = f.key;
      opt.textContent = fmt(f);
      phiSel.appendChild(opt);
    }
    phiSel.selectedIndex = 0;
  }

  function openHelp() {
    modal.hidden = false;
  }
  function closeModal() {
    modal.hidden = true;
  }

  regenBtn.addEventListener("click", () => {
    sessionSeed = (sessionSeed + 0x9e3779b9) >>> 0;
    rebuild();
  });

  nSlider.addEventListener("input", () => rebuild());
  pSlider.addEventListener("input", () => rebuild());
  phiSel.addEventListener("change", () => rebuild());

  soundBtn.addEventListener("click", async () => {
    if (!SOUND.on) {
      await SOUND.enable();
      SOUND.ping(true);
      soundBtn.textContent = "Sound: on";
      soundBtn.setAttribute("aria-pressed", "true");
    } else {
      SOUND.disable();
      soundBtn.textContent = "Sound: off";
      soundBtn.setAttribute("aria-pressed", "false");
    }
  });

  helpBtn.addEventListener("click", openHelp);
  closeHelp.addEventListener("click", closeModal);
  modal.addEventListener("click", (ev) => {
    if (ev.target && ev.target.classList && ev.target.classList.contains("modalShade")) {
      closeModal();
    }
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !modal.hidden) closeModal();
  });

  atlasCanvas.addEventListener("pointerdown", (ev) => {
    const [x, y] = canvasPoint(atlasCanvas, ev);
    const hit = hitTestAtlas(x, y);
    if (hit >= 0) {
      ATLAS.focusIndex = hit;
      render();
    }
  });

  // Drag rotation in focus view.
  focusCanvas.addEventListener("pointerdown", (ev) => {
    focusCanvas.setPointerCapture(ev.pointerId);
    ATLAS.drag.on = true;
    ATLAS.drag.x0 = ev.clientX;
    ATLAS.drag.r0 = ATLAS.rotation;
  });
  focusCanvas.addEventListener("pointermove", (ev) => {
    if (!ATLAS.drag.on) return;
    const dx = ev.clientX - ATLAS.drag.x0;
    ATLAS.rotation = ATLAS.drag.r0 + dx * 0.01;
    render();
  });
  focusCanvas.addEventListener("pointerup", () => {
    ATLAS.drag.on = false;
  });
  focusCanvas.addEventListener("pointercancel", () => {
    ATLAS.drag.on = false;
  });

  // Keep canvases crisp on resize.
  let raf = 0;
  function scheduleRender() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => render());
  }
  window.addEventListener("resize", scheduleRender);

  // Polyfill for roundRect on older canvases.
  (function polyfillRoundRect() {
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx && typeof ctx.roundRect === "function") return;
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = typeof r === "number" ? { tl: r, tr: r, br: r, bl: r } : r;
      const tl = rr.tl || 0,
        tr = rr.tr || 0,
        br = rr.br || 0,
        bl = rr.bl || 0;
      this.beginPath();
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      this.quadraticCurveTo(x + w, y, x + w, y + tr);
      this.lineTo(x + w, y + h - br);
      this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
      this.lineTo(x + bl, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - bl);
      this.lineTo(x, y + tl);
      this.quadraticCurveTo(x, y, x + tl, y);
      return this;
    };
  })();

  initFormulas();
  rebuild();
})();

