(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = Math.hypot;

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const ui = {
    reset: document.getElementById("reset"),
    toggleTrails: document.getElementById("toggleTrails"),
    toggleSound: document.getElementById("toggleSound"),
    density: document.getElementById("density"),
  };

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let w = 0;
  let h = 0;
  let dpr = 1;

  let trails = !prefersReducedMotion;
  let running = true;

  let tNow = performance.now();
  let tLast = tNow;
  let time = 0;

  const field = {
    n: 0,
    x: new Float32Array(0),
    y: new Float32Array(0),
    vx: new Float32Array(0),
    vy: new Float32Array(0),
    hue: new Float32Array(0),
  };

  const beacons = [];
  const pointer = {
    x: 0,
    y: 0,
    down: false,
    dragging: false,
    dragIndex: -1,
    dragDx: 0,
    dragDy: 0,
  };

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.oscA = null;
      this.oscB = null;
      this.on = false;
      this.lastPing = 0;
    }

    async enable() {
      if (this.on) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;

      try {
        this.ctx = new AC();
        await this.ctx.resume();
      } catch {
        this.ctx = null;
        return false;
      }

      const master = this.ctx.createGain();
      master.gain.value = 0.02;
      master.connect(this.ctx.destination);

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const gA = this.ctx.createGain();
      const gB = this.ctx.createGain();

      oscA.type = "sine";
      oscB.type = "triangle";
      oscA.frequency.value = 140;
      oscB.frequency.value = 210;
      gA.gain.value = 0.0;
      gB.gain.value = 0.0;

      oscA.connect(gA);
      oscB.connect(gB);
      gA.connect(master);
      gB.connect(master);

      oscA.start();
      oscB.start();

      this.master = master;
      this.oscA = { osc: oscA, gain: gA };
      this.oscB = { osc: oscB, gain: gB };
      this.on = true;
      return true;
    }

    disable() {
      if (!this.on) return;
      this.on = false;
      try {
        if (this.oscA) this.oscA.osc.stop();
        if (this.oscB) this.oscB.osc.stop();
      } catch {}
      try {
        if (this.ctx) this.ctx.close();
      } catch {}
      this.ctx = null;
      this.master = null;
      this.oscA = null;
      this.oscB = null;
    }

    ping(strength = 1) {
      if (!this.on || !this.ctx || !this.oscA || !this.oscB) return;
      const now = this.ctx.currentTime;
      if (now - this.lastPing < 0.03) return;
      this.lastPing = now;

      const s = clamp(strength, 0.1, 2.0);
      const base = 120 + 40 * s;
      const detune = 1 + (Math.random() - 0.5) * 0.02;

      this.oscA.osc.frequency.setTargetAtTime(base * detune, now, 0.01);
      this.oscB.osc.frequency.setTargetAtTime(base * 1.5 * detune, now, 0.01);

      const a = this.oscA.gain.gain;
      const b = this.oscB.gain.gain;
      a.cancelScheduledValues(now);
      b.cancelScheduledValues(now);
      a.setValueAtTime(0.0, now);
      b.setValueAtTime(0.0, now);
      a.linearRampToValueAtTime(0.055 * s, now + 0.01);
      b.linearRampToValueAtTime(0.03 * s, now + 0.012);
      a.exponentialRampToValueAtTime(0.0006, now + 0.22);
      b.exponentialRampToValueAtTime(0.0006, now + 0.18);
    }

    tick(beaconCount, motion) {
      if (!this.on || !this.master || !this.ctx) return;
      const target = beaconCount > 0 ? 0.02 : 0.0;
      const motionGain = clamp(motion * 0.000012, 0.0, 1.0);
      const g = target * (0.55 + 0.45 * motionGain);
      this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
    }
  }

  const audio = new AudioEngine();

  function setButtonState(btn, on, labelOn, labelOff) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? labelOn : labelOff;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    rebuildParticles();
  }

  function densityValue() {
    const raw = Number(ui.density?.value ?? 60);
    return clamp(raw, 0, 100) / 100;
  }

  function targetParticleCount() {
    const d = densityValue();
    const area = w * h;
    const base = (area / 560) * (0.12 + 0.88 * d);
    const reduced = prefersReducedMotion ? 0.55 : 1.0;
    return Math.floor(clamp(base * reduced, 500, 12000));
  }

  function rebuildParticles() {
    const n = targetParticleCount();
    field.n = n;
    field.x = new Float32Array(n);
    field.y = new Float32Array(n);
    field.vx = new Float32Array(n);
    field.vy = new Float32Array(n);
    field.hue = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      field.x[i] = Math.random() * w;
      field.y[i] = Math.random() * h;
      const a = Math.random() * Math.PI * 2;
      const s = 0.08 + Math.random() * 0.35;
      field.vx[i] = Math.cos(a) * s;
      field.vy[i] = Math.sin(a) * s;
      field.hue[i] = 195 + 90 * Math.random();
    }
  }

  function addBeacon(x, y, opts = {}) {
    const strength = opts.strength ?? (0.9 + Math.random() * 1.6);
    const spin = opts.spin ?? ((Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.5));
    const b = {
      x,
      y,
      strength,
      spin,
      seed: Math.random() * 999,
      born: time,
      pulse: 0,
    };
    beacons.push(b);
    audio.ping(0.7 + strength * 0.25);
    return b;
  }

  function resetScene() {
    beacons.length = 0;
    const pad = Math.min(w, h) * 0.16;
    addBeacon(w * 0.36, h * 0.5, { strength: 1.5, spin: 1.35 });
    addBeacon(w * 0.66, h * 0.42, { strength: 1.15, spin: -1.2 });
    if (w > 800) addBeacon(w * 0.55, h * 0.73, { strength: 1.0, spin: 0.8 });
    for (const b of beacons) {
      b.x = clamp(b.x, pad, w - pad);
      b.y = clamp(b.y, pad, h - pad);
    }
    rebuildParticles();
  }

  function beaconHitIndex(px, py) {
    const r = 18;
    const r2 = r * r;
    for (let i = beacons.length - 1; i >= 0; i--) {
      const dx = px - beacons[i].x;
      const dy = py - beacons[i].y;
      if (dx * dx + dy * dy <= r2) return i;
    }
    return -1;
  }

  function sprinkle(px, py) {
    const ang0 = Math.random() * Math.PI * 2;
    const rad = 38 + Math.random() * 26;
    for (let k = 0; k < 3; k++) {
      const a = ang0 + (k / 3) * Math.PI * 2;
      addBeacon(
        clamp(px + Math.cos(a) * rad, 20, w - 20),
        clamp(py + Math.sin(a) * rad, 20, h - 20),
      );
    }
  }

  function curl(x, y, t) {
    const s1 = Math.sin(x * 0.007 + t * 0.55);
    const s2 = Math.sin(y * 0.006 - t * 0.48);
    const c1 = Math.cos((x + y) * 0.004 + t * 0.35);
    const c2 = Math.cos((x - y) * 0.005 - t * 0.41);
    const vx = s1 + 0.6 * c1 - 0.7 * s2;
    const vy = s2 + 0.6 * c2 + 0.7 * s1;
    return [vx, vy];
  }

  function step(dt) {
    const n = field.n;
    const x = field.x;
    const y = field.y;
    const vx = field.vx;
    const vy = field.vy;

    const drag = 0.985;
    const maxV = 2.4;
    const invD = 1 / Math.max(1, Math.min(w, h));
    const t = time;

    let motion = 0;

    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const age = t - b.born;
      b.pulse = 0.6 + 0.4 * Math.sin(age * 2.2);
    }

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;

      const cx = x[i];
      const cy = y[i];

      const [cvx, cvy] = curl(cx, cy, t * 0.3);
      fx += cvx * 0.22;
      fy += cvy * 0.22;

      for (let j = 0; j < beacons.length; j++) {
        const b = beacons[j];
        const dx = b.x - cx;
        const dy = b.y - cy;
        const r = hypot(dx, dy) + 10;
        const inv = 1 / r;
        const pull = b.strength * inv;

        fx += dx * pull * 0.015;
        fy += dy * pull * 0.015;

        const tx = -dy * inv;
        const ty = dx * inv;
        const swirl = b.spin * (0.65 + 0.35 * Math.sin(t * 0.7 + b.seed));
        fx += tx * swirl * 0.12;
        fy += ty * swirl * 0.12;

        const pulse = (0.5 + 0.5 * Math.sin(t * 2.1 + b.seed)) * 0.06;
        fx += dx * pulse * inv;
        fy += dy * pulse * inv;
      }

      vx[i] = (vx[i] + fx * dt) * drag;
      vy[i] = (vy[i] + fy * dt) * drag;

      const sp = hypot(vx[i], vy[i]);
      if (sp > maxV) {
        const s = maxV / sp;
        vx[i] *= s;
        vy[i] *= s;
      }

      const px = cx + vx[i] * dt * 60;
      const py = cy + vy[i] * dt * 60;

      x[i] = px < 0 ? px + w : px >= w ? px - w : px;
      y[i] = py < 0 ? py + h : py >= h ? py - h : py;

      motion += sp;
    }

    audio.tick(beacons.length, motion / Math.max(1, n));

    if (beacons.length > 0) {
      const mid = beacons[Math.floor((Math.sin(t * 0.23) * 0.5 + 0.5) * beacons.length)];
      const pingChance = clamp(0.0014 + 0.002 * invD * Math.min(w, h), 0.001, 0.003);
      if (Math.random() < pingChance * dt * 60) audio.ping(0.8 + mid.strength * 0.1);
    }
  }

  function draw() {
    const n = field.n;
    const x = field.x;
    const y = field.y;
    const vx = field.vx;
    const vy = field.vy;
    const hue = field.hue;

    if (trails) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(7, 10, 18, 0.10)";
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1.0;

    const alpha = trails ? 0.28 : 0.42;
    const stride = Math.max(1, Math.floor(n / 5200));

    for (let pass = 0; pass < 2; pass++) {
      const a = alpha * (pass === 0 ? 1.0 : 0.55);
      ctx.beginPath();
      for (let i = pass; i < n; i += stride * 2) {
        const px = x[i];
        const py = y[i];
        const dx = vx[i] * 6.5;
        const dy = vy[i] * 6.5;
        ctx.moveTo(px - dx, py - dy);
        ctx.lineTo(px, py);
      }
      const h0 = 200 + 30 * Math.sin(time * 0.2 + pass);
      ctx.strokeStyle = `hsla(${h0}, 92%, 68%, ${a})`;
      ctx.stroke();
    }

    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? 1.8 : 0.9;
      ctx.beginPath();
      for (let i = k; i < n; i += stride * 6) {
        ctx.moveTo(x[i], y[i]);
        ctx.arc(x[i], y[i], 0.55 * s, 0, Math.PI * 2);
      }
      ctx.fillStyle = `rgba(154, 215, 255, ${k === 0 ? 0.12 : 0.08})`;
      ctx.fill();
    }

    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const age = time - b.born;
      const ring = 10 + 12 * (0.5 + 0.5 * Math.sin(age * 1.7 + b.seed));
      const glow = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(age * 2.2));
      const core = 4.6;

      ctx.beginPath();
      ctx.arc(b.x, b.y, core, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * glow})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(b.x, b.y, ring, 0, Math.PI * 2);
      ctx.lineWidth = 1.1;
      const h1 = 190 + 50 * Math.sin(b.seed);
      ctx.strokeStyle = `hsla(${h1}, 95%, 70%, ${0.35 * glow})`;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(b.x, b.y, ring * 1.7, 0, Math.PI * 2);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `hsla(${h1 + 35}, 95%, 70%, ${0.11 * glow})`;
      ctx.stroke();
    }

    if (pointer.dragging && pointer.dragIndex >= 0) {
      const b = beacons[pointer.dragIndex];
      if (b) {
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.arc(b.x, b.y, 20, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(236, 242, 255, 0.35)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }

  function loop() {
    if (!running) return;
    tNow = performance.now();
    const dt = clamp((tNow - tLast) / 1000, 0.001, 0.033);
    tLast = tNow;
    time += dt;

    step(dt);
    draw();

    requestAnimationFrame(loop);
  }

  function start() {
    setButtonState(ui.toggleTrails, trails, "Trails: on", "Trails: off");
    setButtonState(ui.toggleSound, false, "Sound: on", "Sound: off");
    if (prefersReducedMotion) {
      ui.density.value = String(Math.min(45, Number(ui.density.value)));
    }
    resize();
    resetScene();
    tLast = performance.now();
    requestAnimationFrame(loop);
  }

  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (w / Math.max(1, rect.width));
    const y = (e.clientY - rect.top) * (h / Math.max(1, rect.height));
    return { x: clamp(x, 0, w), y: clamp(y, 0, h) };
  }

  function onPointerDown(e) {
    const p = toLocal(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;

    const hit = beaconHitIndex(p.x, p.y);
    if (hit >= 0) {
      if (e.shiftKey) {
        beacons.splice(hit, 1);
        audio.ping(0.55);
        return;
      }
      pointer.dragging = true;
      pointer.dragIndex = hit;
      pointer.dragDx = beacons[hit].x - p.x;
      pointer.dragDy = beacons[hit].y - p.y;
      return;
    }

    addBeacon(p.x, p.y);
  }

  function onPointerMove(e) {
    const p = toLocal(e);
    pointer.x = p.x;
    pointer.y = p.y;
    if (!pointer.down) return;
    if (!pointer.dragging) return;
    const i = pointer.dragIndex;
    const b = beacons[i];
    if (!b) return;
    b.x = clamp(p.x + pointer.dragDx, 0, w);
    b.y = clamp(p.y + pointer.dragDy, 0, h);
  }

  function onPointerUp() {
    pointer.down = false;
    pointer.dragging = false;
    pointer.dragIndex = -1;
  }

  function onDoubleClick(e) {
    const p = toLocal(e);
    sprinkle(p.x, p.y);
  }

  ui.reset?.addEventListener("click", () => resetScene());

  ui.toggleTrails?.addEventListener("click", () => {
    trails = !trails;
    setButtonState(ui.toggleTrails, trails, "Trails: on", "Trails: off");
  });

  ui.toggleSound?.addEventListener("click", async () => {
    if (!audio.on) {
      const ok = await audio.enable();
      setButtonState(ui.toggleSound, ok, "Sound: on", "Sound: off");
      if (ok) audio.ping(1.1);
    } else {
      audio.disable();
      setButtonState(ui.toggleSound, false, "Sound: on", "Sound: off");
    }
  });

  ui.density?.addEventListener("input", () => rebuildParticles());

  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("dblclick", onDoubleClick, { passive: true });

  window.addEventListener("resize", () => resize(), { passive: true });

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        running = false;
      } else {
        if (!running) {
          running = true;
          tLast = performance.now();
          requestAnimationFrame(loop);
        }
      }
    },
    { passive: true },
  );

  start();
})();

