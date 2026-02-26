"use strict";

(() => {
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const elSeed = document.getElementById("seed");
  const elClear = document.getElementById("clear");
  const elExport = document.getElementById("export");
  const elTemp = document.getElementById("temp");
  const elCompact = document.getElementById("compact");
  const elSound = document.getElementById("sound");
  const elStatus = document.getElementById("status");

  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let w = 0;
  let h = 0;
  let dpr = 1;
  /** @type {CanvasGradient | null} */
  let bg = null;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function resize() {
    dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    w = Math.max(1, Math.floor(window.innerWidth));
    h = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#050510");
    g.addColorStop(0.55, "#06061a");
    g.addColorStop(1, "#04040d");
    bg = g;
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const pointer = {
    x: w * 0.5,
    y: h * 0.5,
    dx: 0,
    dy: 0,
    down: false,
    moved: false,
    id: /** @type {number | null} */ (null),
    lastX: w * 0.5,
    lastY: h * 0.5,
  };

  /** @typedef {{ x:number; y:number; vx:number; vy:number; r:number; hue:number; t:number; s:number; }} Node */
  /** @type {Node[]} */
  const nodes = [];

  const limits = {
    maxNodes: prefersReducedMotion ? 220 : 520,
  };

  let paused = false;
  let tNow = 0;
  let lastStatusAt = 0;

  function temperature() {
    const v = Number(elTemp.value || 0) / 100;
    return v * v;
  }

  function compactness() {
    const v = Number(elCompact.value || 0) / 100;
    return v;
  }

  function rand() {
    // A tiny, stable RNG based on time and state.
    tNow = (tNow + 1) | 0;
    const x = Math.sin((tNow + nodes.length * 7.1) * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  function plant(x, y, impulseX = 0, impulseY = 0) {
    if (nodes.length >= limits.maxNodes) return;
    const hue = (210 + nodes.length * 19 + rand() * 40) % 360;
    const r = mix(2.2, 5.6, rand());
    nodes.push({
      x,
      y,
      vx: impulseX,
      vy: impulseY,
      r,
      hue,
      t: rand() * Math.PI * 2,
      s: mix(0.4, 1.0, rand()),
    });
  }

  function burst(atX, atY, n = 10, spread = 22) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const rr = spread * Math.sqrt(rand());
      plant(
        atX + Math.cos(a) * rr,
        atY + Math.sin(a) * rr,
        Math.cos(a) * mix(0.2, 1.8, rand()),
        Math.sin(a) * mix(0.2, 1.8, rand()),
      );
    }
  }

  function clearAll() {
    nodes.length = 0;
    burst(w * 0.5, h * 0.5, prefersReducedMotion ? 22 : 46, Math.min(w, h) * 0.18);
  }

  function uiStatus(msg) {
    elStatus.textContent = msg;
  }

  function isUIEventTarget(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest(".hud"));
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (isUIEventTarget(e.target)) return;
      canvas.setPointerCapture(e.pointerId);
      pointer.down = true;
      pointer.moved = false;
      pointer.id = e.pointerId;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;
      pointer.dx = 0;
      pointer.dy = 0;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!pointer.down || pointer.id !== e.pointerId) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      const dx = pointer.x - pointer.lastX;
      const dy = pointer.y - pointer.lastY;
      pointer.dx = dx;
      pointer.dy = dy;
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) pointer.moved = true;
    },
    { passive: true },
  );

  function endPointer(e) {
    if (pointer.id !== e.pointerId) return;
    pointer.down = false;
    pointer.id = null;
    if (!pointer.moved && !isUIEventTarget(e.target)) {
      plant(pointer.x, pointer.y, 0, 0);
    }
    pointer.dx = 0;
    pointer.dy = 0;
  }

  canvas.addEventListener("pointerup", endPointer, { passive: true });
  canvas.addEventListener("pointercancel", endPointer, { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === " ") {
      e.preventDefault();
      paused = !paused;
    }
    if (e.key.toLowerCase() === "c") clearAll();
    if (e.key.toLowerCase() === "s") burst(w * 0.5, h * 0.5, 12, 80);
  });

  elSeed.addEventListener("click", () => burst(w * 0.5, h * 0.5, 14, 90));
  elClear.addEventListener("click", () => clearAll());
  elExport.addEventListener("click", () => {
    try {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = "axiom-field.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      uiStatus("Exported PNG.");
    } catch {
      uiStatus("Export failed in this browser.");
    }
  });

  // Audio (optional)
  /** @type {AudioContext | null} */
  let audio = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {{osc:OscillatorNode; gain:GainNode}[] | null} */
  let voices = null;
  /** @type {BiquadFilterNode | null} */
  let filter = null;
  let soundOn = false;

  async function toggleSound() {
    soundOn = !soundOn;
    if (!soundOn) {
      elSound.textContent = "Sound: off";
      if (master && audio) master.gain.setTargetAtTime(0.0001, audio.currentTime, 0.04);
      uiStatus("Sound off.");
      return;
    }

    try {
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        master = audio.createGain();
        master.gain.value = 0.0001;
        filter = audio.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;

        const delay = audio.createDelay(0.45);
        delay.delayTime.value = 0.18;
        const fb = audio.createGain();
        fb.gain.value = 0.25;
        delay.connect(fb);
        fb.connect(delay);

        filter.connect(delay);
        delay.connect(master);
        filter.connect(master);
        master.connect(audio.destination);

        voices = [];
        const wave = audio.createPeriodicWave(
          new Float32Array([0, 1, 0.18, 0.08, 0.05, 0.02]),
          new Float32Array([0, 0, 0, 0, 0, 0]),
          { disableNormalization: false },
        );
        for (let i = 0; i < 4; i++) {
          const osc = audio.createOscillator();
          osc.setPeriodicWave(wave);
          const g = audio.createGain();
          g.gain.value = 0.0001;
          osc.connect(g);
          g.connect(filter);
          osc.start();
          voices.push({ osc, gain: g });
        }
      }

      await audio.resume();
      elSound.textContent = "Sound: on";
      if (master && audio) master.gain.setTargetAtTime(0.13, audio.currentTime, 0.08);
      uiStatus("Sound on. Volume is gentle.");
    } catch {
      soundOn = false;
      elSound.textContent = "Sound: off";
      uiStatus("Sound unavailable.");
    }
  }

  elSound.addEventListener("click", () => {
    void toggleSound();
  });

  /** @type {number[][]} */
  let edges = [];

  function buildEdges(linkRadius) {
    const cellSize = linkRadius;
    const grid = new Map();
    const keyOf = (cx, cy) => `${cx}|${cy}`;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const cx = Math.floor(n.x / cellSize);
      const cy = Math.floor(n.y / cellSize);
      const key = keyOf(cx, cy);
      let arr = grid.get(key);
      if (!arr) grid.set(key, (arr = []));
      arr.push(i);
    }

    const r2 = linkRadius * linkRadius;
    const k = 3;
    const edgeSet = new Set();
    edges = [];

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const cx = Math.floor(a.x / cellSize);
      const cy = Math.floor(a.y / cellSize);

      /** @type {{j:number; d2:number}[]} */
      const cand = [];
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const arr = grid.get(keyOf(cx + ox, cy + oy));
          if (!arr) continue;
          for (let t = 0; t < arr.length; t++) {
            const j = arr[t];
            if (j === i) continue;
            const b = nodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 <= r2) cand.push({ j, d2 });
          }
        }
      }

      if (!cand.length) continue;
      cand.sort((p, q) => p.d2 - q.d2);
      const take = Math.min(k, cand.length);
      for (let m = 0; m < take; m++) {
        const j = cand[m].j;
        const p = i < j ? i : j;
        const q = i < j ? j : i;
        const key = p * 100000 + q;
        if (edgeSet.has(key)) continue;
        edgeSet.add(key);
        edges.push([p, q, Math.sqrt(cand[m].d2)]);
      }
    }
  }

  function stepPhysics(dt) {
    const temp = temperature();
    const comp = compactness();

    const linkRadius = mix(88, 160, 1 - comp) * (prefersReducedMotion ? 1.15 : 1);
    const targetLen = linkRadius * mix(0.26, 0.42, comp);

    buildEdges(linkRadius);

    // Stirring field when dragging
    if (pointer.down && pointer.moved) {
      const stirR = mix(110, 210, comp);
      const stirR2 = stirR * stirR;
      const mx = pointer.x;
      const my = pointer.y;
      const sx = pointer.dx * 0.22;
      const sy = pointer.dy * 0.22;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const dx = n.x - mx;
        const dy = n.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 > stirR2) continue;
        const t = 1 - d2 / stirR2;
        n.vx += sx * t;
        n.vy += sy * t;
      }
    }

    // Center gravity
    const cx = w * 0.5;
    const cy = h * 0.5;
    const centerPull = mix(0.010, 0.030, comp);

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = cx - n.x;
      const dy = cy - n.y;
      n.vx += dx * centerPull * dt;
      n.vy += dy * centerPull * dt;
    }

    // Edge springs
    const spring = mix(0.010, 0.030, comp);
    for (let e = 0; e < edges.length; e++) {
      const [i, j, d] = edges[e];
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = d || Math.hypot(dx, dy) || 0.0001;
      const diff = (len - targetLen) / len;
      const f = spring * diff;
      const fx = dx * f;
      const fy = dy * f;
      a.vx += fx * dt;
      a.vy += fy * dt;
      b.vx -= fx * dt;
      b.vy -= fy * dt;
    }

    // Soft repulsion, local, built from edges and near links
    const repel = mix(0.22, 0.42, 1 - comp);
    const rr = linkRadius * 0.68;
    const rr2 = rr * rr;
    for (let e = 0; e < edges.length; e++) {
      const [i, j, d] = edges[e];
      if (d > rr) continue;
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy + 0.0001;
      const t = 1 - d2 / rr2;
      const f = repel * t * t;
      a.vx -= (dx / Math.sqrt(d2)) * f * dt;
      a.vy -= (dy / Math.sqrt(d2)) * f * dt;
      b.vx += (dx / Math.sqrt(d2)) * f * dt;
      b.vy += (dy / Math.sqrt(d2)) * f * dt;
    }

    // Integrate with damping and a little thermal drift
    const damp = mix(0.90, 0.965, 1 - temp);
    const jitter = mix(0.0, 0.9, temp) * (prefersReducedMotion ? 0.4 : 1);

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.t += dt * mix(0.6, 1.8, n.s) * (0.7 + temp);
      n.vx *= damp;
      n.vy *= damp;
      n.vx += (Math.cos(n.t * 1.3 + n.hue) * 0.06 + (rand() - 0.5) * jitter) * dt;
      n.vy += (Math.sin(n.t * 1.1 - n.hue) * 0.06 + (rand() - 0.5) * jitter) * dt;

      n.x += n.vx * dt * 60;
      n.y += n.vy * dt * 60;

      // Soft bounds
      const pad = 24;
      if (n.x < pad) n.vx += (pad - n.x) * 0.02;
      if (n.x > w - pad) n.vx -= (n.x - (w - pad)) * 0.02;
      if (n.y < pad) n.vy += (pad - n.y) * 0.02;
      if (n.y > h - pad) n.vy -= (n.y - (h - pad)) * 0.02;
      n.x = clamp(n.x, -40, w + 40);
      n.y = clamp(n.y, -40, h + 40);
    }
  }

  function draw() {
    ctx.globalCompositeOperation = "source-over";
    const fade = paused ? 0.22 : 0.10;
    if (bg) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(5, 5, 16, ${fade})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Extra fade to keep the palette anchored.
    ctx.fillStyle = `rgba(5, 5, 16, ${paused ? 0.08 : 0.06})`;
    ctx.fillRect(0, 0, w, h);

    const comp = compactness();
    const glow = mix(10, 18, comp) * (prefersReducedMotion ? 0.7 : 1);

    // Edges
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;
    for (let e = 0; e < edges.length; e++) {
      const [i, j, d] = edges[e];
      const a = nodes[i];
      const b = nodes[j];
      if (!a || !b) continue;

      const t = smoothstep(160, 40, d);
      const alpha = mix(0.02, 0.18, t) * (paused ? 0.45 : 1);
      const hue = (a.hue + b.hue) * 0.5;
      ctx.strokeStyle = `hsla(${hue}, 88%, 70%, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Nodes
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const pulse = 0.7 + 0.3 * Math.sin(n.t * 1.2 + i * 0.2);
      const r = n.r * mix(0.95, 1.65, pulse) * (paused ? 0.95 : 1);

      ctx.save();
      ctx.shadowBlur = glow;
      ctx.shadowColor = `hsla(${n.hue}, 90%, 70%, 0.20)`;
      ctx.fillStyle = `hsla(${n.hue}, 92%, 72%, 0.90)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cursor imprint
    if (pointer.down) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rr = 22;
      const g = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, rr);
      g.addColorStop(0, "rgba(142,164,255,0.22)");
      g.addColorStop(1, "rgba(142,164,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Status text (throttled)
    const now = performance.now();
    if (now - lastStatusAt > 280) {
      lastStatusAt = now;
      const base = `nodes ${nodes.length}, links ${edges.length}`;
      elStatus.textContent = paused ? `${base}, paused` : base;
    }
  }

  function updateAudio(dt) {
    if (!audio || !master || !voices || !filter) return;
    if (!soundOn) return;

    let speed = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      speed += Math.hypot(n.vx, n.vy);
    }
    speed /= Math.max(1, nodes.length);

    const density = edges.length / Math.max(1, nodes.length);
    const temp = temperature();
    const base = mix(46, 96, clamp(density / 2.4, 0, 1));
    const wobble = mix(0.3, 2.8, clamp(speed * 0.45 + temp * 0.6, 0, 1));

    const scale = [1, 6 / 5, 3 / 2, 9 / 5];
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      const f = base * scale[i] * (1 + Math.sin((performance.now() * 0.001 + i) * wobble) * 0.01);
      v.osc.frequency.setTargetAtTime(f, audio.currentTime, 0.04);
      v.gain.gain.setTargetAtTime(0.014 + 0.008 * clamp(density, 0, 2), audio.currentTime, 0.08);
    }

    filter.frequency.setTargetAtTime(mix(700, 2200, clamp(temp + speed * 0.6, 0, 1)), audio.currentTime, 0.06);
    master.gain.setTargetAtTime(soundOn ? 0.13 : 0.0001, audio.currentTime, 0.08);
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!paused) stepPhysics(dt);
    updateAudio(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // Initial state
  clearAll();
  uiStatus("nodes 0, links 0");
  requestAnimationFrame(frame);
})();
