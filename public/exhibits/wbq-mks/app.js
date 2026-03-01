(() => {
  "use strict";

  const svg = document.getElementById("loom");
  const gThreads = document.getElementById("threads");
  const gShine = document.getElementById("shine");

  const btnMotion = document.getElementById("toggleMotion");
  const btnSound = document.getElementById("toggleSound");
  const btnReshuffle = document.getElementById("reshuffle");

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const W = 1000;
  const H = 700;

  const state = {
    running: !prefersReduced,
    pointer: { x: 0.5, y: 0.5, down: false, active: false },
    seed: Math.floor(Math.random() * 1e9) >>> 0,
    t0: performance.now(),
    sound: { enabled: false, ctx: null, nodes: null },
  };

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function smoothstep(a, b, x) {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function hash2i(ix, iy, seed) {
    let h = ix * 374761393 + iy * 668265263 + (seed | 0) * 2654435761;
    h = (h ^ (h >>> 13)) * 1274126177;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function valueNoise2(x, y, seed) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;

    const h00 = hash2i(x0, y0, seed);
    const h10 = hash2i(x0 + 1, y0, seed);
    const h01 = hash2i(x0, y0 + 1, seed);
    const h11 = hash2i(x0 + 1, y0 + 1, seed);

    const v00 = (h00 & 0xffff) / 0xffff;
    const v10 = (h10 & 0xffff) / 0xffff;
    const v01 = (h01 & 0xffff) / 0xffff;
    const v11 = (h11 & 0xffff) / 0xffff;

    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const ix0 = v00 + (v10 - v00) * sx;
    const ix1 = v01 + (v11 - v01) * sx;
    return ix0 + (ix1 - ix0) * sy;
  }

  function fbm(x, y, seed) {
    let f = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let o = 0; o < 4; o++) {
      f += amp * (valueNoise2(x * freq, y * freq, seed + o * 1013) * 2 - 1);
      amp *= 0.5;
      freq *= 2.0;
    }
    return f;
  }

  function svgEl(name, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  const config = {
    threads: 48,
    points: 74,
    amp: 38,
    sway: 0.9,
  };

  let threadEls = [];
  let shineEls = [];

  function clearGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function setupLoom() {
    clearGroup(gThreads);
    clearGroup(gShine);

    threadEls = [];
    shineEls = [];

    for (let i = 0; i < config.threads; i++) {
      const useA = i % 2 === 0;
      const width = 1.25 + (i % 7) * 0.12;
      const opacity = 0.18 + (i % 9) * 0.02;

      const p = svgEl("path", {
        d: "M 0 0",
        fill: "none",
        stroke: useA ? "url(#gA)" : "url(#gB)",
        "stroke-width": width.toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: opacity.toFixed(3),
        filter: "url(#soft)",
      });
      gThreads.appendChild(p);
      threadEls.push(p);

      if (i % 6 === 0) {
        const s = svgEl("path", {
          d: "M 0 0",
          fill: "none",
          stroke: "hsl(0 0% 100% / 0.28)",
          "stroke-width": (width * 0.75).toFixed(2),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: "0.0",
        });
        gShine.appendChild(s);
        shineEls.push({ el: s, i });
      }
    }

    const haze = svgEl("rect", {
      x: "0",
      y: "0",
      width: String(W),
      height: String(H),
      fill: "hsl(0 0% 100% / 0.14)",
    });
    gShine.appendChild(haze);
  }

  function pathForThread(i, t, gentle) {
    const baseY = (i + 0.5) / config.threads;
    const px = state.pointer.x;
    const py = state.pointer.y;

    const dy = baseY - py;
    const influence = Math.exp(-Math.abs(dy) * 7.5);
    const tug = (0.8 + 0.4 * Math.sin(t * 0.0007 + i * 0.17)) * influence;
    const press = state.pointer.down ? 1 : 0;

    const amp = (gentle ? 0.55 : 1.0) * config.amp * (0.6 + 0.5 * influence);
    const wobble = (gentle ? 0.35 : 1.0) * (0.9 + press * 0.35);

    let d = "";
    for (let j = 0; j < config.points; j++) {
      const xN = j / (config.points - 1);
      const x = xN * W;

      const drift = fbm(xN * 2.0 + t * 0.00018, baseY * 2.4 + t * 0.00006, state.seed);
      const stitch = fbm(xN * 9.0 + 11.1, baseY * 6.0 + 3.7 + t * 0.0002, state.seed ^ 0x9e3779b9);

      const pullX = (px - xN) * (W * 0.025) * tug;
      const pullY = (py - baseY) * (H * 0.09) * tug;

      const micro = Math.sin((xN * 10.0 + baseY * 2.0 + t * 0.0012) * Math.PI * 2) * 0.5;

      const yN =
        baseY +
        (drift * 0.030 + stitch * 0.016 + micro * 0.004) * wobble +
        (pullY / H) * 0.60;

      const y = yN * H + amp * (stitch * 0.25 + drift * 0.65) + pullX * 0.14;

      d += (j === 0 ? "M " : " L ") + x.toFixed(1) + " " + y.toFixed(1);
    }
    return d;
  }

  function tick(now) {
    if (!state.running) return;
    const t = now - state.t0;

    const gentle = prefersReduced;
    for (let i = 0; i < threadEls.length; i++) {
      threadEls[i].setAttribute("d", pathForThread(i, t, gentle));
    }

    const p = state.pointer;
    const pulse = state.pointer.down ? 1 : 0;
    const glow = 0.10 + 0.18 * smoothstep(0.0, 1.0, pulse);
    for (const s of shineEls) {
      const dy = Math.abs((s.i + 0.5) / config.threads - p.y);
      const w = Math.exp(-dy * 8.5) * (0.12 + 0.35 * pulse);
      s.el.setAttribute("opacity", (w + (p.active ? glow : 0)).toFixed(3));
      s.el.setAttribute("d", pathForThread(s.i, t + 220, gentle));
    }

    if (state.sound.enabled) updateSound(t);
    requestAnimationFrame(tick);
  }

  function setRunning(v) {
    state.running = v;
    btnMotion.textContent = v ? "Pause" : "Resume";
    if (v) requestAnimationFrame(tick);
  }

  function reshuffle() {
    state.seed = (Math.floor(Math.random() * 1e9) >>> 0) + 1;
    setupLoom();
    if (state.running) requestAnimationFrame(tick);
    else {
      for (let i = 0; i < threadEls.length; i++) threadEls[i].setAttribute("d", pathForThread(i, 0, true));
    }
  }

  function pointerFromEvent(e) {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) / Math.max(1, r.width);
    const y = (e.clientY - r.top) / Math.max(1, r.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
    state.pointer.active = true;
  }

  function attachInput() {
    const target = svg;
    target.addEventListener("pointermove", (e) => pointerFromEvent(e), { passive: true });
    target.addEventListener("pointerenter", (e) => pointerFromEvent(e), { passive: true });
    target.addEventListener("pointerleave", () => {
      state.pointer.active = false;
      state.pointer.down = false;
      setPress(false);
    }, { passive: true });
    target.addEventListener("pointerdown", (e) => {
      pointerFromEvent(e);
      state.pointer.down = true;
      try { target.setPointerCapture(e.pointerId); } catch {}
      setPress(true);
    });
    target.addEventListener("pointerup", () => {
      state.pointer.down = false;
      setPress(false);
    }, { passive: true });
    target.addEventListener("pointercancel", () => {
      state.pointer.down = false;
      setPress(false);
    }, { passive: true });
  }

  function attachControls() {
    btnMotion.addEventListener("click", () => setRunning(!state.running));
    btnReshuffle.addEventListener("click", reshuffle);
    btnSound.addEventListener("click", async () => {
      if (!state.sound.enabled) {
        await enableSound();
      } else {
        disableSound();
      }
    });
  }

  function setPress(down) {
    if (!state.sound.nodes) return;
    const { gate } = state.sound.nodes;
    const t = state.sound.ctx.currentTime;
    gate.gain.cancelScheduledValues(t);
    gate.gain.setValueAtTime(gate.gain.value, t);
    gate.gain.linearRampToValueAtTime(down ? 0.55 : 0.0, t + (down ? 0.05 : 0.12));
  }

  async function enableSound() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      btnSound.textContent = "Sound unsupported";
      btnSound.disabled = true;
      return;
    }

    const ctx = new AudioCtx();
    state.sound.ctx = ctx;

    const out = ctx.createGain();
    out.gain.value = 0.75;
    out.connect(ctx.destination);

    const gate = ctx.createGain();
    gate.gain.value = 0.0;
    gate.connect(out);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 800;
    filter.Q.value = 0.8;
    filter.connect(gate);

    const oscA = ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 110;
    oscA.connect(filter);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 220;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.18;
    oscB.connect(bGain);
    bGain.connect(filter);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 55;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscA.start();
    oscB.start();
    lfo.start();

    state.sound.nodes = { out, gate, filter, oscA, oscB, lfo, bGain, lfoGain };
    state.sound.enabled = true;
    btnSound.textContent = "Stop sound";
    setPress(state.pointer.down);

    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch {}
    }
  }

  function disableSound() {
    state.sound.enabled = false;
    btnSound.textContent = "Start sound";
    try {
      state.sound.nodes?.oscA?.stop();
      state.sound.nodes?.oscB?.stop();
      state.sound.nodes?.lfo?.stop();
    } catch {}
    try {
      state.sound.ctx?.close();
    } catch {}
    state.sound.ctx = null;
    state.sound.nodes = null;
  }

  function updateSound(tMs) {
    if (!state.sound.nodes || !state.sound.ctx) return;
    const { filter, oscA, oscB, bGain } = state.sound.nodes;

    const x = state.pointer.x;
    const y = state.pointer.y;
    const drift = fbm(x * 1.2 + tMs * 0.00015, y * 1.1 + tMs * 0.00008, state.seed);

    const base = 92 + 110 * (0.15 + 0.85 * (1 - y));
    const wob = drift * 9 + Math.sin(tMs * 0.001) * 3;
    const a = base + wob;
    const b = a * (1.99 + 0.02 * Math.sin(tMs * 0.0007));

    const ct = state.sound.ctx.currentTime;
    oscA.frequency.setTargetAtTime(a, ct, 0.04);
    oscB.frequency.setTargetAtTime(b, ct, 0.05);

    const f = 420 + 1550 * smoothstep(0.0, 1.0, x) + 220 * (state.pointer.down ? 1 : 0);
    filter.frequency.setTargetAtTime(f, ct, 0.07);

    const airy = 0.08 + 0.14 * Math.max(0, drift);
    bGain.gain.setTargetAtTime(airy, ct, 0.08);
  }

  function init() {
    setupLoom();
    attachInput();
    attachControls();

    if (!state.running) {
      btnMotion.textContent = "Resume";
      for (let i = 0; i < threadEls.length; i++) threadEls[i].setAttribute("d", pathForThread(i, 0, true));
      for (const s of shineEls) s.el.setAttribute("opacity", "0.0");
      return;
    }
    requestAnimationFrame(tick);
  }

  init();
})();

