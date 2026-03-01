(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    addAnchor: $("#addAnchor"),
    clearAnchors: $("#clearAnchors"),
    shuffle: $("#shuffle"),
    audio: $("#audio"),
    toggleHelp: $("#toggleHelp"),
    help: $("#help"),
    particles: $("#particles"),
    pull: $("#pull"),
    heat: $("#heat"),
    trail: $("#trail"),
    particlesVal: $("#particlesVal"),
    pullVal: $("#pullVal"),
    heatVal: $("#heatVal"),
    trailVal: $("#trailVal"),
  };

  const STORAGE_KEY = "i4q-cwh.anchorField.v1";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    seed: Math.random() * 1000,
    settings: {
      particles: 1400,
      pull: 45,
      heat: 22,
      trail: 70,
    },
    anchors: [],
    particles: [],
    placeArmed: false,
    dragging: null,
    lastPointer: { x: 0, y: 0 },
    audio: {
      supported: false,
      enabled: false,
      ctx: null,
      gain: null,
      osc: null,
      filter: null,
    },
  };

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && typeof data === "object") {
        if (data.settings && typeof data.settings === "object") {
          const s = data.settings;
          state.settings.particles = clamp(Number(s.particles ?? state.settings.particles), 200, 3500);
          state.settings.pull = clamp(Number(s.pull ?? state.settings.pull), 0, 100);
          state.settings.heat = clamp(Number(s.heat ?? state.settings.heat), 0, 100);
          state.settings.trail = clamp(Number(s.trail ?? state.settings.trail), 0, 100);
        }
        if (Array.isArray(data.anchors)) {
          state.anchors = data.anchors
            .filter((a) => a && typeof a.x === "number" && typeof a.y === "number")
            .slice(0, 24)
            .map((a) => ({
              x: clamp(a.x, 0, 1),
              y: clamp(a.y, 0, 1),
              s: clamp(typeof a.s === "number" ? a.s : 1, 0.25, 2.5),
              p: typeof a.p === "number" ? a.p : Math.random() * Math.PI * 2,
            }));
        }
      }
    } catch {
      // ignore
    }
  }

  function save() {
    try {
      const payload = {
        settings: state.settings,
        anchors: state.anchors.map((a) => ({ x: a.x, y: a.y, s: a.s, p: a.p })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function syncUI() {
    ui.particles.value = String(state.settings.particles);
    ui.pull.value = String(state.settings.pull);
    ui.heat.value = String(state.settings.heat);
    ui.trail.value = String(state.settings.trail);

    ui.particlesVal.textContent = String(state.settings.particles);
    ui.pullVal.textContent = String(state.settings.pull);
    ui.heatVal.textContent = String(state.settings.heat);
    ui.trailVal.textContent = String(state.settings.trail);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);

    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ensureParticles();
  }

  function ensureParticles() {
    const target = state.settings.particles;
    if (state.particles.length === target) return;

    if (state.particles.length < target) {
      const add = target - state.particles.length;
      const rnd = mulberry32((state.seed * 1e6) | 0);
      for (let i = 0; i < add; i++) {
        state.particles.push({
          x: rnd() * state.w,
          y: rnd() * state.h,
          px: 0,
          py: 0,
          vx: 0,
          vy: 0,
          hue: rnd() * 360,
        });
      }
    } else {
      state.particles.length = target;
    }
  }

  function pointerToCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (state.w / rect.width);
    const y = (e.clientY - rect.top) * (state.h / rect.height);
    return { x, y };
  }

  function anchorHitTest(x, y) {
    const r = 16;
    const r2 = r * r;
    for (let i = state.anchors.length - 1; i >= 0; i--) {
      const a = state.anchors[i];
      const ax = a.x * state.w;
      const ay = a.y * state.h;
      const dx = x - ax;
      const dy = y - ay;
      if (dx * dx + dy * dy <= r2) return i;
    }
    return -1;
  }

  function addAnchorAt(x, y) {
    if (state.anchors.length >= 24) return;
    const s = 0.75 + Math.random() * 1.35;
    state.anchors.push({
      x: clamp(x / state.w, 0, 1),
      y: clamp(y / state.h, 0, 1),
      s,
      p: Math.random() * Math.PI * 2,
    });
    save();
  }

  function removeAnchor(i) {
    if (i < 0) return;
    state.anchors.splice(i, 1);
    save();
  }

  function shuffle() {
    state.seed = Math.random() * 1000;
    state.t = 0;
    const rnd = mulberry32((state.seed * 1e6) | 0);
    for (const p of state.particles) {
      p.x = rnd() * state.w;
      p.y = rnd() * state.h;
      p.vx = 0;
      p.vy = 0;
      p.hue = rnd() * 360;
    }
    for (const a of state.anchors) {
      a.p = rnd() * Math.PI * 2;
      a.s = clamp(a.s + (rnd() - 0.5) * 0.2, 0.25, 2.5);
    }
    save();
  }

  function flowAt(x, y, t) {
    const s = 0.0022;
    const nx = x * s + state.seed;
    const ny = y * s + state.seed * 0.7;
    const a = Math.sin(ny * 2.2 + t * 0.55) + Math.cos(nx * 1.8 - t * 0.35);
    const b = Math.cos(ny * 1.3 - t * 0.45) - Math.sin(nx * 2.6 + t * 0.6);
    const ang = (a + b) * 1.35;
    return { fx: Math.cos(ang), fy: Math.sin(ang) };
  }

  function step(dt) {
    state.t += dt;

    const pull = state.settings.pull / 100;
    const heat = state.settings.heat / 100;
    const trail = state.settings.trail / 100;

    const fade = lerp(0.32, 0.045, trail);
    ctx.fillStyle = `rgba(5, 6, 10, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    let sumSpeed = 0;
    const anchors = state.anchors;
    const axCount = anchors.length;

    ctx.beginPath();
    for (const p of state.particles) {
      p.px = p.x;
      p.py = p.y;

      let vx = p.vx;
      let vy = p.vy;

      const f = flowAt(p.x, p.y, state.t);
      vx += f.fx * (0.55 + pull * 0.8);
      vy += f.fy * (0.55 + pull * 0.8);

      if (axCount) {
        for (let i = 0; i < axCount; i++) {
          const a = anchors[i];
          const ax = a.x * state.w;
          const ay = a.y * state.h;
          const dx = ax - p.x;
          const dy = ay - p.y;
          const d2 = dx * dx + dy * dy + 120;
          const inv = (1 / d2) * (pull * 2200) * a.s;

          const swirl = 0.95 + 0.35 * Math.sin(a.p + state.t * 0.7);
          vx += (-dy * inv) * swirl;
          vy += (dx * inv) * swirl;

          vx += dx * inv * 0.12;
          vy += dy * inv * 0.12;
        }
      }

      if (heat > 0) {
        const j = (Math.sin((p.x + state.t * 90) * 0.012) + Math.cos((p.y - state.t * 70) * 0.011)) * 0.5;
        vx += j * 0.9 * heat;
        vy -= j * 0.7 * heat;
      }

      const damp = lerp(0.965, 0.93, pull);
      vx *= damp;
      vy *= damp;

      p.vx = vx;
      p.vy = vy;

      p.x += vx;
      p.y += vy;

      if (p.x < 0) p.x += state.w;
      else if (p.x >= state.w) p.x -= state.w;
      if (p.y < 0) p.y += state.h;
      else if (p.y >= state.h) p.y -= state.h;

      const dx = p.x - p.px;
      const dy = p.y - p.py;
      const sp = Math.hypot(dx, dy);
      sumSpeed += sp;

      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
    }

    const avgSpeed = sumSpeed / Math.max(1, state.particles.length);
    const alpha = clamp(lerp(0.08, 0.22, pull) + avgSpeed * 0.02, 0.06, 0.35);
    const hue = (210 + (state.t * 12 + avgSpeed * 18)) % 360;
    ctx.strokeStyle = `rgba(122, 224, 255, ${alpha})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    drawAnchors();
    updateAudio(avgSpeed, axCount);
  }

  function drawAnchors() {
    if (!state.anchors.length) return;

    ctx.save();
    for (let i = 0; i < state.anchors.length; i++) {
      const a = state.anchors[i];
      const x = a.x * state.w;
      const y = a.y * state.h;
      const pulse = 0.5 + 0.5 * Math.sin(a.p + state.t * 1.2);
      const r = 6 + pulse * 5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      ctx.fill();
      ctx.strokeStyle = "rgba(122, 224, 255, 0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function initAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const actx = new AudioCtx();
    const gain = actx.createGain();
    gain.gain.value = 0.0;
    gain.connect(actx.destination);

    const filter = actx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.7;
    filter.connect(gain);

    const osc = actx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 110;
    osc.connect(filter);
    osc.start();

    state.audio.ctx = actx;
    state.audio.gain = gain;
    state.audio.osc = osc;
    state.audio.filter = filter;
    return true;
  }

  function setAudioEnabled(on) {
    if (!state.audio.supported) return;
    if (on && !state.audio.ctx) {
      const ok = initAudio();
      if (!ok) {
        state.audio.supported = false;
        ui.audio.textContent = "Sound: unavailable";
        ui.audio.disabled = true;
        return;
      }
    }
    state.audio.enabled = on;
    ui.audio.setAttribute("aria-pressed", on ? "true" : "false");
    ui.audio.textContent = on ? "Sound: on" : "Sound: off";
  }

  function updateAudio(avgSpeed, anchorCount) {
    if (!state.audio.enabled || !state.audio.ctx) return;
    const actx = state.audio.ctx;
    if (actx.state === "suspended") return;

    const n = clamp(avgSpeed / 6, 0, 1);
    const base = 92 + anchorCount * 8;
    const f = base + n * 210 + 18 * Math.sin(state.t * 0.45);
    const targetGain = 0.02 + n * 0.04;

    const now = actx.currentTime;
    state.audio.osc.frequency.setTargetAtTime(f, now, 0.08);
    state.audio.filter.frequency.setTargetAtTime(700 + n * 1400, now, 0.1);
    state.audio.gain.gain.setTargetAtTime(targetGain, now, 0.12);
  }

  function wireUI() {
    const onRange = (key, el, out) => {
      el.addEventListener("input", () => {
        state.settings[key] = Number(el.value);
        out.textContent = String(state.settings[key]);
        ensureParticles();
        save();
      });
    };
    onRange("particles", ui.particles, ui.particlesVal);
    onRange("pull", ui.pull, ui.pullVal);
    onRange("heat", ui.heat, ui.heatVal);
    onRange("trail", ui.trail, ui.trailVal);

    ui.addAnchor.addEventListener("click", () => {
      state.placeArmed = true;
      ui.addAnchor.textContent = "Click to place";
      setTimeout(() => {
        if (!state.placeArmed) return;
        ui.addAnchor.textContent = "Add anchor";
        state.placeArmed = false;
      }, 4000);
    });

    ui.clearAnchors.addEventListener("click", () => {
      state.anchors = [];
      save();
    });

    ui.shuffle.addEventListener("click", () => {
      shuffle();
    });

    state.audio.supported = !!(window.AudioContext || window.webkitAudioContext);
    if (!state.audio.supported) {
      ui.audio.textContent = "Sound: unavailable";
      ui.audio.disabled = true;
    } else {
      ui.audio.addEventListener("click", async () => {
        if (!state.audio.ctx && !state.audio.enabled) {
          // First user gesture will create context.
          setAudioEnabled(true);
        } else {
          setAudioEnabled(!state.audio.enabled);
        }
        if (state.audio.ctx && state.audio.ctx.state === "suspended") {
          try {
            await state.audio.ctx.resume();
          } catch {
            // ignore
          }
        }
      });
    }

    ui.toggleHelp.addEventListener("click", () => {
      const open = ui.help.hasAttribute("open");
      if (open) ui.help.removeAttribute("open");
      else ui.help.setAttribute("open", "");
      ui.toggleHelp.setAttribute("aria-expanded", open ? "false" : "true");
    });

    ui.help.addEventListener("toggle", () => {
      ui.toggleHelp.setAttribute("aria-expanded", ui.help.open ? "true" : "false");
    });
  }

  function wireCanvas() {
    canvas.addEventListener("pointerdown", (e) => {
      const { x, y } = pointerToCanvas(e);
      state.lastPointer.x = x;
      state.lastPointer.y = y;

      const hit = anchorHitTest(x, y);
      if (hit >= 0) {
        if (e.shiftKey) {
          removeAnchor(hit);
          return;
        }
        state.dragging = hit;
        canvas.setPointerCapture(e.pointerId);
        return;
      }

      if (state.placeArmed) {
        state.placeArmed = false;
        ui.addAnchor.textContent = "Add anchor";
      }
      addAnchorAt(x, y);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (state.dragging == null) return;
      const { x, y } = pointerToCanvas(e);
      const i = state.dragging;
      const a = state.anchors[i];
      if (!a) return;
      a.x = clamp(x / state.w, 0, 1);
      a.y = clamp(y / state.h, 0, 1);
      save();
    });

    const endDrag = () => {
      state.dragging = null;
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("pointerleave", endDrag);
  }

  function paintBase() {
    ctx.fillStyle = "rgb(5, 6, 10)";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    step(dt);
    requestAnimationFrame(frame);
  }

  function boot() {
    load();

    const shortEdge = Math.min(window.innerWidth || 800, window.innerHeight || 600);
    state.settings.particles = clamp(
      state.settings.particles || Math.floor(900 + shortEdge * 1.3),
      200,
      3500
    );

    syncUI();
    wireUI();
    wireCanvas();
    resize();
    paintBase();

    window.addEventListener("resize", () => {
      resize();
    });

    requestAnimationFrame(frame);
  }

  boot();
})();
