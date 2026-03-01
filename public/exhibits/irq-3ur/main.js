(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement|null} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const qEl = $("q");
  const dEl = $("d");
  const audioBtn = /** @type {HTMLButtonElement} */ ($("audio"));
  const modeBtn = /** @type {HTMLButtonElement} */ ($("mode"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("reset"));
  const rateEl = /** @type {HTMLInputElement} */ ($("rate"));
  const rateValEl = $("rateVal");

  if (!canvas || !qEl || !dEl || !audioBtn || !modeBtn || !resetBtn || !rateEl || !rateValEl) {
    return;
  }

  /** @param {number} n @param {number} a @param {number} b */
  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function dprSafe() {
    return clamp(window.devicePixelRatio || 1, 1, 2);
  }

  function resizeCanvas() {
    const dpr = dprSafe();
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width * dpr));
    const h = Math.max(1, Math.floor(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w: w / dpr, h: h / dpr, dpr };
  }

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const palette = [
    { rgb: [108, 231, 255], freq: 262 }, // blue
    { rgb: [168, 139, 255], freq: 330 }, // violet
    { rgb: [65, 242, 181], freq: 196 }, // green
  ];

  /** @type {"calm" | "busy"} */
  let mode = "calm";
  /** @type {0 | 1 | 2} */
  let kind = 0;

  /** @type {{x:number,y:number}} */
  let pointer = { x: 0.5, y: 0.5 };

  /** @type {Array<{x:number,y:number,kind:0|1|2,strength:number}>} */
  let queue = [];
  let head = 0;
  let done = 0;
  let procAcc = 0;

  /** @type {Array<{x:number,y:number,age:number,amp:number,kind:0|1|2,phase:number}>} */
  let waves = [];

  /** @type {Array<{x:number,y:number,px:number,py:number,vx:number,vy:number,seed:number}>} */
  let particles = [];

  function qLen() {
    return queue.length - head;
  }

  function compactQueueIfNeeded() {
    if (head < 2048) return;
    queue = queue.slice(head);
    head = 0;
  }

  /** @param {number} x @param {number} y */
  function enqueueAt(x, y, strength) {
    const s = clamp(strength, 0.1, 1.25);
    queue.push({ x, y, kind, strength: s });
  }

  /** @param {number} x @param {number} y */
  function spawnWave(x, y, k, amp) {
    waves.push({
      x,
      y,
      age: 0,
      amp,
      kind: k,
      phase: Math.random() * Math.PI * 2,
    });
    if (waves.length > 18) waves.shift();
  }

  function resetAll() {
    queue = [];
    head = 0;
    done = 0;
    procAcc = 0;
    waves = [];
    initParticles();
    paintOnce(true);
    syncHud();
  }

  function initParticles() {
    const { w, h } = resizeCanvas();
    const n = Math.floor(clamp((w * h) / 900, 900, 1700));
    particles = new Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      particles[i] = {
        x,
        y,
        px: x,
        py: y,
        vx: 0,
        vy: 0,
        seed: Math.random(),
      };
    }
  }

  function syncHud() {
    qEl.textContent = String(qLen());
    dEl.textContent = String(done);
  }

  function setMode(next) {
    mode = next;
    modeBtn.setAttribute("aria-pressed", mode === "busy" ? "true" : "false");
    modeBtn.textContent = `mode: ${mode}`;
  }

  function rateValue() {
    const base = clamp(Number(rateEl.value || 18), 2, 60);
    return mode === "busy" ? Math.round(base * 1.6) : base;
  }

  function syncRateLabel() {
    const v = rateValue();
    rateValEl.textContent = String(v);
  }

  const audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;
    /** @type {BiquadFilterNode | null} */
    let filter = null;
    let enabled = false;

    function ensure() {
      if (ac && master && filter) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      master = ac.createGain();
      filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1800;
      filter.Q.value = 0.7;
      master.gain.value = 0.0001;
      filter.connect(master);
      master.connect(ac.destination);
      return true;
    }

    async function setEnabled(on) {
      if (on) {
        if (!ensure()) {
          enabled = false;
          audioBtn.textContent = "audio unavailable";
          audioBtn.disabled = true;
          return;
        }
        enabled = true;
        audioBtn.textContent = "audio on";
        try {
          await ac.resume();
        } catch {
          // ignore
        }
        const t = ac.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(0.12, t + 0.06);
      } else {
        enabled = false;
        audioBtn.textContent = "audio off";
        if (ac && master) {
          const t = ac.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(master.gain.value, t);
          master.gain.linearRampToValueAtTime(0.0001, t + 0.08);
        }
      }
    }

    /** @param {0|1|2} k @param {number} strength */
    function blip(k, strength) {
      if (!enabled || !ac || !master || !filter) return;
      const f0 = palette[k].freq;
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = k === 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * (mode === "busy" ? 2.2 : 1.8), t + 0.06);

      const a = clamp(strength, 0.1, 1.25);
      const g0 = 0.02 + 0.05 * a;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(g0, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.10 + 0.06 * a);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(t);
      osc.stop(t + 0.20 + 0.08 * a);
    }

    return { setEnabled, blip, get enabled() { return enabled; } };
  })();

  /** @param {number} x @param {number} y @param {0|1|2} k @param {number} strength */
  function processEvent(x, y, k, strength) {
    done++;
    spawnWave(x, y, k, 0.9 * strength);
    audio.blip(k, strength);
  }

  function paintOnce(clear) {
    const { w, h, dpr } = resizeCanvas();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = clear ? "rgba(6,8,18,1)" : "rgba(6,8,18,0.12)";
    ctx.fillRect(0, 0, w, h);
  }

  function drawQueueBar(w, h) {
    const n = Math.min(80, qLen());
    if (n <= 0) return;
    const barH = 10;
    const pad = 10;
    const y = h - pad - barH;
    const x0 = pad;
    const x1 = Math.max(x0 + 1, w - pad);
    const step = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const ev = queue[head + i];
      if (!ev) break;
      const c = palette[ev.kind].rgb;
      const a = 0.12 + 0.28 * clamp(ev.strength, 0.1, 1.25);
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
      ctx.fillRect(x0 + i * step, y, Math.max(1, step - 1), barH);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 0.5, y - 0.5, x1 - x0 + 1, barH + 1);
  }

  function step(dt) {
    const { w, h, dpr } = resizeCanvas();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const fade = mode === "busy" ? 0.10 : 0.14;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(6,8,18,${fade})`;
    ctx.fillRect(0, 0, w, h);

    // waves
    for (let i = waves.length - 1; i >= 0; i--) {
      const wave = waves[i];
      wave.age += dt;
      if (wave.age > 3.8) {
        waves.splice(i, 1);
        continue;
      }
      const c = palette[wave.kind].rgb;
      const t = wave.age;
      const r = (mode === "busy" ? 520 : 420) * t;
      const a = 0.18 * Math.exp(-t * 1.1) * clamp(wave.amp, 0.1, 1.4);

      ctx.save();
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // particles
    const cx = w * 0.5;
    const cy = h * 0.5;
    const base = mode === "busy" ? 0.92 : 0.62;
    const damp = mode === "busy" ? 0.92 : 0.94;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      const dx0 = p.x - cx;
      const dy0 = p.y - cy;
      const d0 = Math.hypot(dx0, dy0) + 1e-6;
      let fx = (-dy0 / d0) * base;
      let fy = (dx0 / d0) * base;

      for (let j = 0; j < waves.length; j++) {
        const wv = waves[j];
        const dx = p.x - wv.x;
        const dy = p.y - wv.y;
        const r = Math.hypot(dx, dy) + 1e-6;
        const age = wv.age;
        const speed = mode === "busy" ? 520 : 420;
        const phase = (r - speed * age) * 0.020 + wv.phase;
        const ring = Math.sin(phase);
        const fall = Math.exp(-age * 1.15) / (1 + r * 0.010);
        const mag = wv.amp * fall * ring * 2.2;

        const rx = dx / r;
        const ry = dy / r;
        const tx = -ry;
        const ty = rx;
        const twist = wv.kind === 1 ? 1.25 : wv.kind === 2 ? 0.85 : 1.05;

        fx += (rx * mag * 0.75 + tx * mag * 0.55) * twist;
        fy += (ry * mag * 0.75 + ty * mag * 0.55) * twist;
      }

      const jitter = (p.seed - 0.5) * (mode === "busy" ? 0.35 : 0.22);
      fx += jitter;
      fy -= jitter;

      p.vx = (p.vx + fx * dt * 22) * damp;
      p.vy = (p.vy + fy * dt * 22) * damp;

      p.px = p.x;
      p.py = p.y;
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -20) p.x += w + 40;
      if (p.x > w + 20) p.x -= w + 40;
      if (p.y < -20) p.y += h + 40;
      if (p.y > h + 20) p.y -= h + 40;

      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.stroke();
    ctx.restore();

    drawQueueBar(w, h);
    syncHud();
  }

  let lastT = performance.now();
  function frame(t) {
    const dt = clamp((t - lastT) / 1000, 0, 0.045);
    lastT = t;

    // process queue
    const rate = rateValue();
    procAcc += dt * rate;
    let loops = 0;
    while (procAcc >= 1 && qLen() > 0 && loops < 120) {
      procAcc -= 1;
      const ev = queue[head++];
      if (ev) processEvent(ev.x, ev.y, ev.kind, ev.strength);
      loops++;
    }
    compactQueueIfNeeded();

    step(dt);
    requestAnimationFrame(frame);
  }

  let down = false;
  let lastAdd = 0;
  let lastPos = { x: 0, y: 0, t: 0 };

  function setPointerFromEvent(ev) {
    const r = canvas.getBoundingClientRect();
    const x = clamp((ev.clientX - r.left) / Math.max(1, r.width), 0, 1);
    const y = clamp((ev.clientY - r.top) / Math.max(1, r.height), 0, 1);
    pointer = { x, y };
    return { x: x * r.width, y: y * r.height };
  }

  function enqueueGesture(posPx, tNow) {
    const { w, h } = resizeCanvas();
    const x = clamp(posPx.x, 0, w);
    const y = clamp(posPx.y, 0, h);

    const dt = Math.max(1, tNow - lastPos.t);
    const dx = x - lastPos.x;
    const dy = y - lastPos.y;
    const speed = Math.hypot(dx, dy) / dt; // px per ms
    const strength = clamp(0.25 + speed * 2.4, 0.15, 1.25);
    lastPos = { x, y, t: tNow };

    enqueueAt(x, y, strength);
    spawnWave(x, y, kind, 0.35 * strength);
  }

  canvas.addEventListener("pointerdown", (ev) => {
    down = true;
    canvas.setPointerCapture(ev.pointerId);
    const posPx = setPointerFromEvent(ev);
    const tNow = performance.now();
    lastPos = { x: posPx.x, y: posPx.y, t: tNow };
    enqueueGesture(posPx, tNow);
    lastAdd = tNow;
  });

  canvas.addEventListener("pointermove", (ev) => {
    const posPx = setPointerFromEvent(ev);
    if (!down) return;
    const tNow = performance.now();
    const minGap = mode === "busy" ? 18 : 28;
    if (tNow - lastAdd < minGap) return;
    lastAdd = tNow;
    enqueueGesture(posPx, tNow);
  });

  function endPointer(ev) {
    down = false;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    down = false;
  });

  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        const { w, h } = resizeCanvas();
        const x = pointer.x * w;
        const y = pointer.y * h;
        const n = mode === "busy" ? 22 : 14;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = (mode === "busy" ? 56 : 42) * Math.random();
          enqueueAt(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.45 + Math.random() * 0.75);
        }
        spawnWave(x, y, kind, 0.9);
        return;
      }
      if (ev.key === "1" || ev.code === "Digit1") kind = 0;
      if (ev.key === "2" || ev.code === "Digit2") kind = 1;
      if (ev.key === "3" || ev.code === "Digit3") kind = 2;
    },
    { passive: false }
  );

  audioBtn.addEventListener("click", async () => {
    await audio.setEnabled(!audio.enabled);
  });

  modeBtn.addEventListener("click", () => {
    setMode(mode === "calm" ? "busy" : "calm");
    syncRateLabel();
    paintOnce(true);
  });

  resetBtn.addEventListener("click", () => resetAll());

  rateEl.addEventListener("input", () => syncRateLabel());
  rateEl.addEventListener("change", () => syncRateLabel());

  window.addEventListener("resize", () => {
    initParticles();
    paintOnce(true);
  });

  // init
  setMode("calm");
  syncRateLabel();
  audioBtn.textContent = "enable audio";
  initParticles();
  paintOnce(true);
  requestAnimationFrame(frame);
})();
