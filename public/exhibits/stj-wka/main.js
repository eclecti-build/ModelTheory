(() => {
  const el = {
    preset: document.getElementById("preset"),
    seed: document.getElementById("seed"),
    axiom: document.getElementById("axiom"),
    ruleA: document.getElementById("ruleA"),
    ruleB: document.getElementById("ruleB"),
    ruleC: document.getElementById("ruleC"),
    ruleD: document.getElementById("ruleD"),
    step: document.getElementById("step"),
    toggle: document.getElementById("toggle"),
    reset: document.getElementById("reset"),
    speed: document.getElementById("speed"),
    angle: document.getElementById("angle"),
    stepSize: document.getElementById("stepSize"),
    iter: document.getElementById("iter"),
    len: document.getElementById("len"),
    drawn: document.getElementById("drawn"),
    export: document.getElementById("export"),
    clear: document.getElementById("clear"),
    preview: document.getElementById("preview"),
    canvas: document.getElementById("c"),
  };

  const ctx = el.canvas.getContext("2d", { alpha: false });
  const DPR = Math.min(2, window.devicePixelRatio || 1);

  const STORE_KEY = "stj-wka:rewrite-room:v2";
  const presets = {
    salt: {
      axiom: "A",
      rules: { A: "ABAC", B: "CBA", C: "AACB", D: "D" },
      angle: 48,
      stepSize: 40,
    },
    glass: {
      axiom: "AB",
      rules: { A: "ACD", B: "A", C: "BCA", D: "DA" },
      angle: 36,
      stepSize: 34,
    },
    loom: {
      axiom: "AC",
      rules: { A: "ABCA", B: "BC", C: "CAD", D: "DBA" },
      angle: 62,
      stepSize: 28,
    },
    circuit: {
      axiom: "AD",
      rules: { A: "AB", B: "CDA", C: "BC", D: "DAAC" },
      angle: 44,
      stepSize: 46,
    },
  };

  const state = {
    iter: 0,
    str: "A",
    running: false,
    lastTick: performance.now(),
    acc: 0,
    workerSeq: 1,
    pending: new Map(),
    canvasW: 1,
    canvasH: 1,
    clearedAt: 0,
  };

  let worker = null;

  function bootWorker() {
    try {
      worker = new Worker("./worker.js");
      worker.onmessage = (e) => {
        const msg = e.data || {};
        const id = msg.id;
        const p = state.pending.get(id);
        if (!p) return;
        state.pending.delete(id);
        if (msg.ok) p.resolve(msg);
        else p.reject(new Error(msg.error || "Worker error"));
      };
    } catch {
      worker = null;
    }
  }

  function resize() {
    const rect = el.canvas.getBoundingClientRect();
    state.canvasW = Math.max(1, Math.floor(rect.width));
    state.canvasH = Math.max(1, Math.floor(rect.height));
    el.canvas.width = Math.floor(state.canvasW * DPR);
    el.canvas.height = Math.floor(state.canvasH * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    draw();
  }

  function readRules() {
    return {
      A: String(el.ruleA.value ?? ""),
      B: String(el.ruleB.value ?? ""),
      C: String(el.ruleC.value ?? ""),
      D: String(el.ruleD.value ?? ""),
    };
  }

  function seedU32() {
    return hash32(String(el.seed.value ?? ""));
  }

  function mappingFromSeed(seed) {
    const r = mulberry32(seed);
    const m = {};
    const keys = ["A", "B", "C", "D"];
    for (const k of keys) {
      let v = lerp(-2.1, 2.1, r());
      if (Math.abs(v) < 0.28) v = Math.sign(v || 1) * 0.28;
      m[k] = v;
    }
    const palette = {
      a: 170 + Math.floor(r() * 60),
      b: 170 + Math.floor(r() * 60),
      c: 170 + Math.floor(r() * 60),
      d: 170 + Math.floor(r() * 60),
      tint: 0.6 + r() * 0.4,
    };
    return { m, palette };
  }

  function angleRad() {
    const x = clamp01(Number(el.angle.value) / 100);
    return lerp(0.06, Math.PI * 1.22, x);
  }

  function stepPx() {
    const x = clamp01(Number(el.stepSize.value) / 100);
    return lerp(0.55, 9.5, x);
  }

  function stepIntervalMs() {
    const x = clamp01(Number(el.speed.value) / 100);
    return lerp(920, 70, x);
  }

  function setRunning(v) {
    state.running = !!v;
    el.toggle.setAttribute("aria-pressed", state.running ? "true" : "false");
    el.toggle.textContent = state.running ? "Stop" : "Loop";
    state.lastTick = performance.now();
    state.acc = 0;
  }

  function resetToAxiom() {
    state.iter = 0;
    state.str = String(el.axiom.value ?? "");
    if (state.str.length === 0) state.str = "A";
    updateStats();
    draw();
  }

  function applyPreset(name) {
    const p = presets[name] || presets.salt;
    el.axiom.value = p.axiom;
    el.ruleA.value = p.rules.A;
    el.ruleB.value = p.rules.B;
    el.ruleC.value = p.rules.C;
    el.ruleD.value = p.rules.D;
    el.angle.value = String(p.angle);
    el.stepSize.value = String(p.stepSize);
    resetToAxiom();
  }

  function trimPreview(s) {
    const max = 2200;
    if (s.length <= max) return s;
    const head = s.slice(0, 1600);
    const tail = s.slice(-420);
    return `${head}\n\n…\n\n${tail}`;
  }

  function updateStats(drawnCount = null) {
    el.iter.textContent = String(state.iter);
    el.len.textContent = String(state.str.length);
    if (drawnCount == null) el.drawn.textContent = String(Math.min(state.str.length, estimateDrawCap()));
    else el.drawn.textContent = String(drawnCount);
    el.preview.textContent = trimPreview(state.str);
  }

  function estimateDrawCap() {
    const area = state.canvasW * state.canvasH;
    const step = stepPx();
    const base = Math.floor(area / Math.max(1, step * step * 2.2));
    return clampInt(base, 1200, 42000);
  }

  function requestStep() {
    el.step.disabled = true;
    return stepOnce().finally(() => {
      el.step.disabled = false;
    });
  }

  async function stepOnce() {
    const rules = readRules();
    const limit = 220000;
    const next = worker
      ? await expandInWorker(state.str, rules, limit)
      : expandSync(state.str, rules, limit);

    state.str = next.result;
    state.iter += 1;
    updateStats();
    draw(next.truncated);
    save();
  }

  function expandSync(source, rules, limit) {
    const out = [];
    let len = 0;
    let truncated = false;
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      const rep = Object.prototype.hasOwnProperty.call(rules, ch) ? String(rules[ch]) : ch;
      const nextLen = len + rep.length;
      if (nextLen > limit) {
        truncated = true;
        break;
      }
      out.push(rep);
      len = nextLen;
    }
    return { result: out.join(""), truncated, length: len };
  }

  function expandInWorker(source, rules, limit) {
    const id = state.workerSeq++;
    const payload = { id, source, rules, limit };
    return new Promise((resolve, reject) => {
      state.pending.set(id, { resolve, reject });
      try {
        worker.postMessage(payload);
      } catch (e) {
        state.pending.delete(id);
        reject(e);
      }
    });
  }

  function clearCanvas() {
    ctx.fillStyle = "#07080b";
    ctx.fillRect(0, 0, state.canvasW, state.canvasH);
    state.clearedAt = performance.now();
  }

  function draw(truncated = false) {
    const seed = seedU32();
    const { m, palette } = mappingFromSeed(seed);
    const a = angleRad();
    const step = stepPx();
    const cap = estimateDrawCap();

    ctx.fillStyle = "#07080b";
    ctx.fillRect(0, 0, state.canvasW, state.canvasH);

    const cx = state.canvasW * 0.5;
    const cy = state.canvasH * 0.5;
    let x = cx;
    let y = cy;

    const r = mulberry32(seed ^ 0x9e3779b9);
    let heading = (r() - 0.5) * Math.PI * 2;

    const wobble = 0.22 + r() * 0.5;
    const drift = (r() - 0.5) * 0.0018;

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const s = state.str;
    const n = Math.min(s.length, cap);

    for (let i = 0; i < n; i += 1) {
      const ch = s[i];
      const mult = m[ch] ?? 0.17;
      const w = 0.65 + 1.6 * Math.pow(Math.sin(i * 0.013 + wobble), 2);
      const micro = Math.sin(i * 0.041 + drift * i) * 0.18;

      heading += a * mult + micro;

      const px = x;
      const py = y;
      const stride = step * (0.9 + 0.18 * Math.sin(i * 0.03 + wobble));
      x += Math.cos(heading) * stride;
      y += Math.sin(heading) * stride;

      const hueBase =
        ch === "A"
          ? palette.a
          : ch === "B"
            ? palette.b
            : ch === "C"
              ? palette.c
              : ch === "D"
                ? palette.d
                : 200;
      const hue = hueBase + Math.sin(i * 0.004) * 14;

      const alpha = (0.028 + 0.06 * palette.tint) * (1 - i / (n + 60));
      ctx.strokeStyle = `hsla(${hue} 92% 66% / ${alpha})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();

      if (x < -40 || x > state.canvasW + 40 || y < -40 || y > state.canvasH + 40) {
        x = cx + (r() - 0.5) * 40;
        y = cy + (r() - 0.5) * 40;
        heading += (r() - 0.5) * Math.PI;
      }
    }

    ctx.globalCompositeOperation = "source-over";

    if (truncated || s.length > cap) {
      const msg = truncated ? "Rewrite capped for performance." : "Drawing capped for performance.";
      ctx.fillStyle = "rgba(244,246,255,0.7)";
      ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.fillText(msg, 14, state.canvasH - 16);
    }

    updateStats(n);
  }

  function exportPng() {
    const url = el.canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `rewrite-room-${String(state.iter).padStart(3, "0")}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function save() {
    try {
      const payload = {
        preset: el.preset.value,
        seed: String(el.seed.value ?? ""),
        axiom: String(el.axiom.value ?? ""),
        rules: readRules(),
        iter: state.iter,
        str: state.str,
        speed: Number(el.speed.value),
        angle: Number(el.angle.value),
        stepSize: Number(el.stepSize.value),
      };
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return false;

      if (data.preset && presets[data.preset]) el.preset.value = data.preset;
      if (typeof data.seed === "string") el.seed.value = data.seed;
      if (typeof data.axiom === "string") el.axiom.value = data.axiom;
      if (data.rules && typeof data.rules === "object") {
        if (typeof data.rules.A === "string") el.ruleA.value = data.rules.A;
        if (typeof data.rules.B === "string") el.ruleB.value = data.rules.B;
        if (typeof data.rules.C === "string") el.ruleC.value = data.rules.C;
        if (typeof data.rules.D === "string") el.ruleD.value = data.rules.D;
      }
      if (Number.isFinite(data.speed)) el.speed.value = String(clampInt(data.speed, 0, 100));
      if (Number.isFinite(data.angle)) el.angle.value = String(clampInt(data.angle, 0, 100));
      if (Number.isFinite(data.stepSize)) el.stepSize.value = String(clampInt(data.stepSize, 0, 100));

      if (typeof data.str === "string" && typeof data.iter === "number") {
        state.str = data.str;
        state.iter = Math.max(0, Math.floor(data.iter));
        updateStats();
        draw();
      } else {
        resetToAxiom();
      }
      return true;
    } catch {
      return false;
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    if (!state.running) return;
    const dt = Math.min(0.08, (now - state.lastTick) / 1000);
    state.lastTick = now;
    state.acc += dt * 1000;
    const interval = stepIntervalMs();
    if (state.acc < interval) return;
    state.acc %= interval;
    requestStep().catch(() => {
      setRunning(false);
    });
  }

  function attach() {
    window.addEventListener("resize", resize);

    el.preset.addEventListener("change", () => {
      applyPreset(el.preset.value);
      save();
    });

    el.seed.addEventListener("change", () => {
      draw();
      save();
    });

    el.angle.addEventListener("input", () => {
      draw();
      save();
    });

    el.stepSize.addEventListener("input", () => {
      draw();
      save();
    });

    el.axiom.addEventListener("change", () => {
      if (state.iter === 0) resetToAxiom();
      save();
    });

    for (const input of [el.ruleA, el.ruleB, el.ruleC, el.ruleD]) {
      input.addEventListener("change", () => {
        save();
      });
    }

    el.step.addEventListener("click", () => {
      requestStep().catch(() => {
        // ignore
      });
    });

    el.toggle.addEventListener("click", () => {
      setRunning(!state.running);
      save();
    });

    el.reset.addEventListener("click", () => {
      setRunning(false);
      resetToAxiom();
      save();
    });

    el.export.addEventListener("click", exportPng);
    el.clear.addEventListener("click", () => {
      clearCanvas();
    });
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function clampInt(x, a, b) {
    const n = Math.floor(Number(x));
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function boot() {
    bootWorker();
    attach();
    resize();
    const ok = load();
    if (!ok) applyPreset(el.preset.value);
    setRunning(false);
    requestAnimationFrame(animate);
  }

  boot();
})();
