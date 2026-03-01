(() => {
  "use strict";

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const hudSound = /** @type {HTMLButtonElement} */ (document.getElementById("sound"));
  const statusEl = /** @type {HTMLElement} */ (document.getElementById("status"));

  /** @param {string} msg */
  function say(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg;
  }

  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const DPR_MAX = 2;
  const TAU = Math.PI * 2;

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const trail = document.createElement("canvas");
  /** @type {CanvasRenderingContext2D} */
  const tctx = trail.getContext("2d", { alpha: true, desynchronized: true });
  if (!tctx) return;

  let W = 1;
  let H = 1;
  let dpr = 1;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function linstep(a, b, x) {
    return clamp((x - a) / (b - a), 0, 1);
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // Simple curl-ish noise derived from hash gradients. Fast and stable.
  function curlNoise(x, y, t) {
    const s = 0.0022;
    const xt = x * s + t * 0.06;
    const yt = y * s - t * 0.05;
    const i = Math.floor(xt);
    const j = Math.floor(yt);
    const fx = xt - i;
    const fy = yt - j;

    const a = hash2(i, j);
    const b = hash2(i + 1, j);
    const c = hash2(i, j + 1);
    const d = hash2(i + 1, j + 1);

    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const n0 = a * (1 - ux) + b * ux;
    const n1 = c * (1 - ux) + d * ux;
    const n = n0 * (1 - uy) + n1 * uy;

    // Finite differences on a potential field to get a pseudo curl
    const eps = 0.001;
    const n_dx = hash2(i + (fx + eps >= 1 ? 1 : 0), j);
    const n_dy = hash2(i, j + (fy + eps >= 1 ? 1 : 0));
    const gx = (n_dx - a) * 0.9;
    const gy = (n_dy - a) * 0.9;
    const vx = -gy;
    const vy = gx;

    const amp = 0.9 + 1.2 * n;
    return { vx: vx * amp, vy: vy * amp };
  }

  function hexPattern() {
    const tile = document.createElement("canvas");
    const tw = 180;
    const th = 156;
    tile.width = tw;
    tile.height = th;
    const g = tile.getContext("2d");
    if (!g) return null;
    g.clearRect(0, 0, tw, th);
    g.lineWidth = 1;
    g.strokeStyle = "rgba(255,255,255,0.06)";

    const r = 18;
    const dx = r * Math.sqrt(3);
    const dy = r * 1.5;

    function hex(cx, cy) {
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + Math.PI / 6;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
    }

    for (let row = -1; row < Math.ceil(th / dy) + 2; row++) {
      for (let col = -1; col < Math.ceil(tw / dx) + 2; col++) {
        const x = col * dx + ((row & 1) ? dx / 2 : 0);
        const y = row * dy;
        hex(x, y);
      }
    }

    // a few brighter seams to break uniformity
    g.strokeStyle = "rgba(120,170,255,0.05)";
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.25) * (tw / 4);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, th);
      g.stroke();
    }

    return ctx.createPattern(tile, "repeat");
  }

  let pattern = null;

  /** @type {{x:number,y:number,spin:number,strength:number,age:number}[]} */
  let pulses = [];

  function resetPulses() {
    pulses = [];
  }

  function addPulse(x, y, spin, strength) {
    pulses.push({ x, y, spin, strength, age: 0 });
    if (pulses.length > 9) pulses.shift();
  }

  /** @type {{x:number,y:number,vx:number,vy:number,h:number}[]} */
  let particles = [];

  function reseedParticles() {
    const count = prefersReducedMotion ? 2200 : 7000;
    particles = new Array(count);
    for (let i = 0; i < count; i++) {
      particles[i] = {
        x: Math.random() * W,
        y: Math.random() * H,
        vx: 0,
        vy: 0,
        h: Math.random(),
      };
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextDpr = clamp(window.devicePixelRatio || 1, 1, DPR_MAX);
    const nextW = Math.max(1, Math.floor(rect.width * nextDpr));
    const nextH = Math.max(1, Math.floor(rect.height * nextDpr));

    dpr = nextDpr;
    W = nextW;
    H = nextH;

    canvas.width = W;
    canvas.height = H;
    trail.width = W;
    trail.height = H;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.setTransform(1, 0, 0, 1, 0, 0);

    pattern = hexPattern();
    reseedParticles();
    clearTrails();
  }

  function clearTrails() {
    tctx.globalCompositeOperation = "source-over";
    tctx.fillStyle = "#07080b";
    tctx.globalAlpha = 1;
    tctx.fillRect(0, 0, W, H);
  }

  // Input
  let pointerDown = false;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let vx = 0;
  let vy = 0;
  let downAt = 0;
  let downX = 0;
  let downY = 0;

  function normEventPos(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * dpr;
    const y = (ev.clientY - r.top) * dpr;
    return { x: clamp(x, 0, W), y: clamp(y, 0, H) };
  }

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      pointerDown = true;
      dragging = false;
      const p = normEventPos(ev);
      lastX = p.x;
      lastY = p.y;
      downX = p.x;
      downY = p.y;
      downAt = performance.now();
      vx = 0;
      vy = 0;
      canvas.setPointerCapture(ev.pointerId);
      say("Stirring.");
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      if (!pointerDown) return;
      const p = normEventPos(ev);
      const dx = p.x - lastX;
      const dy = p.y - lastY;
      if (dx * dx + dy * dy > 4 * dpr * dpr) dragging = true;
      vx = dx;
      vy = dy;
      lastX = p.x;
      lastY = p.y;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerup",
    (ev) => {
      if (!pointerDown) return;
      pointerDown = false;
      const p = normEventPos(ev);
      const dt = performance.now() - downAt;
      const dx = p.x - downX;
      const dy = p.y - downY;
      const moved = Math.hypot(dx, dy);
      const isTap = !dragging && moved < 10 * dpr && dt < 350;

      if (isTap) {
        const spin = Math.random() < 0.5 ? -1 : 1;
        const strength = (0.7 + Math.random() * 1.5) * (prefersReducedMotion ? 0.7 : 1);
        addPulse(p.x, p.y, spin, strength);
        say("Pulse placed.");
        if (audio.on) audio.ping(p.x / W, p.y / H, pulses.length);
      } else {
        say("Stir released.");
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointercancel",
    () => {
      pointerDown = false;
      dragging = false;
    },
    { passive: true },
  );

  // Audio
  const audio = (() => {
    /** @type {AudioContext|null} */
    let ac = null;
    /** @type {GainNode|null} */
    let master = null;
    /** @type {BiquadFilterNode|null} */
    let lp = null;
    /** @type {DelayNode|null} */
    let delay = null;
    /** @type {GainNode|null} */
    let fb = null;
    /** @type {OscillatorNode|null} */
    let droneA = null;
    /** @type {OscillatorNode|null} */
    let droneB = null;
    /** @type {OscillatorNode|null} */
    let droneC = null;
    /** @type {GainNode|null} */
    let droneGain = null;
    let on = false;

    function ensure() {
      if (ac) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = 0.0001;

      lp = ac.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 900;
      lp.Q.value = 0.7;

      delay = ac.createDelay(0.6);
      delay.delayTime.value = 0.26;
      fb = ac.createGain();
      fb.gain.value = 0.33;

      delay.connect(fb);
      fb.connect(delay);

      droneGain = ac.createGain();
      droneGain.gain.value = 0.12;

      master.connect(lp);
      lp.connect(ac.destination);
      master.connect(delay);
      delay.connect(lp);

      const mkDrone = (freq) => {
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.value = freq;
        const g = ac.createGain();
        g.gain.value = 0.0;
        o.connect(g);
        g.connect(droneGain);
        o.start();
        return { o, g };
      };

      const a = mkDrone(110);
      const b = mkDrone(165);
      const c = mkDrone(220);
      droneA = a.o;
      droneB = b.o;
      droneC = c.o;

      droneGain.connect(master);

      // Smooth in
      const now = ac.currentTime;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.20, now + 0.18);
      a.g.gain.setValueAtTime(0.0001, now);
      b.g.gain.setValueAtTime(0.0001, now);
      c.g.gain.setValueAtTime(0.0001, now);
      a.g.gain.exponentialRampToValueAtTime(0.20, now + 0.35);
      b.g.gain.exponentialRampToValueAtTime(0.12, now + 0.35);
      c.g.gain.exponentialRampToValueAtTime(0.09, now + 0.35);
    }

    function setOn(next) {
      if (next === on) return;
      on = next;
      if (on) {
        ensure();
        if (!ac || !master) {
          on = false;
          return;
        }
        ac.resume().catch(() => {});
        hudSound.setAttribute("aria-pressed", "true");
        hudSound.textContent = "sound on";
        say("Sound on.");
      } else {
        hudSound.setAttribute("aria-pressed", "false");
        hudSound.textContent = "sound off";
        say("Sound off.");
        if (master && ac) {
          const now = ac.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
          master.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        }
      }
    }

    function modFromField(speed, pulseCount) {
      if (!on || !ac || !lp || !droneA || !droneB || !droneC) return;
      const now = ac.currentTime;
      const s = clamp(speed, 0, 1);
      const pc = clamp(pulseCount / 9, 0, 1);
      const base = 90 + 200 * s + 140 * pc;
      lp.frequency.setTargetAtTime(base + 180 * Math.sin(now * 0.2), now, 0.09);
      const det = 0.2 + 0.9 * pc;
      droneA.detune.setTargetAtTime(-6 * det, now, 0.12);
      droneB.detune.setTargetAtTime(4 * det, now, 0.12);
      droneC.detune.setTargetAtTime(9 * det, now, 0.12);
    }

    function ping(nx, ny, idx) {
      if (!on || !ac || !master) return;
      const now = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      const f = 260 + 220 * nx + 160 * Math.sin(ny * TAU);
      o.type = "triangle";
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * (1.8 + 0.08 * idx), now + 0.22);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 0.38);
    }

    return {
      get on() {
        return on;
      },
      setOn,
      modFromField,
      ping,
    };
  })();

  hudSound?.addEventListener("click", () => audio.setOn(!audio.on));

  // Keyboard
  let paused = false;
  window.addEventListener("keydown", (ev) => {
    if (ev.key === " " || ev.code === "Space") {
      paused = !paused;
      say(paused ? "Paused." : "Resumed.");
      ev.preventDefault();
      return;
    }
    const k = ev.key.toLowerCase();
    if (k === "m") audio.setOn(!audio.on);
    if (k === "r") {
      resetPulses();
      reseedParticles();
      clearTrails();
      say("Reset.");
    }
  });

  // Simulation
  let lastT = performance.now();
  let t = 0;

  function step(now) {
    const dtMs = clamp(now - lastT, 0, 48);
    lastT = now;
    if (!paused) t += dtMs * 0.001;

    // Fade trails
    tctx.globalCompositeOperation = "source-over";
    tctx.globalAlpha = prefersReducedMotion ? 0.11 : 0.075;
    tctx.fillStyle = "#07080b";
    tctx.fillRect(0, 0, W, H);
    tctx.globalAlpha = 1;

    // Age pulses and softly drift them
    for (const p of pulses) {
      if (!paused) p.age += dtMs * 0.001;
      const n = curlNoise(p.x, p.y, t * 0.8);
      p.x = (p.x + n.vx * 0.75) % W;
      p.y = (p.y + n.vy * 0.75) % H;
      if (p.x < 0) p.x += W;
      if (p.y < 0) p.y += H;
    }

    let avgSpeed = 0;

    // Advect particles
    tctx.lineWidth = prefersReducedMotion ? 1.2 : 1.0;
    tctx.lineCap = "round";
    tctx.lineJoin = "round";

    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      const ox = a.x;
      const oy = a.y;

      let fx = 0;
      let fy = 0;

      const n = curlNoise(a.x, a.y, t);
      fx += n.vx * 18;
      fy += n.vy * 18;

      // Vortex pulses
      for (let j = 0; j < pulses.length; j++) {
        const p = pulses[j];
        let dx = a.x - p.x;
        let dy = a.y - p.y;
        // torus distance
        if (dx > W * 0.5) dx -= W;
        if (dx < -W * 0.5) dx += W;
        if (dy > H * 0.5) dy -= H;
        if (dy < -H * 0.5) dy += H;

        const r2 = dx * dx + dy * dy + 90;
        const inv = 1 / r2;
        const fade = 0.55 + 0.45 * Math.cos(clamp(p.age, 0, 2) * 0.9);
        const s = p.strength * fade;

        // swirl plus slight sink/source
        fx += (-dy * inv) * (p.spin * 620 * s);
        fy += (dx * inv) * (p.spin * 620 * s);
        fx += (-dx * inv) * (120 * s);
        fy += (-dy * inv) * (120 * s);
      }

      // Pointer stir
      if (pointerDown) {
        let dx = a.x - lastX;
        let dy = a.y - lastY;
        const r2 = dx * dx + dy * dy + 80;
        const k = 1 / r2;
        const s = 14000 * k;
        fx += vx * s;
        fy += vy * s;
      }

      const ax = fx * 0.0009;
      const ay = fy * 0.0009;

      if (!paused) {
        a.vx = a.vx * 0.90 + ax * dtMs;
        a.vy = a.vy * 0.90 + ay * dtMs;
        const sp = Math.hypot(a.vx, a.vy);
        const maxSp = 1.35 * (prefersReducedMotion ? 0.75 : 1);
        if (sp > maxSp) {
          a.vx = (a.vx / sp) * maxSp;
          a.vy = (a.vy / sp) * maxSp;
        }
        a.x += a.vx * dtMs;
        a.y += a.vy * dtMs;
      }

      if (a.x < 0) a.x += W;
      if (a.x >= W) a.x -= W;
      if (a.y < 0) a.y += H;
      if (a.y >= H) a.y -= H;

      const speed = Math.hypot(a.vx, a.vy);
      avgSpeed += speed;

      const hue = (210 + 120 * a.h + 35 * Math.sin(t * 0.7 + a.h * TAU)) % 360;
      const lum = 52 + 16 * linstep(0, 1, speed * 0.9);
      const alp = prefersReducedMotion ? 0.14 : 0.08;
      tctx.strokeStyle = `hsla(${hue}, 78%, ${lum}%, ${alp})`;
      tctx.beginPath();
      tctx.moveTo(ox, oy);
      tctx.lineTo(a.x, a.y);
      tctx.stroke();
    }

    avgSpeed /= Math.max(1, particles.length);
    audio.modFromField(clamp(avgSpeed * 1.25, 0, 1), pulses.length);

    // Composite to screen
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#07080b";
    ctx.fillRect(0, 0, W, H);

    // Hex pattern underlay
    if (pattern) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // Trails
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(trail, 0, 0);

    // Pulse glows
    ctx.globalCompositeOperation = "lighter";
    for (const p of pulses) {
      const r = 18 + 28 * (0.5 + 0.5 * Math.sin(p.age * 1.4));
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
      const h = p.spin > 0 ? 210 : 300;
      g.addColorStop(0, `rgba(180,220,255,0.18)`);
      g.addColorStop(0.28, `hsla(${h},85%,65%,0.10)`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3.2, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // A tiny footer hint, only on large screens
    if (!prefersReducedMotion && W > 900 * dpr) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#e8e6e3";
      ctx.font = `${12 * dpr}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
      ctx.fillText("Hexfield", 14 * dpr, H - 14 * dpr);
      ctx.globalAlpha = 1;
    }

    requestAnimationFrame(step);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(document.body);
  resize();

  // A couple of starter pulses so it feels alive.
  addPulse(W * 0.33, H * 0.46, 1, 1.1);
  addPulse(W * 0.67, H * 0.54, -1, 0.95);
  say("Ready. Tap or click to place a pulse.");

  requestAnimationFrame(step);
})();

