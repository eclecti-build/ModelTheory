(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const statusText = document.getElementById("statusText");
  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    statusText.textContent = "Canvas is not available here.";
    return;
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    running: true,
    muted: false,
    pointer: {
      x: 0,
      y: 0,
      down: false,
      active: false,
      strength: 0,
    },
  };

  const STORAGE_KEY = "tjl-4hs:settings";
  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (typeof obj.muted === "boolean") state.muted = obj.muted;
    } catch {
      // ignore
    }
  }
  function saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ muted: state.muted })
      );
    } catch {
      // ignore
    }
  }

  loadSettings();

  const audio = (() => {
    let ac = null;
    let master = null;
    let air = null;
    let started = false;

    function ensure() {
      if (started) return true;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return false;
      }
      master = ac.createGain();
      master.gain.value = 0.0;
      master.connect(ac.destination);

      air = ac.createBiquadFilter();
      air.type = "highpass";
      air.frequency.value = 200;
      air.Q.value = 0.7;
      air.connect(master);

      started = true;
      return true;
    }

    function setEnabled(on) {
      if (!ensure()) return false;
      if (ac.state === "suspended") ac.resume().catch(() => {});
      const target = on ? 0.8 : 0.0;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(target, ac.currentTime, 0.03);
      return true;
    }

    function ping(x, y, energy) {
      if (!started || !ac || !master || !air) return;
      if (state.muted) return;
      const now = ac.currentTime;

      const osc = ac.createOscillator();
      const g = ac.createGain();
      const p = ac.createStereoPanner();

      const nx = (x / Math.max(1, state.w)) * 2 - 1;
      p.pan.value = clamp(nx, -0.9, 0.9);

      const base = 140 + 480 * clamp(energy, 0, 1);
      osc.type = "sine";
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.6, now + 0.06);

      const amp = 0.02 + 0.06 * clamp(energy, 0, 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(g);
      g.connect(p);
      p.connect(air);

      osc.start(now);
      osc.stop(now + 0.2);
      osc.onended = () => {
        try {
          osc.disconnect();
          g.disconnect();
          p.disconnect();
        } catch {
          // ignore
        }
      };
    }

    return {
      ensure,
      setEnabled,
      ping,
      get started() {
        return started;
      },
    };
  })();

  function setStatus(msg) {
    statusText.textContent = msg;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);

    state.w = w;
    state.h = h;
    state.dpr = dpr;

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const lattice = (() => {
    const points = [];
    let cols = 0;
    let rows = 0;
    let spacing = 26;
    let jitter = 0.7;

    function seed() {
      points.length = 0;
      const minDim = Math.min(state.w, state.h);
      spacing = clamp(Math.floor(minDim / 28), 18, 34);
      jitter = clamp(spacing / 40, 0.45, 0.9);

      cols = Math.ceil(state.w / spacing) + 2;
      rows = Math.ceil(state.h / spacing) + 2;

      const ox = (state.w - (cols - 1) * spacing) * 0.5;
      const oy = (state.h - (rows - 1) * spacing) * 0.5;

      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x0 = ox + i * spacing + (Math.random() - 0.5) * spacing * 0.08;
          const y0 = oy + j * spacing + (Math.random() - 0.5) * spacing * 0.08;
          points.push({
            x0,
            y0,
            x: x0,
            y: y0,
            vx: 0,
            vy: 0,
            q: Math.random() * Math.PI * 2,
          });
        }
      }
      setStatus("Touch and drag. Or just watch.");
    }

    function update(dt) {
      const px = state.pointer.x;
      const py = state.pointer.y;
      const active = state.pointer.active;
      const down = state.pointer.down;

      const pull = active ? lerp(0.55, 1.45, state.pointer.strength) : 0;
      const radius = lerp(90, 260, state.pointer.strength);
      const r2 = radius * radius;

      const spring = 12.0;
      const damping = 0.86;

      for (let k = 0; k < points.length; k++) {
        const p = points[k];

        const tw = 0.5 + 0.5 * Math.sin(state.t * 0.6 + p.q);
        const jx = Math.cos(state.t * 0.9 + p.q * 1.3) * jitter * tw;
        const jy = Math.sin(state.t * 1.0 + p.q * 1.1) * jitter * tw;

        const tx = p.x0 + jx;
        const ty = p.y0 + jy;

        let fx = (tx - p.x) * spring;
        let fy = (ty - p.y) * spring;

        if (active) {
          const dx = p.x - px;
          const dy = p.y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2) {
            const d = Math.sqrt(Math.max(1e-6, d2));
            const s = (1 - d / radius);
            const push = pull * (down ? 1.2 : 0.75) * s * s;
            fx += (dx / d) * push * 260;
            fy += (dy / d) * push * 260;
          }
        }

        p.vx = (p.vx + fx * dt) * damping;
        p.vy = (p.vy + fy * dt) * damping;
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;
      }
    }

    function render() {
      ctx.fillStyle = "rgba(7, 8, 16, 0.16)";
      ctx.fillRect(0, 0, state.w, state.h);

      const px = state.pointer.x;
      const py = state.pointer.y;
      const active = state.pointer.active;
      const glow = active ? 1 : 0;

      const linkAlpha = 0.09 + 0.12 * glow;
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(155, 180, 255, ${linkAlpha})`;

      ctx.beginPath();
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const idx = j * cols + i;
          const a = points[idx];
          if (!a) continue;
          if (i + 1 < cols) {
            const b = points[idx + 1];
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          if (j + 1 < rows) {
            const c = points[idx + cols];
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(c.x, c.y);
          }
        }
      }
      ctx.stroke();

      const dotAlpha = 0.44 + 0.34 * glow;
      ctx.fillStyle = `rgba(236, 240, 255, ${dotAlpha})`;

      for (let k = 0; k < points.length; k++) {
        const p = points[k];
        const dx = p.x - px;
        const dy = p.y - py;
        const d = Math.sqrt(dx * dx + dy * dy);
        const s = active ? clamp(1.12 - d / 260, 0, 1) : 0;
        const r = 1.15 + 2.1 * s;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (active) {
        const rad = lerp(60, 140, state.pointer.strength);
        const grad = ctx.createRadialGradient(px, py, 0, px, py, rad);
        grad.addColorStop(0, "rgba(170, 195, 255, 0.18)");
        grad.addColorStop(1, "rgba(170, 195, 255, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    return { seed, update, render };
  })();

  function reset() {
    resize();
    lattice.seed();
    ctx.fillStyle = "#070810";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = clamp(e.clientX - rect.left, 0, rect.width);
    state.pointer.y = clamp(e.clientY - rect.top, 0, rect.height);
    state.pointer.active = true;
    state.pointer.strength = lerp(state.pointer.strength, 1, 0.12);
  }
  function onPointerDown(e) {
    state.pointer.down = true;
    onPointerMove(e);
    state.pointer.strength = 1;
    if (audio.started) audio.ping(state.pointer.x, state.pointer.y, 0.8);
  }
  function onPointerUp() {
    state.pointer.down = false;
  }
  function onPointerLeave() {
    state.pointer.active = false;
    state.pointer.down = false;
  }

  function toggleRun() {
    state.running = !state.running;
    setStatus(state.running ? "Running." : "Paused.");
  }
  function toggleMute() {
    state.muted = !state.muted;
    saveSettings();
    setStatus(state.muted ? "Muted." : "Unmuted.");
  }

  window.addEventListener("resize", () => reset(), { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        toggleRun();
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      } else if (e.key === "r" || e.key === "R") {
        reset();
        setStatus("Reset.");
        if (audio.started) audio.ping(state.w * 0.5, state.h * 0.5, 0.65);
      }
    },
    { passive: false }
  );

  soundBtn.addEventListener("click", () => {
    const ok = audio.ensure();
    if (!ok) {
      setStatus("Sound is not available.");
      soundBtn.disabled = true;
      return;
    }
    const isOn = soundBtn.getAttribute("data-on") === "1";
    const next = !isOn;
    soundBtn.setAttribute("data-on", next ? "1" : "0");
    const did = audio.setEnabled(next);
    if (!did) {
      setStatus("Sound is not available.");
      soundBtn.disabled = true;
      return;
    }
    soundBtn.textContent = next ? "Sound on" : "Enable sound";
    setStatus(next ? "Sound enabled. Keep it subtle." : "Sound off.");
    if (next && !state.muted) audio.ping(state.w * 0.5, state.h * 0.5, 0.55);
  });

  resetBtn.addEventListener("click", () => {
    reset();
    setStatus("Reset.");
    if (audio.started) audio.ping(state.w * 0.5, state.h * 0.5, 0.6);
  });

  // First paint
  reset();
  setStatus(state.muted ? "Muted. Press M to unmute." : "Ready.");

  let last = performance.now();
  let pingTimer = 0;

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.033);
    last = now;
    state.t += dt;

    if (state.pointer.active) {
      state.pointer.strength = lerp(state.pointer.strength, 1, 0.06);
    } else {
      state.pointer.strength = lerp(state.pointer.strength, 0, 0.06);
    }

    if (state.running) {
      lattice.update(dt);
    }
    lattice.render();

    if (audio.started && !state.muted && state.running) {
      pingTimer += dt;
      const base = state.pointer.active ? 0.14 : 0.32;
      if (pingTimer > base) {
        pingTimer = 0;
        const e = state.pointer.active ? 0.2 + 0.8 * state.pointer.strength : 0.15;
        const x = state.pointer.active ? state.pointer.x : state.w * (0.35 + 0.3 * Math.sin(state.t * 0.7));
        const y = state.pointer.active ? state.pointer.y : state.h * (0.45 + 0.2 * Math.cos(state.t * 0.6));
        audio.ping(x, y, e);
      }
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();

