/* eslint-disable no-restricted-globals */
(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const $ = (id) => document.getElementById(id);
  const ui = {
    sound: $("sound"),
    pause: $("pause"),
    clear: $("clear"),
    axioms: $("axioms"),
    tension: $("tension"),
    mode: $("mode"),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, t) => {
    const x = clamp((t - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const saved = (() => {
    try {
      const raw = localStorage.getItem("93s-w8z:state");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    paused: false,
    soundOn: Boolean(saved.soundOn),
    mode: saved.mode || "loom",
    t: 0,
    last: performance.now(),
    axioms: [],
    dragging: false,
    dragId: -1,
    pointer: { x: 0, y: 0, down: false },
  };

  const MODES = [
    { key: "loom", label: "loom" },
    { key: "orbit", label: "orbit" },
    { key: "rift", label: "rift" },
  ];

  const AGENT_COUNT = prefersReducedMotion ? 420 : 780;
  const agents = new Array(AGENT_COUNT).fill(0).map((_, i) => {
    const seed = (i * 16807) % 2147483647;
    return {
      x: Math.random(),
      y: Math.random(),
      vx: 0,
      vy: 0,
      hue: (seed % 360) | 0,
      link: (seed % AGENT_COUNT) | 0,
      seed,
    };
  });

  function saveState() {
    try {
      localStorage.setItem(
        "93s-w8z:state",
        JSON.stringify({
          soundOn: state.soundOn,
          mode: state.mode,
        }),
      );
    } catch {
      // ignore
    }
  }

  function resize() {
    state.w = Math.max(1, window.innerWidth);
    state.h = Math.max(1, window.innerHeight);
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    canvas.style.width = `${state.w}px`;
    canvas.style.height = `${state.h}px`;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(e.clientX - rect.left, 0, rect.width),
      y: clamp(e.clientY - rect.top, 0, rect.height),
    };
  }

  function addAxiom(x, y) {
    const polarity = state.axioms.length % 2 === 0 ? 1 : -1;
    const strength = 0.55 + Math.random() * 0.65;
    const a = {
      id: (Math.random() * 1e9) | 0,
      x,
      y,
      polarity,
      strength,
      phase: Math.random() * Math.PI * 2,
    };
    state.axioms.push(a);
    ui.axioms.textContent = String(state.axioms.length);
    return a.id;
  }

  function eraseNearest(x, y) {
    if (!state.axioms.length) return;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < state.axioms.length; i++) {
      const a = state.axioms[i];
      const dx = a.x - x;
      const dy = a.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    if (best >= 0 && bestD2 < 38 * 38) {
      state.axioms.splice(best, 1);
      ui.axioms.textContent = String(state.axioms.length);
    }
  }

  function clearAll() {
    state.axioms.length = 0;
    ui.axioms.textContent = "0";
  }

  function setMode(key) {
    const m = MODES.find((x) => x.key === key);
    state.mode = m ? m.key : "loom";
    ui.mode.textContent = state.mode;
    saveState();
  }

  setMode(state.mode);

  function setPaused(p) {
    state.paused = p;
    ui.pause.setAttribute("aria-pressed", p ? "true" : "false");
    ui.pause.textContent = p ? "Resume" : "Pause";
  }

  setPaused(Boolean(saved.paused));

  const audio = (() => {
    let ctxA = null;
    let master = null;
    let filter = null;
    let oscs = [];
    let started = false;

    function ensure() {
      if (started) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctxA = new AC();
      master = ctxA.createGain();
      master.gain.value = 0;
      filter = ctxA.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1200;
      filter.Q.value = 0.8;
      filter.connect(master);
      master.connect(ctxA.destination);

      const base = 98;
      const detunes = [-14, -7, 0, 7, 14];
      oscs = detunes.map((d, i) => {
        const o = ctxA.createOscillator();
        o.type = i % 2 === 0 ? "triangle" : "sine";
        o.frequency.value = base * (1 + d / 120);
        o.detune.value = d * 3;
        const g = ctxA.createGain();
        g.gain.value = 0.06;
        o.connect(g).connect(filter);
        o.start();
        return { o, g, d };
      });

      started = true;
      return true;
    }

    function setOn(on) {
      state.soundOn = on;
      ui.sound.setAttribute("aria-pressed", on ? "true" : "false");
      ui.sound.textContent = on ? "Sound: on" : "Sound: off";
      saveState();

      if (!on) {
        if (master) master.gain.setTargetAtTime(0, ctxA.currentTime, 0.02);
        return;
      }

      if (!ensure()) {
        ui.sound.textContent = "Sound: unavailable";
        ui.sound.setAttribute("aria-pressed", "false");
        state.soundOn = false;
        return;
      }

      if (ctxA.state === "suspended") ctxA.resume().catch(() => {});
      master.gain.setTargetAtTime(0.78, ctxA.currentTime, 0.04);
    }

    function update(tension, axiomCount, modeKey) {
      if (!state.soundOn || !started) return;
      if (!ctxA || !filter) return;
      const time = ctxA.currentTime;

      const t = clamp(tension, 0, 100);
      const m = modeKey === "orbit" ? 1 : modeKey === "rift" ? 2 : 0;
      const base = lerp(80, 220, smoothstep(0, 85, t)) * (1 + 0.08 * m);
      const spread = lerp(0.85, 1.6, smoothstep(0, 7, axiomCount));
      const cutoff = lerp(680, 2400, smoothstep(0, 90, t)) * (1 + 0.05 * m);
      filter.frequency.setTargetAtTime(cutoff, time, 0.08);

      for (let i = 0; i < oscs.length; i++) {
        const { o, d } = oscs[i];
        const wob = Math.sin(time * (0.22 + i * 0.03) + d) * 0.6 + Math.sin(time * 0.07 + i) * 0.25;
        const f = base * (1 + (d / 120) * spread) * (1 + wob * 0.007);
        o.frequency.setTargetAtTime(f, time, 0.06);
      }
    }

    return { setOn, update, ensure };
  })();

  function toggleSound() {
    audio.setOn(!state.soundOn);
  }

  ui.sound.addEventListener("click", () => toggleSound());
  ui.clear.addEventListener("click", () => clearAll());
  ui.pause.addEventListener("click", () => setPaused(!state.paused));

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      state.pointer.down = true;
      const p = toWorld(e);
      state.pointer.x = p.x;
      state.pointer.y = p.y;

      if (state.soundOn) audio.ensure();

      if (e.shiftKey) {
        eraseNearest(p.x, p.y);
        return;
      }

      const id = addAxiom(p.x, p.y);
      state.dragging = true;
      state.dragId = id;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const p = toWorld(e);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      if (!state.pointer.down) return;
      if (!state.dragging) return;
      const a = state.axioms.find((x) => x.id === state.dragId);
      if (!a) return;
      a.x = p.x;
      a.y = p.y;
    },
    { passive: true },
  );

  function endPointer() {
    state.pointer.down = false;
    state.dragging = false;
    state.dragId = -1;
  }

  canvas.addEventListener("pointerup", endPointer, { passive: true });
  canvas.addEventListener("pointercancel", endPointer, { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      setPaused(!state.paused);
      return;
    }
    if (e.key === "s" || e.key === "S") {
      toggleSound();
      return;
    }
    if (e.key === "c" || e.key === "C") {
      clearAll();
      return;
    }
    if (e.key === "1") setMode("loom");
    if (e.key === "2") setMode("orbit");
    if (e.key === "3") setMode("rift");
  });

  // --- Simulation and drawing ---

  const grid = new Map();
  const cellSize = 64;

  function gridKey(gx, gy) {
    return (gx << 16) ^ gy;
  }

  function rebuildGrid() {
    grid.clear();
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const x = a.x * state.w;
      const y = a.y * state.h;
      const gx = (x / cellSize) | 0;
      const gy = (y / cellSize) | 0;
      const k = gridKey(gx, gy);
      const bucket = grid.get(k);
      if (bucket) bucket.push(i);
      else grid.set(k, [i]);
    }
  }

  function modeField(x, y, t) {
    if (state.mode === "orbit") {
      const cx = state.w * 0.5;
      const cy = state.h * 0.5;
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy) + 1e-6;
      const s = 0.0009;
      return { fx: (-dy / r) * s, fy: (dx / r) * s };
    }
    if (state.mode === "rift") {
      const mid = state.w * 0.5;
      const dx = x - mid;
      const s = 0.0008;
      const w = Math.sin(t * 0.0006) * 0.35 + 0.65;
      return { fx: Math.sign(dx) * s * w, fy: Math.sin((x + y) * 0.008 + t * 0.001) * s * 0.55 };
    }
    // loom
    const s = 0.0007;
    return { fx: Math.sin((y + t * 0.11) * 0.003) * s, fy: Math.cos((x - t * 0.09) * 0.003) * s };
  }

  function step(dt) {
    const ax = state.axioms;
    const hasAxioms = ax.length > 0;
    const damp = prefersReducedMotion ? 0.90 : 0.92;
    const wander = prefersReducedMotion ? 0.00018 : 0.00026;

    let tensionAcc = 0;

    for (let i = 0; i < agents.length; i++) {
      const p = agents[i];
      let x = p.x * state.w;
      let y = p.y * state.h;
      let fx = 0;
      let fy = 0;

      const mf = modeField(x, y, state.t);
      fx += mf.fx;
      fy += mf.fy;

      const n = p.seed;
      const wx = Math.sin((state.t * 0.0012 + (n % 997)) * 0.7) * wander;
      const wy = Math.cos((state.t * 0.0011 + (n % 991)) * 0.7) * wander;
      fx += wx;
      fy += wy;

      if (hasAxioms) {
        for (let j = 0; j < ax.length; j++) {
          const a = ax[j];
          const dx = a.x - x;
          const dy = a.y - y;
          const r2 = dx * dx + dy * dy + 60;
          const inv = 1 / Math.sqrt(r2);
          const pull = a.polarity * a.strength * inv * inv;
          fx += dx * pull * 0.0016;
          fy += dy * pull * 0.0016;
        }
      } else {
        // softly pull toward center when nothing is asked of the system
        const cx = state.w * 0.5;
        const cy = state.h * 0.5;
        fx += (cx - x) * 0.0000009;
        fy += (cy - y) * 0.0000009;
      }

      p.vx = (p.vx + fx * dt) * damp;
      p.vy = (p.vy + fy * dt) * damp;

      x += p.vx * dt;
      y += p.vy * dt;

      // wrap
      if (x < -30) x = state.w + 30;
      if (x > state.w + 30) x = -30;
      if (y < -30) y = state.h + 30;
      if (y > state.h + 30) y = -30;

      p.x = x / state.w;
      p.y = y / state.h;

      tensionAcc += Math.hypot(p.vx, p.vy);
    }

    const tension = clamp((tensionAcc / agents.length) * 9000, 0, 100);
    ui.tension.textContent = tension.toFixed(0);
    audio.update(tension, state.axioms.length, state.mode);
    return tension;
  }

  function draw(tension) {
    const w = state.w;
    const h = state.h;

    const fade = prefersReducedMotion ? 0.32 : 0.18;
    ctx.fillStyle = `rgba(6, 7, 18, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    rebuildGrid();

    const glow = smoothstep(0, 80, tension);
    const lineAlpha = lerp(0.05, 0.22, glow);
    const coreAlpha = lerp(0.45, 0.85, glow);

    // threads
    ctx.lineWidth = 1;
    for (let i = 0; i < agents.length; i++) {
      const p = agents[i];
      const x = p.x * w;
      const y = p.y * h;
      const gx = (x / cellSize) | 0;
      const gy = (y / cellSize) | 0;

      let n1 = -1;
      let n2 = -1;
      let d1 = Infinity;
      let d2 = Infinity;

      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const bucket = grid.get(gridKey(gx + ox, gy + oy));
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (j === i) continue;
            const q = agents[j];
            const qx = q.x * w;
            const qy = q.y * h;
            const dx = qx - x;
            const dy = qy - y;
            const d = dx * dx + dy * dy;
            if (d < d1) {
              d2 = d1;
              n2 = n1;
              d1 = d;
              n1 = j;
            } else if (d < d2) {
              d2 = d;
              n2 = j;
            }
          }
        }
      }

      const v = Math.hypot(p.vx, p.vy);
      const bright = clamp(v * 230, 0, 1);
      const a = lerp(lineAlpha * 0.6, lineAlpha, bright);
      const hue = (p.hue + (state.mode === "rift" ? 18 : 0)) % 360;
      ctx.strokeStyle = `hsla(${hue}, 90%, 75%, ${a})`;

      if (n1 >= 0 && d1 < 150 * 150) {
        const q = agents[n1];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(q.x * w, q.y * h);
        ctx.stroke();
      }
      if (n2 >= 0 && d2 < 120 * 120) {
        const q = agents[n2];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(q.x * w, q.y * h);
        ctx.stroke();
      }
    }

    // nodes
    for (let i = 0; i < agents.length; i++) {
      const p = agents[i];
      const x = p.x * w;
      const y = p.y * h;
      const v = Math.hypot(p.vx, p.vy);
      const r = lerp(1.0, 2.2, clamp(v * 320, 0, 1));
      const hue = (p.hue + (state.mode === "orbit" ? 12 : 0)) % 360;
      ctx.fillStyle = `hsla(${hue}, 95%, 78%, ${coreAlpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // axioms
    const ax = state.axioms;
    for (let i = 0; i < ax.length; i++) {
      const a = ax[i];
      const pulse = 0.5 + 0.5 * Math.sin(state.t * 0.002 + a.phase);
      const rad = lerp(8, 14, pulse) * (1 + 0.15 * i);
      const hue = a.polarity > 0 ? 145 : 210;
      ctx.strokeStyle = `hsla(${hue}, 95%, 70%, ${lerp(0.22, 0.45, pulse)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `hsla(${hue}, 95%, 78%, ${lerp(0.25, 0.6, pulse)})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // subtle focus hint
    const px = state.pointer.x;
    const py = state.pointer.y;
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.beginPath();
    ctx.arc(px, py, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  function frame(now) {
    const dtMs = clamp(now - state.last, 0, 34);
    state.last = now;
    state.t += dtMs;

    const dt = dtMs * 0.9;
    let tension = Number(ui.tension.textContent) || 0;
    if (!state.paused) tension = step(dt);
    draw(tension);

    requestAnimationFrame(frame);
  }

  // explicit first paint
  ctx.fillStyle = "#060712";
  ctx.fillRect(0, 0, state.w, state.h);

  audio.setOn(state.soundOn);
  ui.axioms.textContent = String(state.axioms.length);

  requestAnimationFrame(frame);
})();
