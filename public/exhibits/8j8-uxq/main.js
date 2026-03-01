(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = $("ui");
  const toast = $("toast");
  const modeBtn = $("modeBtn");
  const muteBtn = $("muteBtn");
  const clearBtn = $("clearBtn");
  const resetBtn = $("resetBtn");
  const modePill = $("modePill");
  const axiomPill = $("axiomPill");
  const coherePill = $("coherePill");

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const DPR = () => Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));

  const glyphs = "⊢⊨⊥⊤∀∃∧∨¬→↦≃≺≻∈∉∪∩≈≠≡⊕⊗□◇";
  const modes = [
    { name: "Pull", hint: "Pinned axioms pull the field." },
    { name: "Orbit", hint: "Pinned axioms twist the flow." },
    { name: "Shear", hint: "Pinned axioms shear space." },
  ];

  const state = {
    w: 0,
    h: 0,
    t: 0,
    running: true,
    uiVisible: true,
    mode: 0,
    muted: true,
    audioArmed: false,
    pointer: { x: 0, y: 0, active: false, down: false },
    coherence: 0,
    lastCoherence: 0,
  };

  const storeKey = "mt:8j8-uxq";
  const loadPrefs = () => {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.mode === "number") state.mode = (parsed.mode | 0) % modes.length;
      if (typeof parsed?.muted === "boolean") state.muted = parsed.muted;
      if (typeof parsed?.uiVisible === "boolean") state.uiVisible = parsed.uiVisible;
    } catch {
      // ignore
    }
  };
  const savePrefs = () => {
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify({ mode: state.mode, muted: state.muted, uiVisible: state.uiVisible }),
      );
    } catch {
      // ignore
    }
  };

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => toast.classList.remove("show"), 1200);
  }

  function setUiVisible(v) {
    state.uiVisible = v;
    ui.style.display = v ? "block" : "none";
    savePrefs();
    showToast(v ? "UI shown." : "UI hidden.");
  }

  function setMode(m) {
    state.mode = ((m % modes.length) + modes.length) % modes.length;
    modeBtn.textContent = `Mode: ${modes[state.mode].name}`;
    modePill.textContent = `mode ${state.mode + 1}: ${modes[state.mode].name.toLowerCase()}`;
    showToast(modes[state.mode].hint);
    savePrefs();
  }

  function setMuted(v) {
    state.muted = v;
    muteBtn.textContent = v ? "Sound: off" : "Sound: on";
    showToast(v ? "Sound off." : "Sound on.");
    savePrefs();
    audio?.setMuted(v);
  }

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.max(1, Math.floor(state.w * dpr));
    canvas.height = Math.max(1, Math.floor(state.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    field?.resetCount();
  }

  class Field {
    constructor() {
      this.particles = [];
      this.axioms = [];
      this.targetCount = 0;
      this.seed = 0;
      this.reset(true);
    }

    reset(hard = false) {
      this.seed = (Math.random() * 1e9) | 0;
      this.axioms.length = 0;
      if (hard) this.particles.length = 0;
      this.resetCount();
      showToast("Reseeded.");
    }

    resetCount() {
      const base = prefersReducedMotion ? 480 : 900;
      const scale = Math.sqrt((state.w * state.h) / (1100 * 720));
      this.targetCount = Math.max(280, Math.min(1800, Math.floor(base * scale)));

      while (this.particles.length < this.targetCount) this.particles.push(this.makeParticle());
      while (this.particles.length > this.targetCount) this.particles.pop();
    }

    makeParticle() {
      const x = Math.random() * state.w;
      const y = Math.random() * state.h;
      const a = Math.random() * Math.PI * 2;
      const s = 0.4 + Math.random() * 1.4;
      const hue = (210 + Math.random() * 90) % 360;
      const glyph = glyphs[(Math.random() * glyphs.length) | 0];
      return {
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        hue,
        glyph,
        size: 10 + Math.random() * 8,
        spin: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * Math.PI * 2,
      };
    }

    addAxiom(x, y) {
      const hue = (270 + Math.random() * 120) % 360;
      const g = "⊢⊨◇□⊗⊕"[(Math.random() * 6) | 0];
      this.axioms.push({ x, y, hue, g, born: performance.now() });
      if (this.axioms.length > 7) this.axioms.shift();
      audio?.pingAxiom(x, y, hue, this.axioms.length);
      showToast("Pinned an axiom.");
    }

    clearAxioms() {
      this.axioms.length = 0;
      audio?.releaseAll();
      showToast("Cleared axioms.");
    }

    step(dt) {
      const p = state.pointer;
      const hasPointer = p.active || p.down;
      const px = hasPointer ? p.x : state.w * (0.44 + 0.06 * Math.sin(state.t * 0.2));
      const py = hasPointer ? p.y : state.h * (0.52 + 0.06 * Math.cos(state.t * 0.17));

      const aMode = state.mode;
      const axioms = this.axioms;
      const swirl = 0.0018;
      const pull = 0.0032;
      const shear = 0.0014;

      const speedLimit = prefersReducedMotion ? 2.1 : 3.6;
      const friction = prefersReducedMotion ? 0.988 : 0.992;

      for (let i = 0; i < this.particles.length; i++) {
        const q = this.particles[i];
        const dxp = px - q.x;
        const dyp = py - q.y;
        const dp2 = dxp * dxp + dyp * dyp + 24;
        const invp = 1 / Math.sqrt(dp2);
        const base = 0.9 * invp;

        q.vx += dxp * base * 0.012;
        q.vy += dyp * base * 0.012;

        for (let k = 0; k < axioms.length; k++) {
          const a = axioms[k];
          const dxa = a.x - q.x;
          const dya = a.y - q.y;
          const da2 = dxa * dxa + dya * dya + 50;
          const inva = 1 / Math.sqrt(da2);
          const f = inva * inva;

          if (aMode === 0) {
            q.vx += dxa * f * pull;
            q.vy += dya * f * pull;
          } else if (aMode === 1) {
            q.vx += -dya * f * (swirl * 220);
            q.vy += dxa * f * (swirl * 220);
          } else {
            q.vx += (dxa - dya) * f * (shear * 160);
            q.vy += (dya + dxa) * f * (shear * 160);
          }
        }

        const wv = 0.36 + 0.22 * Math.sin(state.t * 0.9 + q.phase);
        q.vx += Math.cos(state.t * 0.22 + q.phase) * 0.008 * wv;
        q.vy += Math.sin(state.t * 0.19 + q.phase) * 0.008 * wv;

        q.vx *= friction;
        q.vy *= friction;

        const sp = Math.hypot(q.vx, q.vy);
        if (sp > speedLimit) {
          const s = speedLimit / sp;
          q.vx *= s;
          q.vy *= s;
        }

        q.x += q.vx * dt;
        q.y += q.vy * dt;

        if (q.x < -20) q.x = state.w + 20;
        if (q.x > state.w + 20) q.x = -20;
        if (q.y < -20) q.y = state.h + 20;
        if (q.y > state.h + 20) q.y = -20;
      }
    }

    draw() {
      ctx.fillStyle = "#070912";
      ctx.fillRect(0, 0, state.w, state.h);

      const grad = ctx.createRadialGradient(
        state.w * 0.28,
        state.h * 0.22,
        40,
        state.w * 0.55,
        state.h * 0.5,
        Math.max(state.w, state.h) * 0.88,
      );
      grad.addColorStop(0, "rgba(24, 34, 86, 0.52)");
      grad.addColorStop(0.55, "rgba(7, 9, 18, 0.12)");
      grad.addColorStop(1, "rgba(7, 9, 18, 1)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, state.w, state.h);

      const alphaBase = prefersReducedMotion ? 0.85 : 0.78;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      for (let i = 0; i < this.particles.length; i++) {
        const q = this.particles[i];
        const sp = Math.hypot(q.vx, q.vy);
        const a = alphaBase * (0.2 + Math.min(1, sp / 3.2));
        ctx.fillStyle = `hsla(${q.hue}, 92%, 78%, ${a})`;
        const size = q.size + 6 * Math.sin(state.t * 0.8 + q.phase) * 0.08;
        ctx.font = `${size.toFixed(2)}px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial`;
        ctx.fillText(q.glyph, q.x, q.y);
      }

      for (let k = 0; k < this.axioms.length; k++) {
        const a = this.axioms[k];
        const age = (performance.now() - a.born) / 1000;
        const pulse = 0.55 + 0.45 * Math.sin(age * 3.4);

        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `hsla(${a.hue}, 90%, 70%, 0.65)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 18 + pulse * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 40 + pulse * 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `hsla(${a.hue}, 90%, 86%, 0.92)`;
        ctx.font = "15px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial";
        ctx.fillText(a.g, 0, 0);
        ctx.restore();
      }

      if (!prefersReducedMotion) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = `rgba(232, 235, 255, ${0.12 + 0.22 * state.coherence})`;
        const barW = Math.min(220, Math.max(140, state.w * 0.16));
        const barH = 3;
        const x = state.w - barW - 16;
        const y = 16;
        ctx.fillRect(x, y, barW, barH);
        ctx.fillStyle = `rgba(160, 190, 255, 0.85)`;
        ctx.fillRect(x, y, barW * state.coherence, barH);
      }
    }

    downsamplePositions(maxPoints) {
      const arr = new Float32Array(Math.min(maxPoints * 2, this.particles.length * 2));
      const step = Math.max(1, Math.floor(this.particles.length / Math.max(1, arr.length / 2)));
      let j = 0;
      for (let i = 0; i < this.particles.length && j < arr.length; i += step) {
        const q = this.particles[i];
        arr[j++] = q.x;
        arr[j++] = q.y;
      }
      return arr;
    }
  }

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function smoothstep(a, b, t) {
    const x = clamp01((t - a) / (b - a));
    return x * x * (3 - 2 * x);
  }

  let field = null;
  let worker = null;
  let audio = null;

  function initWorker() {
    try {
      worker = new Worker("./worker.js", { type: "classic" });
      worker.onmessage = (ev) => {
        const c = typeof ev.data?.coherence === "number" ? ev.data.coherence : 0;
        state.lastCoherence = state.coherence;
        state.coherence = 0.85 * state.coherence + 0.15 * c;
      };
    } catch {
      worker = null;
    }
  }

  function initAudio() {
    if (audio) return;
    audio = createAudio();
    audio.setMuted(state.muted);
  }

  function createAudio() {
    let ac = null;
    let master = null;
    let comp = null;
    let noise = null;
    let noiseGain = null;
    let filter = null;
    let lfo = null;
    let lfoGain = null;
    const axiomVoices = new Map();

    const api = {
      arm: async () => {
        if (ac) return true;
        try {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) return false;
          ac = new AudioContext();
          master = ac.createGain();
          master.gain.value = 0.0;
          comp = ac.createDynamicsCompressor();
          comp.threshold.value = -28;
          comp.knee.value = 18;
          comp.ratio.value = 10;
          comp.attack.value = 0.01;
          comp.release.value = 0.18;

          filter = ac.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 900;
          filter.Q.value = 0.7;

          // soft noise bed
          const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
          noise = ac.createBufferSource();
          noise.buffer = buf;
          noise.loop = true;
          noiseGain = ac.createGain();
          noiseGain.gain.value = 0.0;

          lfo = ac.createOscillator();
          lfo.type = "sine";
          lfo.frequency.value = 0.12;
          lfoGain = ac.createGain();
          lfoGain.gain.value = 250;
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);

          noise.connect(noiseGain);
          noiseGain.connect(filter);

          filter.connect(comp);
          comp.connect(master);
          master.connect(ac.destination);

          noise.start();
          lfo.start();
          return true;
        } catch {
          ac = null;
          return false;
        }
      },
      setMuted: (m) => {
        if (!ac || !master) return;
        const target = m ? 0.0 : 0.32;
        master.gain.setTargetAtTime(target, ac.currentTime, 0.06);
        if (noiseGain) noiseGain.gain.setTargetAtTime(m ? 0.0 : 0.05, ac.currentTime, 0.1);
      },
      pingAxiom: (x, y, hue, count) => {
        if (state.muted) return;
        if (!ac) return;
        const k = `${count}:${(x * 97) | 0}:${(y * 89) | 0}`;
        if (axiomVoices.has(k)) return;

        const osc = ac.createOscillator();
        osc.type = "triangle";
        const g = ac.createGain();
        const pan = ac.createStereoPanner();
        const nx = state.w ? (x / state.w) * 2 - 1 : 0;
        pan.pan.value = Math.max(-0.85, Math.min(0.85, nx));

        const base = 120 + ((hue / 360) * 420);
        const det = (Math.random() - 0.5) * 4;
        osc.frequency.value = base + det;
        g.gain.value = 0.0;
        osc.connect(g);
        g.connect(pan);
        pan.connect(filter);

        const now = ac.currentTime;
        const a = 0.012;
        const d = 0.16;
        const s = 0.07;
        g.gain.setValueAtTime(0.0, now);
        g.gain.linearRampToValueAtTime(0.12, now + a);
        g.gain.linearRampToValueAtTime(s, now + a + d);

        osc.start();
        axiomVoices.set(k, { osc, g, started: now });
        if (axiomVoices.size > 7) {
          const first = axiomVoices.keys().next().value;
          api._releaseKey(first);
        }
      },
      _releaseKey: (k) => {
        const v = axiomVoices.get(k);
        if (!v || !ac) return;
        axiomVoices.delete(k);
        const now = ac.currentTime;
        v.g.gain.cancelScheduledValues(now);
        v.g.gain.setTargetAtTime(0.0, now, 0.05);
        try {
          v.osc.stop(now + 0.3);
        } catch {
          // ignore
        }
      },
      releaseAll: () => {
        for (const k of axiomVoices.keys()) api._releaseKey(k);
      },
      tick: () => {
        if (!ac || state.muted) return;
        const c = state.coherence;
        const f = 650 + 1350 * smoothstep(0.15, 0.95, c);
        filter.frequency.setTargetAtTime(f, ac.currentTime, 0.12);
        if (noiseGain) noiseGain.gain.setTargetAtTime(0.03 + 0.07 * c, ac.currentTime, 0.2);
      },
    };
    return api;
  }

  function updateStatus() {
    axiomPill.textContent = `axioms ${field.axioms.length}`;
    coherePill.textContent = `cohere ${(state.coherence * 100) | 0}%`;
  }

  function tick(now) {
    if (!state.running) {
      requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(2.2, (now - (tick._last || now)) / 16.6667);
    tick._last = now;
    state.t += dt * 0.016;

    field.step(dt);
    field.draw();

    if (worker && now - (tick._lastWorker || 0) > 220) {
      tick._lastWorker = now;
      const pts = field.downsamplePositions(220);
      try {
        worker.postMessage({ points: pts, w: state.w, h: state.h }, [pts.buffer]);
      } catch {
        // ignore
      }
    }

    if (audio && state.audioArmed) audio.tick();
    updateStatus();
    requestAnimationFrame(tick);
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (state.w / Math.max(1, r.width)),
      y: (ev.clientY - r.top) * (state.h / Math.max(1, r.height)),
    };
  }

  function onFirstGesture() {
    if (state.audioArmed) return;
    initAudio();
    state.audioArmed = true;
    audio
      ?.arm()
      .then((ok) => {
        if (!ok) showToast("Sound not available here.");
        else if (!state.muted) showToast("Sound is awake.");
      })
      .catch(() => showToast("Sound not available here."));
  }

  function bind() {
    window.addEventListener("resize", resize, { passive: true });

    canvas.addEventListener(
      "pointermove",
      (ev) => {
        const p = pointerPos(ev);
        state.pointer.x = p.x;
        state.pointer.y = p.y;
        state.pointer.active = true;
      },
      { passive: true },
    );

    canvas.addEventListener(
      "pointerleave",
      () => {
        state.pointer.active = false;
      },
      { passive: true },
    );

    canvas.addEventListener(
      "pointerdown",
      (ev) => {
        state.pointer.down = true;
        const p = pointerPos(ev);
        state.pointer.x = p.x;
        state.pointer.y = p.y;
        state.pointer.active = true;
        onFirstGesture();
        if (ev.button === 0) field.addAxiom(p.x, p.y);
      },
      { passive: true },
    );

    canvas.addEventListener(
      "pointerup",
      () => {
        state.pointer.down = false;
      },
      { passive: true },
    );

    modeBtn.addEventListener("click", () => setMode(state.mode + 1));
    muteBtn.addEventListener("click", () => {
      onFirstGesture();
      setMuted(!state.muted);
    });
    clearBtn.addEventListener("click", () => field.clearAxioms());
    resetBtn.addEventListener("click", () => field.reset(true));

    window.addEventListener("keydown", (ev) => {
      const k = ev.key.toLowerCase();
      if (k === "h") setUiVisible(!state.uiVisible);
      if (k === " ") {
        state.running = !state.running;
        showToast(state.running ? "Running." : "Paused.");
        ev.preventDefault();
      }
      if (k === "m") {
        onFirstGesture();
        setMuted(!state.muted);
      }
      if (k === "c") field.clearAxioms();
      if (k === "r") field.reset(true);
      if (k === "1") setMode(0);
      if (k === "2") setMode(1);
      if (k === "3") setMode(2);
    });
  }

  function init() {
    loadPrefs();
    field = new Field();
    initWorker();

    setMode(state.mode);
    setMuted(state.muted);
    setUiVisible(state.uiVisible);

    resize();
    bind();
    requestAnimationFrame(tick);

    if (prefersReducedMotion) showToast("Reduced motion is on.");
    else showToast("Click to pin axioms.");
  }

  init();
})();

