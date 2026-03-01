(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = Math.hypot;

  const canvas = document.getElementById("c");
  const hud = document.getElementById("hud");
  const panel = document.getElementById("panel");
  const btnHelp = document.getElementById("btnHelp");
  const btnMute = document.getElementById("btnMute");
  const btnReset = document.getElementById("btnReset");
  const btnClose = document.getElementById("btnClose");

  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  let W = 1;
  let H = 1;
  let DPR = 1;

  let size = 18;
  let dx = 32;
  let dy = 28;
  let cols = 1;
  let rows = 1;

  /** @type {{x:number,y:number,row:number,col:number}[]} */
  let points = [];
  /** @type {Float32Array} */
  let energy = new Float32Array(1);
  /** @type {Float32Array} */
  let hueJitter = new Float32Array(1);

  /** @type {{x:number,y:number,t0:number,amp:number,hue:number}[]} */
  let pulses = [];

  let down = false;
  let lastPaintT = 0;
  let lastPaintX = 0;
  let lastPaintY = 0;

  let paused = false;
  let helpOpen = false;
  let muted = true;

  let t0 = performance.now();

  // Audio (created lazily on first gesture)
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {{inGain: GainNode, master: GainNode, filter: BiquadFilterNode, delay: DelayNode, fb: GainNode, wet: GainNode} | null} */
  let audioBus = null;

  function ensureAudio() {
    if (muted) return null;
    if (!window.AudioContext && !window.webkitAudioContext) return null;

    if (!ac) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ac = new Ctor({ latencyHint: "interactive" });
    }
    if (!audioBus && ac) {
      const master = ac.createGain();
      master.gain.value = muted ? 0 : 0.7;
      master.connect(ac.destination);

      const inGain = ac.createGain();
      inGain.gain.value = 0.7;

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2400;
      filter.Q.value = 0.6;

      const delay = ac.createDelay(1.0);
      delay.delayTime.value = 0.22;
      const fb = ac.createGain();
      fb.gain.value = 0.35;
      const wet = ac.createGain();
      wet.gain.value = 0.32;

      inGain.connect(filter);
      filter.connect(master);
      filter.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(master);

      audioBus = { inGain, master, filter, delay, fb, wet };
    }
    return ac;
  }

  function setMuted(next) {
    muted = next;
    btnMute?.setAttribute("aria-pressed", muted ? "false" : "true");
    btnMute && (btnMute.textContent = muted ? "Sound" : "Mute");
    if (audioBus) audioBus.master.gain.value = muted ? 0 : 0.7;
  }

  function toggleHelp(force) {
    helpOpen = typeof force === "boolean" ? force : !helpOpen;
    panel.hidden = !helpOpen;
    btnHelp?.setAttribute("aria-pressed", helpOpen ? "true" : "false");
    btnHelp && (btnHelp.textContent = helpOpen ? "Help" : "Help");
  }

  function reset() {
    pulses = [];
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    DPR = clamp(window.devicePixelRatio || 1, 1, 2.25);

    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const base = Math.min(W, H);
    size = clamp(Math.round(base / 34), 14, 26);
    dx = Math.sqrt(3) * size;
    dy = 1.5 * size;

    cols = Math.ceil(W / dx) + 3;
    rows = Math.ceil(H / dy) + 3;

    const nextPoints = [];
    for (let r = 0; r < rows; r++) {
      const y = (r - 1) * dy;
      const shift = (r & 1) ? dx / 2 : 0;
      for (let c = 0; c < cols; c++) {
        const x = (c - 1) * dx + shift;
        nextPoints.push({ x, y, row: r, col: c });
      }
    }
    points = nextPoints;
    energy = new Float32Array(points.length);
    hueJitter = new Float32Array(points.length);
    for (let i = 0; i < hueJitter.length; i++) {
      hueJitter[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    }

    // Clear hard on resize to avoid smearing.
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#070914";
    ctx.fillRect(0, 0, W, H);
  }

  function addPulse(x, y, strength = 1) {
    const now = (performance.now() - t0) / 1000;
    const hue = (now * 48 + (x / Math.max(1, W)) * 90 + (y / Math.max(1, H)) * 40) % 360;
    pulses.push({ x, y, t0: now, amp: clamp(strength, 0.25, 1.4), hue });
    if (pulses.length > 12) pulses.shift();

    if (!muted) {
      const a = ensureAudio();
      if (a && a.state === "suspended") a.resume().catch(() => {});
      if (a && audioBus) {
        const o = a.createOscillator();
        const g = a.createGain();
        const t = a.currentTime;

        const nx = x / Math.max(1, W);
        const ny = y / Math.max(1, H);
        const base = lerp(170, 520, nx);
        const detune = lerp(-12, 12, ny);
        o.type = "sine";
        o.frequency.setValueAtTime(base, t);
        o.detune.setValueAtTime(detune * 100, t);

        const attack = 0.008;
        const release = prefersReducedMotion ? 0.08 : 0.14;
        const peak = 0.22 * clamp(strength, 0.2, 1.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);

        o.connect(g);
        g.connect(audioBus.inGain);

        o.start(t);
        o.stop(t + attack + release + 0.02);
        o.onended = () => {
          try {
            o.disconnect();
            g.disconnect();
          } catch {}
        };
      }
    }
  }

  function clientToCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left),
      y: (e.clientY - rect.top),
    };
  }

  function paintAt(x, y, vel = 0.5) {
    const strength = clamp(0.6 + vel * 0.9, 0.35, 1.25);
    addPulse(x, y, strength);
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    down = true;
    canvas.setPointerCapture?.(e.pointerId);
    const p = clientToCanvas(e);
    lastPaintX = p.x;
    lastPaintY = p.y;
    lastPaintT = performance.now();
    paintAt(p.x, p.y, 0.6);
  }

  function onPointerMove(e) {
    if (!down) return;
    const p = clientToCanvas(e);
    const now = performance.now();
    const dt = Math.max(1, now - lastPaintT);
    const d = hypot(p.x - lastPaintX, p.y - lastPaintY);
    const v = clamp(d / dt, 0, 2.2);

    const spacing = prefersReducedMotion ? size * 1.6 : size * 1.15;
    const interval = prefersReducedMotion ? 90 : 55;

    if (d > spacing || now - lastPaintT > interval) {
      paintAt(p.x, p.y, v);
      lastPaintX = p.x;
      lastPaintY = p.y;
      lastPaintT = now;
    }
  }

  function onPointerUp(e) {
    down = false;
    canvas.releasePointerCapture?.(e.pointerId);
  }

  function draw(nowMs) {
    const now = (nowMs - t0) / 1000;
    if (!paused) {
      // Fade pulses
      const maxAge = prefersReducedMotion ? 2.8 : 5.2;
      pulses = pulses.filter((p) => now - p.t0 < maxAge);

      const baseHue = (now * 22) % 360;
      const speed = dx * (prefersReducedMotion ? 1.8 : 2.35); // px per second
      const omega = prefersReducedMotion ? 10.5 : 13.5;
      const decay = Math.max(260, Math.min(W, H) * 0.55);
      const fade = prefersReducedMotion ? 1.6 : 2.6;

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = prefersReducedMotion ? "rgba(7,9,20,0.22)" : "rgba(7,9,20,0.09)";
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < points.length; i++) {
        const px = points[i].x;
        const py = points[i].y;
        let e = 0;
        for (let k = 0; k < pulses.length; k++) {
          const pu = pulses[k];
          const dt = now - pu.t0;
          if (dt <= 0) continue;
          const d = hypot(px - pu.x, py - pu.y);
          const phase = dt - d / speed;
          if (phase <= 0) continue;
          const env = Math.exp(-d / decay) * Math.exp(-dt / fade);
          e += pu.amp * env * Math.sin(phase * omega);
        }
        energy[i] = e;
      }

      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Edges
      for (let r = 0; r < rows; r++) {
        const rowBase = r * cols;
        const isOdd = (r & 1) === 1;
        for (let c = 0; c < cols; c++) {
          const i = rowBase + c;
          const p = points[i];
          if (!p) continue;
          const e0 = Math.abs(energy[i]);

          // Right neighbor
          if (c + 1 < cols) {
            const j = i + 1;
            const e1 = Math.abs(energy[j]);
            const a = clamp((e0 + e1) * 0.85, 0, 1);
            if (a > 0.02) {
              const hue = (baseHue + (hueJitter[i] + hueJitter[j]) * 60) % 360;
              ctx.strokeStyle = `hsla(${hue}, 92%, 70%, ${0.05 + a * 0.22})`;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(points[j].x, points[j].y);
              ctx.stroke();
            }
          }

          // Down neighbors
          if (r + 1 < rows) {
            const downA = (r + 1) * cols + c + (isOdd ? 0 : -1);
            const downB = (r + 1) * cols + c + (isOdd ? 1 : 0);

            if (downA >= (r + 1) * cols && downA < (r + 2) * cols) {
              const e1 = Math.abs(energy[downA]);
              const a = clamp((e0 + e1) * 0.85, 0, 1);
              if (a > 0.02) {
                const hue = (baseHue + (hueJitter[i] + hueJitter[downA]) * 60) % 360;
                ctx.strokeStyle = `hsla(${hue}, 92%, 70%, ${0.04 + a * 0.21})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(points[downA].x, points[downA].y);
                ctx.stroke();
              }
            }
            if (downB >= (r + 1) * cols && downB < (r + 2) * cols) {
              const e1 = Math.abs(energy[downB]);
              const a = clamp((e0 + e1) * 0.85, 0, 1);
              if (a > 0.02) {
                const hue = (baseHue + (hueJitter[i] + hueJitter[downB]) * 60) % 360;
                ctx.strokeStyle = `hsla(${hue}, 92%, 70%, ${0.04 + a * 0.21})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(points[downB].x, points[downB].y);
                ctx.stroke();
              }
            }
          }
        }
      }

      // Nodes
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const e = energy[i];
        const a = clamp(Math.abs(e) * 1.55, 0, 1);
        if (a < 0.015) continue;

        const hue = (baseHue + e * 140 + hueJitter[i] * 80) % 360;
        const r = size * (0.12 + a * 0.26);
        const alpha = 0.05 + a * 0.5;
        ctx.fillStyle = `hsla(${hue}, 94%, ${65 + a * 10}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle focus mark where last pulse was placed
      const last = pulses[pulses.length - 1];
      if (last) {
        const dt = now - last.t0;
        const ring = clamp(1 - dt / 1.25, 0, 1);
        if (ring > 0.02) {
          ctx.globalCompositeOperation = "screen";
          ctx.strokeStyle = `rgba(210, 230, 255, ${0.05 + ring * 0.12})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(last.x, last.y, (size * 0.8) + (1 - ring) * size * 2.0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(draw);
  }

  function togglePause() {
    paused = !paused;
    if (hud) hud.style.opacity = paused ? "0.92" : "1";
  }

  function onKey(e) {
    const k = e.key?.toLowerCase?.() ?? "";
    if (k === "h") {
      e.preventDefault();
      toggleHelp();
    } else if (k === "m") {
      e.preventDefault();
      setMuted(!muted);
      if (!muted) ensureAudio();
    } else if (k === "r") {
      e.preventDefault();
      reset();
    } else if (k === " ") {
      e.preventDefault();
      togglePause();
    } else if (k === "escape") {
      if (helpOpen) toggleHelp(false);
    }
  }

  function initUI() {
    btnHelp?.addEventListener("click", () => toggleHelp());
    btnClose?.addEventListener("click", () => toggleHelp(false));
    panel?.addEventListener("click", (e) => {
      if (e.target === panel) toggleHelp(false);
    });

    btnMute?.addEventListener("click", () => {
      setMuted(!muted);
      if (!muted) ensureAudio();
    });
    btnReset?.addEventListener("click", () => reset());

    setMuted(true);
    toggleHelp(false);
  }

  // Events
  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", resize);

  initUI();
  resize();
  requestAnimationFrame(draw);
})();

