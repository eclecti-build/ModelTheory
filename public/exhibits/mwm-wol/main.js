(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  const stage = canvas.parentElement;

  const textInput = $("#textInput");
  const randomBtn = $("#randomBtn");
  const clearBtn = $("#clearBtn");
  const pauseBtn = $("#pauseBtn");
  const soundBtn = $("#soundBtn");

  const fpsPill = $("#fpsPill");
  const countPill = $("#countPill");
  const modePill = $("#modePill");
  const hint = $("#hint");

  const OFF = document.createElement("canvas");
  const off = OFF.getContext("2d", { willReadFrequently: true });

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    running: true,
    lastT: now(),
    dt: 16.7,
    fpsEMA: 60,
    mouse: { x: 0.5, y: 0.5, vx: 0, vy: 0, down: false, t: 0 },
    weights: [],
    mode: "ink",
    phrase: "",
    glyphPoints: [],
    glyphBounds: { x0: 0, y0: 0, x1: 0, y1: 0 },
    particles: [],
    burst: 0,
    audio: {
      enabled: false,
      ctx: null,
      master: null,
      drone: null,
      filter: null,
      lfo: null,
      lfoGain: null,
      started: false,
      target: 0,
      value: 0,
    },
    reducedMotion: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  function hash2(i, j) {
    // 32-bit mix
    let x = (i | 0) * 374761393 + (j | 0) * 668265263;
    x = (x ^ (x >> 13)) * 1274126177;
    x ^= x >> 16;
    return x >>> 0;
  }

  function rand01(i, j) {
    return hash2(i, j) / 4294967296;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const a = rand01(xi, yi);
    const b = rand01(xi + 1, yi);
    const c = rand01(xi, yi + 1);
    const d = rand01(xi + 1, yi + 1);

    const x1 = lerp(a, b, u);
    const x2 = lerp(c, d, u);
    return lerp(x1, x2, v);
  }

  function curl(x, y, t) {
    const s = 0.0025;
    const tt = t * 0.00008;
    const nx = x * s;
    const ny = y * s;
    const e = 0.33;
    const n1 = valueNoise(nx + tt, ny + e);
    const n2 = valueNoise(nx + tt, ny - e);
    const n3 = valueNoise(nx + e + tt, ny);
    const n4 = valueNoise(nx - e + tt, ny);
    const dndy = (n1 - n2) / (2 * e);
    const dndx = (n3 - n4) / (2 * e);
    const vx = dndy;
    const vy = -dndx;
    const m = Math.hypot(vx, vy) || 1;
    return { x: vx / m, y: vy / m };
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    OFF.width = Math.floor(state.w * state.dpr);
    OFF.height = Math.floor(state.h * state.dpr);
    off.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    rebuildGlyph();
    retuneParticleCount();
  }

  function pickFontSize(text) {
    const len = Math.max(1, text.length);
    const base = Math.min(state.w, state.h);
    const target = clamp(base * 0.22, 34, 160);
    const penalty = Math.pow(len / 12, 0.6);
    return clamp(target / penalty, 26, 180);
  }

  function normalizePhrase(s) {
    const t = (s || "").trim().replace(/\s+/g, " ");
    return t;
  }

  function rebuildGlyph() {
    const phrase = normalizePhrase(state.phrase);
    state.glyphPoints = [];
    state.glyphBounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
    if (!phrase) return;

    off.clearRect(0, 0, state.w, state.h);
    off.save();
    off.fillStyle = "#000";
    off.fillRect(0, 0, state.w, state.h);
    off.globalCompositeOperation = "lighter";

    const fs = pickFontSize(phrase);
    off.font = `700 ${fs}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
    off.textAlign = "center";
    off.textBaseline = "middle";

    const x = state.w * 0.5;
    const y = state.h * 0.52;
    const metrics = off.measureText(phrase);
    const w = metrics.width;
    const h = fs * 1.2;
    const pad = fs * 0.35;

    const x0 = clamp(x - w * 0.5 - pad, 0, state.w);
    const x1 = clamp(x + w * 0.5 + pad, 0, state.w);
    const y0 = clamp(y - h * 0.5 - pad, 0, state.h);
    const y1 = clamp(y + h * 0.5 + pad, 0, state.h);
    state.glyphBounds = { x0, y0, x1, y1 };

    off.fillStyle = "rgba(255,255,255,1)";
    off.shadowColor = "rgba(155, 183, 255, 0.95)";
    off.shadowBlur = fs * 0.18;
    off.fillText(phrase, x, y);
    off.shadowColor = "rgba(167, 255, 218, 0.92)";
    off.shadowBlur = fs * 0.14;
    off.fillText(phrase, x, y);
    off.restore();

    const img = off.getImageData(Math.floor(x0 * state.dpr), Math.floor(y0 * state.dpr), Math.floor((x1 - x0) * state.dpr), Math.floor((y1 - y0) * state.dpr));
    const data = img.data;
    const gw = img.width;
    const gh = img.height;

    const stride = clamp(Math.round((fs * 0.16) * state.dpr), 2, 9);
    let sampled = 0;
    for (let yy = 0; yy < gh; yy += stride) {
      for (let xx = 0; xx < gw; xx += stride) {
        const idx = (yy * gw + xx) * 4 + 3;
        const a = data[idx] / 255;
        if (a > 0.18) {
          const px = x0 + (xx / state.dpr);
          const py = y0 + (yy / state.dpr);
          const jitter = (rand01(xx, yy) - 0.5) * 0.9 * (stride / state.dpr);
          state.glyphPoints.push({ x: px + jitter, y: py - jitter, a });
          sampled++;
        }
      }
    }

    if (sampled < 64) {
      for (let k = 0; k < 160; k++) {
        const rx = x0 + (x1 - x0) * Math.random();
        const ry = y0 + (y1 - y0) * Math.random();
        state.glyphPoints.push({ x: rx, y: ry, a: 0.5 });
      }
    }
  }

  function retuneParticleCount() {
    const area = state.w * state.h;
    const target = state.reducedMotion ? 520 : clamp(Math.round(area / 1700), 650, 2600);
    const cur = state.particles.length;
    if (cur < target) {
      for (let i = 0; i < target - cur; i++) state.particles.push(makeParticle(true));
    } else if (cur > target) {
      state.particles.length = target;
    }
  }

  function makeParticle(fresh = false) {
    const p = {
      x: Math.random() * state.w,
      y: Math.random() * state.h,
      vx: 0,
      vy: 0,
      age: 0,
      ttl: lerp(5.5, 18.0, Math.random()),
      seed: Math.random() * 9999,
      ink: Math.random(),
      targetIndex: 0,
    };

    if (!fresh && state.glyphPoints.length) {
      const gp = state.glyphPoints[(Math.random() * state.glyphPoints.length) | 0];
      p.x = gp.x + (Math.random() - 0.5) * 14;
      p.y = gp.y + (Math.random() - 0.5) * 14;
    }
    if (state.glyphPoints.length) p.targetIndex = (Math.random() * state.glyphPoints.length) | 0;
    return p;
  }

  function setPressed(el, on) {
    el.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function randomPhrase() {
    const pool = [
      "hold still",
      "slow light",
      "wave words",
      "stay here",
      "soft noise",
      "small gravity",
      "thin ink",
      "turn again",
      "listen close",
      "almost home",
      "keep moving",
      "quiet bright",
    ];
    const pick = pool[(Math.random() * pool.length) | 0];
    const extra = Math.random() < 0.22 ? " " + pool[(Math.random() * pool.length) | 0] : "";
    return normalizePhrase(pick + extra);
  }

  function setPhrase(s, { fromUser = false } = {}) {
    state.phrase = normalizePhrase(s);
    textInput.value = state.phrase;
    if (fromUser) {
      try {
        localStorage.setItem("mwm-wol:phrase", state.phrase);
      } catch (_) {
        // ignore
      }
    }
    rebuildGlyph();
    state.burst = 1.0;
    for (let i = 0; i < state.particles.length; i++) {
      if (Math.random() < 0.25) state.particles[i] = makeParticle(false);
    }
  }

  function insideBounds(x, y, b) {
    return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  }

  function addWeight(nx, ny) {
    const x = nx * state.w;
    const y = ny * state.h;
    state.weights.push({
      x,
      y,
      born: now(),
      strength: lerp(0.9, 1.4, Math.random()),
    });
    if (state.weights.length > 6) state.weights.shift();
    state.burst = 1.0;
    state.audio.target = 1.0;
    if (hint) hint.style.opacity = "0";
  }

  function stepWeights(t) {
    const maxAge = 6400;
    state.weights = state.weights.filter((w) => t - w.born < maxAge);
  }

  function audioInit() {
    if (state.audio.started) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const a = state.audio;
    a.ctx = new AC();
    a.master = a.ctx.createGain();
    a.master.gain.value = 0.0001;
    a.master.connect(a.ctx.destination);

    a.filter = a.ctx.createBiquadFilter();
    a.filter.type = "lowpass";
    a.filter.frequency.value = 900;
    a.filter.Q.value = 0.65;
    a.filter.connect(a.master);

    a.drone = a.ctx.createOscillator();
    a.drone.type = "triangle";
    a.drone.frequency.value = 110;
    a.drone.connect(a.filter);

    a.lfo = a.ctx.createOscillator();
    a.lfo.type = "sine";
    a.lfo.frequency.value = 0.12;
    a.lfoGain = a.ctx.createGain();
    a.lfoGain.gain.value = 120;
    a.lfo.connect(a.lfoGain);
    a.lfoGain.connect(a.filter.frequency);

    a.drone.start();
    a.lfo.start();
    a.started = true;
    return true;
  }

  function audioSetEnabled(on) {
    state.audio.enabled = on;
    setPressed(soundBtn, on);
    if (!on) state.audio.target = 0;
    if (on) state.audio.target = 0.6;
  }

  function audioTick(dt) {
    const a = state.audio;
    if (!a.started || !a.enabled) {
      if (a.started) a.target = 0;
    }
    a.value = lerp(a.value, a.target, 1 - Math.pow(0.001, dt));
    if (a.master) a.master.gain.value = 0.0001 + a.value * 0.08;

    a.target *= Math.pow(0.985, dt * 60);
  }

  function draw(t, dt) {
    const w = state.w;
    const h = state.h;

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";

    // soft veil
    ctx.fillStyle = "rgba(6, 6, 10, 0.12)";
    ctx.fillRect(0, 0, w, h);

    const mx = state.mouse.x * w;
    const my = state.mouse.y * h;
    const mdx = state.mouse.vx * 0.001;
    const mdy = state.mouse.vy * 0.001;

    stepWeights(t);

    const hasGlyph = state.glyphPoints.length > 0;
    const b = state.glyphBounds;

    const flowGain = hasGlyph ? 58 : 72;
    const pullGain = hasGlyph ? 22 : 0;
    const edgePull = 18;

    const wv = state.weights;
    const wm = wv.length;

    let bright = 0;
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.age += dt;
      if (p.age > p.ttl) {
        state.particles[i] = makeParticle(false);
        continue;
      }

      // flow field
      const c = curl(p.x + p.seed * 0.02, p.y - p.seed * 0.01, t + p.seed * 3);
      let ax = c.x * flowGain;
      let ay = c.y * flowGain;

      // mouse wind
      const dxm = p.x - mx;
      const dym = p.y - my;
      const dm2 = dxm * dxm + dym * dym;
      const wind = 1200 / (dm2 + 2500);
      ax += (mdx * 6000 - dxm * 0.02) * wind;
      ay += (mdy * 6000 - dym * 0.02) * wind;

      // weights as sinks
      for (let k = 0; k < wm; k++) {
        const ww = wv[k];
        const dx = p.x - ww.x;
        const dy = p.y - ww.y;
        const r2 = dx * dx + dy * dy + 220;
        const age = (t - ww.born) / 6400;
        const s = ww.strength * (1 - age);
        const g = (s * 1600) / r2;
        ax -= dx * g;
        ay -= dy * g;
      }

      // keep near center with gentle edges
      ax += (w * 0.5 - p.x) * (edgePull / (w * 0.5));
      ay += (h * 0.5 - p.y) * (edgePull / (h * 0.5));

      // glyph pull by per-particle target
      if (hasGlyph && p.targetIndex < state.glyphPoints.length) {
        if (Math.random() < 0.01) p.targetIndex = (Math.random() * state.glyphPoints.length) | 0;
        const gp = state.glyphPoints[p.targetIndex];
        const dx = gp.x - p.x;
        const dy = gp.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const near = insideBounds(p.x, p.y, b) ? 1.0 : 0.55;
        const g = (pullGain * near) / (1 + d * 0.06);
        ax += (dx / d) * g;
        ay += (dy / d) * g;
      }

      // integrate
      const damp = Math.pow(0.86, dt * 60);
      p.vx = (p.vx + ax * dt) * damp;
      p.vy = (p.vy + ay * dt) * damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // wrap
      if (p.x < -30) p.x += w + 60;
      if (p.x > w + 30) p.x -= w + 60;
      if (p.y < -30) p.y += h + 60;
      if (p.y > h + 30) p.y -= h + 60;

      // color
      const speed = Math.hypot(p.vx, p.vy);
      const life = clamp(1 - p.age / p.ttl, 0, 1);
      const ink = p.ink;
      const a = 0.06 + 0.15 * (1 - life) + 0.05 * clamp(speed / 120, 0, 1);
      bright += a;

      let r = 155, g = 183, bb = 255;
      if (ink < 0.55) {
        r = 167; g = 255; bb = 218;
      }
      const pulse = 0.15 * Math.sin((t * 0.0012) + p.seed);
      const alpha = clamp(a + pulse * 0.03, 0.02, 0.28);

      ctx.fillStyle = `rgba(${r},${g},${bb},${alpha})`;
      const rad = 0.85 + 1.25 * (1 - life) + 0.7 * clamp(speed / 210, 0, 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // ink glow
    ctx.globalCompositeOperation = "screen";
    const burst = clamp(state.burst, 0, 1);
    state.burst *= Math.pow(0.92, dt * 60);
    if (hasGlyph) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.05, w * 0.5, h * 0.52, Math.min(w, h) * 0.55);
      g.addColorStop(0, `rgba(167,255,218,${0.08 + 0.10 * burst})`);
      g.addColorStop(0.5, `rgba(155,183,255,${0.06 + 0.08 * burst})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // weights rings
    if (state.weights.length) {
      for (const ww of state.weights) {
        const age = clamp((t - ww.born) / 6400, 0, 1);
        const rr = lerp(6, 120, age);
        ctx.strokeStyle = `rgba(167,255,218,${0.16 * (1 - age)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ww.x, ww.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // UI pills
    const showFps = Math.round(state.fpsEMA);
    fpsPill.textContent = `FPS: ${showFps}`;
    countPill.textContent = `Particles: ${state.particles.length}`;
    modePill.textContent = `Mode: ${state.mode}`;
  }

  function tick() {
    const t = now();
    const dtMs = clamp(t - state.lastT, 1, 50);
    state.lastT = t;
    const dt = dtMs / 1000;
    state.dt = dt;

    const fps = 1000 / dtMs;
    state.fpsEMA = lerp(state.fpsEMA, fps, 0.08);

    // mouse velocity
    const m = state.mouse;
    const vDamp = Math.pow(0.25, dt * 60);
    m.vx *= vDamp;
    m.vy *= vDamp;

    audioTick(dt);

    if (state.running) draw(t, dt);
    requestAnimationFrame(tick);
  }

  function onPointerMove(e) {
    const rect = stage.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const m = state.mouse;
    const dx = nx - m.x;
    const dy = ny - m.y;
    m.x = nx;
    m.y = ny;
    m.vx += dx * 1200;
    m.vy += dy * 1200;
    m.t = now();
  }

  function onPointerDown(e) {
    state.mouse.down = true;
    onPointerMove(e);
  }

  function onPointerUp() {
    state.mouse.down = false;
  }

  function onCanvasClick(e) {
    const rect = stage.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    addWeight(nx, ny);
    if (state.audio.enabled && !state.audio.started) audioInit();
    if (state.audio.started && state.audio.ctx && state.audio.ctx.state === "suspended") state.audio.ctx.resume().catch(() => {});
  }

  function wireUI() {
    textInput.addEventListener("input", () => setPhrase(textInput.value, { fromUser: true }));
    textInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") textInput.blur();
    });

    randomBtn.addEventListener("click", () => setPhrase(randomPhrase(), { fromUser: true }));
    clearBtn.addEventListener("click", () => setPhrase("", { fromUser: true }));

    pauseBtn.addEventListener("click", () => {
      state.running = !state.running;
      setPressed(pauseBtn, !state.running);
      pauseBtn.textContent = state.running ? "Pause" : "Resume";
      if (state.running) state.lastT = now();
    });

    soundBtn.addEventListener("click", async () => {
      const next = !state.audio.enabled;
      if (next) {
        const ok = audioInit();
        if (ok && state.audio.ctx && state.audio.ctx.state === "suspended") {
          try { await state.audio.ctx.resume(); } catch (_) {}
        }
      }
      audioSetEnabled(next);
    });
  }

  function boot() {
    wireUI();

    const saved = (() => {
      try {
        return localStorage.getItem("mwm-wol:phrase") || "";
      } catch (_) {
        return "";
      }
    })();

    setPhrase(saved || "mwm wol", { fromUser: false });
    retuneParticleCount();

    window.addEventListener("resize", resize, { passive: true });
    stage.addEventListener("pointermove", onPointerMove, { passive: true });
    stage.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("click", onCanvasClick, { passive: true });

    const rect = stage.getBoundingClientRect();
    state.mouse.x = 0.5;
    state.mouse.y = 0.5;
    if (rect.width > 0 && rect.height > 0) resize();
    else setTimeout(resize, 50);

    if (state.reducedMotion) {
      state.running = true;
      state.mode = "calm";
      state.weights = [];
      if (hint) hint.style.opacity = "0.9";
    }

    requestAnimationFrame(tick);
  }

  boot();
})();
