(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const startBtn = document.getElementById("startBtn");
  const muteBtn = document.getElementById("muteBtn");
  const clearBtn = document.getElementById("clearBtn");
  const statusEl = document.getElementById("status");
  const hintEl = document.getElementById("hint");

  const DPR = Math.min(2, window.devicePixelRatio || 1);

  const state = {
    w: 1,
    h: 1,
    t: 0,
    pointer: { x: 0.5, y: 0.5, down: false, moved: false },
    seeded: Math.random() * 1e9,
    running: true,
    audio: {
      ctx: null,
      master: null,
      muted: false,
      armed: false,
      lastPluckAt: 0,
    },
    swarm: [],
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function hash(n) {
    const x = Math.sin(n) * 10000;
    return x - Math.floor(x);
  }

  function rand(i) {
    return hash(state.seeded + i * 12.9898);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function easeOutCubic(x) {
    return 1 - Math.pow(1 - x, 3);
  }

  function initSwarm() {
    const count = Math.round(Math.sqrt(state.w * state.h) / 2.8);
    state.swarm.length = 0;
    for (let i = 0; i < count; i++) {
      const x = rand(i + 1) * state.w;
      const y = rand(i + 2) * state.h;
      state.swarm.push({
        x,
        y,
        vx: (rand(i + 3) - 0.5) * 0.6,
        vy: (rand(i + 4) - 0.5) * 0.6,
        hue: (rand(i + 5) * 360) | 0,
        p: rand(i + 6),
      });
    }
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function setHint(text) {
    hintEl.textContent = text;
  }

  function ensureAudio() {
    if (state.audio.ctx) return state.audio.ctx;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;

    const ac = new AudioContext();
    const master = ac.createGain();
    master.gain.value = 0.55;
    master.connect(ac.destination);
    state.audio.ctx = ac;
    state.audio.master = master;
    state.audio.armed = true;
    return ac;
  }

  function toggleMute(force) {
    state.audio.muted = typeof force === "boolean" ? force : !state.audio.muted;
    if (state.audio.master) {
      state.audio.master.gain.setTargetAtTime(
        state.audio.muted ? 0 : 0.55,
        state.audio.ctx.currentTime,
        0.02
      );
    }
    muteBtn.textContent = state.audio.muted ? "Unmute" : "Mute";
    setStatus(state.audio.muted ? "Muted" : "Listening");
  }

  function midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  const scale = [0, 2, 3, 5, 7, 10]; // a small, moody set

  function pickNoteFromY(y01) {
    const base = 42; // F#2-ish
    const bands = 18;
    const band = Math.floor(clamp01(1 - y01) * bands);
    const step = scale[band % scale.length] + 12 * Math.floor(band / scale.length);
    return base + step;
  }

  function pluck(y01, energy01) {
    const ac = state.audio.ctx;
    if (!ac || !state.audio.master || state.audio.muted) return;

    const now = ac.currentTime;
    if (now - state.audio.lastPluckAt < 0.03) return;
    state.audio.lastPluckAt = now;

    const midi = pickNoteFromY(y01);
    const f0 = midiToHz(midi);
    const f1 = f0 * (1.5 + 0.4 * Math.sin(state.t * 0.7));

    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const g = ac.createGain();
    const f = ac.createBiquadFilter();

    osc.type = "triangle";
    osc2.type = "sine";
    osc.frequency.value = f0;
    osc2.frequency.value = f1;

    f.type = "lowpass";
    f.frequency.value = 1200 + 2800 * easeOutCubic(energy01);
    f.Q.value = 0.35;

    const a = 0.004;
    const d = 0.16 + 0.15 * (1 - energy01);
    const s = 0.0001;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.09 + 0.18 * energy01, now + a);
    g.gain.exponentialRampToValueAtTime(s, now + a + d);

    osc.connect(f);
    osc2.connect(f);
    f.connect(g);
    g.connect(state.audio.master);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + a + d + 0.02);
    osc2.stop(now + a + d + 0.02);
  }

  function onPointer(e, down) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
    if (typeof down === "boolean") state.pointer.down = down;
    state.pointer.moved = true;
  }

  function splash() {
    const px = state.pointer.x * state.w;
    const py = state.pointer.y * state.h;
    for (let i = 0; i < state.swarm.length; i++) {
      const p = state.swarm[i];
      const dx = p.x - px;
      const dy = p.y - py;
      const r2 = dx * dx + dy * dy + 1e-6;
      const k = 90 / r2;
      p.vx += dx * k * 0.02;
      p.vy += dy * k * 0.02;
    }
  }

  function draw() {
    const t = state.t;
    const w = state.w;
    const h = state.h;
    const px = state.pointer.x * w;
    const py = state.pointer.y * h;

    const bgA = 0.16;
    ctx.fillStyle = `rgba(7, 8, 12, ${bgA})`;
    ctx.fillRect(0, 0, w, h);

    const pull = state.pointer.down ? 1 : 0;
    const pullR = Math.min(w, h) * (0.22 + 0.18 * (0.5 + 0.5 * Math.sin(t * 0.6)));

    for (let i = 0; i < state.swarm.length; i++) {
      const p = state.swarm[i];

      const nx = (p.x / w) * 2 - 1;
      const ny = (p.y / h) * 2 - 1;
      const a =
        Math.sin(nx * 2.8 + t * 0.7) * 0.8 +
        Math.cos(ny * 2.4 - t * 0.9) * 0.7 +
        Math.sin((nx + ny) * 2.2 + t * 0.35) * 0.5;

      const fx = Math.cos(a) * 0.22;
      const fy = Math.sin(a) * 0.22;

      const dx = px - p.x;
      const dy = py - p.y;
      const d = Math.hypot(dx, dy) + 1e-6;
      const near = 1 - clamp01(d / pullR);
      const attract = pull * near * near;

      p.vx += fx + (dx / d) * attract * 1.15;
      p.vy += fy + (dy / d) * attract * 1.15;

      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      if (p.y < -20) p.y = h + 20;
      if (p.y > h + 20) p.y = -20;

      const speed = Math.hypot(p.vx, p.vy);
      const glow = clamp01(0.12 + speed * 0.9 + attract * 0.7);

      const r = 1.1 + 2.6 * glow;
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue}, 90%, ${62 + 18 * glow}%, ${0.42 + 0.38 * glow})`;
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (attract > 0.05 && state.audio.armed) {
        pluck(p.y / h, clamp01(attract + speed * 0.55));
      }
    }

    if (state.pointer.down) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      ctx.arc(px, py, pullR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function tick(ms) {
    state.t = ms * 0.001;
    if (state.running) draw();
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", () => {
    resize();
    initSwarm();
  });

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    onPointer(e, true);
    splash();
  });
  canvas.addEventListener("pointermove", (e) => onPointer(e));
  canvas.addEventListener("pointerup", (e) => onPointer(e, false));
  canvas.addEventListener("pointercancel", (e) => onPointer(e, false));

  startBtn.addEventListener("click", async () => {
    const ac = ensureAudio();
    if (!ac) {
      setStatus("No audio here");
      setHint("This browser blocks audio APIs.");
      return;
    }
    try {
      if (ac.state !== "running") await ac.resume();
      startBtn.disabled = true;
      muteBtn.disabled = false;
      setStatus(state.audio.muted ? "Muted" : "Listening");
      setHint("Hold to pull the field.");
    } catch {
      setStatus("Audio blocked");
      setHint("Try a click, then move.");
    }
  });

  muteBtn.addEventListener("click", () => toggleMute());

  clearBtn.addEventListener("click", () => {
    state.seeded = Math.random() * 1e9;
    initSwarm();
    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, state.w, state.h);
    setHint("Reset done. Try drawing a spiral.");
  });

  // boot
  resize();
  initSwarm();
  ctx.fillStyle = "#07080c";
  ctx.fillRect(0, 0, state.w, state.h);
  requestAnimationFrame(tick);
})();
