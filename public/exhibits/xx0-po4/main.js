/* Soft Proof Garden
   SVG-first generative motion, optional audio, no Canvas 2D. */

(() => {
  const stage = document.getElementById("stage");
  const gThreads = document.getElementById("threads");
  const gBlooms = document.getElementById("blooms");
  const gSparks = document.getElementById("sparks");
  const btnSound = document.getElementById("toggleSound");
  const btnSeed = document.getElementById("newSeed");

  if (!stage || !gThreads || !gBlooms || !gSparks || !btnSound || !btnSeed) return;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const TAU = Math.PI * 2;

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(arr, rnd) {
    return arr[Math.floor(rnd() * arr.length)];
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}% / ${a})`;
  }

  function svgEl(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  }

  // Pointer state (in viewBox coordinates).
  const view = { w: 1000, h: 700 };
  const pointer = { x: view.w * 0.52, y: view.h * 0.48, down: false };
  const pointerVel = { x: 0, y: 0 };

  function updatePointerFromEvent(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const nx = clamp01((clientX - rect.left) / rect.width);
    const ny = clamp01((clientY - rect.top) / rect.height);
    const tx = nx * view.w;
    const ty = ny * view.h;
    pointerVel.x = tx - pointer.x;
    pointerVel.y = ty - pointer.y;
    pointer.x = tx;
    pointer.y = ty;
  }

  function onPointerMove(e) {
    if (!e) return;
    if (typeof e.clientX === "number") updatePointerFromEvent(e.clientX, e.clientY);
    else if (e.touches && e.touches[0]) updatePointerFromEvent(e.touches[0].clientX, e.touches[0].clientY);
  }

  stage.addEventListener("pointermove", onPointerMove, { passive: true });
  stage.addEventListener(
    "touchmove",
    (e) => {
      onPointerMove(e);
    },
    { passive: true },
  );
  stage.addEventListener(
    "pointerdown",
    (e) => {
      pointer.down = true;
      updatePointerFromEvent(e.clientX, e.clientY);
      placeBloom(pointer.x, pointer.y, 1);
    },
    { passive: true },
  );
  window.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );

  // Random seed management.
  let seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
  let rnd = mulberry32(seed);

  const palette = {
    threads: [
      { h: 20, s: 0.78, l: 0.55 },
      { h: 205, s: 0.7, l: 0.52 },
      { h: 320, s: 0.62, l: 0.56 },
      { h: 95, s: 0.55, l: 0.46 },
      { h: 265, s: 0.5, l: 0.55 },
    ],
    blooms: [
      { h: 18, s: 0.82, l: 0.63 },
      { h: 310, s: 0.58, l: 0.64 },
      { h: 200, s: 0.62, l: 0.62 },
      { h: 112, s: 0.52, l: 0.55 },
    ],
  };

  // Scene objects.
  const threads = [];
  const blooms = [];
  const sparks = [];

  function clearGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function resetScene() {
    clearGroup(gThreads);
    clearGroup(gBlooms);
    clearGroup(gSparks);
    threads.length = 0;
    blooms.length = 0;
    sparks.length = 0;

    // Build threads.
    const count = reduceMotion ? 24 : 52;
    for (let i = 0; i < count; i++) {
      const c = pick(palette.threads, rnd);
      const w = lerp(0.8, 2.6, Math.pow(rnd(), 1.4));
      const alpha = lerp(0.22, 0.62, rnd());
      const path = svgEl("path");
      setAttrs(path, {
        fill: "none",
        stroke: hsl(c.h + rnd() * 18 - 9, c.s, c.l, alpha),
        "stroke-width": w,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: 1,
      });
      gThreads.appendChild(path);
      threads.push({
        path,
        phase: rnd() * TAU,
        drift: lerp(0.35, 1.2, rnd()),
        bend: lerp(0.12, 0.48, rnd()),
        biasX: lerp(-0.25, 0.25, rnd()),
        biasY: lerp(-0.22, 0.22, rnd()),
        a: lerp(0.25, 0.75, rnd()),
        b: lerp(0.25, 0.75, rnd()),
      });
    }

    // Subtle sparks.
    const sparkCount = reduceMotion ? 26 : 64;
    for (let i = 0; i < sparkCount; i++) {
      const dot = svgEl("circle");
      const c = pick(palette.blooms, rnd);
      const r = lerp(0.9, 2.4, Math.pow(rnd(), 1.8));
      setAttrs(dot, {
        cx: rnd() * view.w,
        cy: rnd() * view.h,
        r,
        fill: hsl(c.h, c.s, c.l, lerp(0.18, 0.45, rnd())),
      });
      gSparks.appendChild(dot);
      sparks.push({
        el: dot,
        x: Number(dot.getAttribute("cx")),
        y: Number(dot.getAttribute("cy")),
        r,
        s: lerp(0.2, 0.85, rnd()),
        p: rnd() * TAU,
      });
    }

    // One initial bloom.
    placeBloom(view.w * lerp(0.35, 0.65, rnd()), view.h * lerp(0.35, 0.65, rnd()), 0.8);
  }

  function cubicPath(p0, c0, c1, p1) {
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} C ${c0.x.toFixed(2)} ${c0.y.toFixed(2)} ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  function edgePoint(t, side) {
    // side: 0 top, 1 right, 2 bottom, 3 left
    if (side === 0) return { x: t * view.w, y: 0 };
    if (side === 1) return { x: view.w, y: t * view.h };
    if (side === 2) return { x: (1 - t) * view.w, y: view.h };
    return { x: 0, y: (1 - t) * view.h };
  }

  function placeBloom(x, y, strength = 1) {
    const c = pick(palette.blooms, rnd);
    const g = svgEl("g");
    gBlooms.appendChild(g);

    const n = reduceMotion ? 6 : 10;
    const base = lerp(12, 22, rnd()) * strength;
    const hue = c.h + rnd() * 14 - 7;
    const sat = c.s;
    const light = c.l;
    const life = lerp(2.2, 4.2, rnd()) * (reduceMotion ? 0.9 : 1);

    for (let i = 0; i < n; i++) {
      const use = svgEl("use");
      use.setAttribute("href", "#petal");
      const ang = (i / n) * TAU + (rnd() * 0.25 - 0.125);
      const s = lerp(0.55, 1.25, Math.pow(rnd(), 0.7));
      const col = hsl(hue + (rnd() * 18 - 9), sat, light, lerp(0.25, 0.8, rnd()));
      use.style.color = col;
      setAttrs(use, {
        transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(ang * 180) / Math.PI}) scale(${(base * s) / 44})`,
      });
      g.appendChild(use);
    }

    const center = svgEl("circle");
    setAttrs(center, {
      cx: x,
      cy: y,
      r: lerp(3.2, 6.2, rnd()) * strength,
      fill: hsl(hue, sat * 0.75, 0.22 + light * 0.25, 0.28),
    });
    g.appendChild(center);

    blooms.push({
      g,
      x,
      y,
      born: performance.now(),
      lifeMs: life * 1000,
      base,
      hue,
      sat,
      light,
      strength,
    });
  }

  // Optional sound.
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 1200;
    filt.Q.value = 0.6;
    filt.connect(master);

    const oscs = [];
    const gains = [];
    const base = 220;
    const ratios = [1, 5 / 4, 3 / 2];
    for (let i = 0; i < ratios.length; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i === 0 ? "sine" : i === 1 ? "triangle" : "sine";
      o.frequency.value = base * ratios[i];
      g.gain.value = i === 0 ? 0.12 : 0.08;
      o.connect(g);
      g.connect(filt);
      o.start();
      oscs.push(o);
      gains.push(g);
    }

    audio = { ctx, master, filt, oscs, gains, on: false };
    return audio;
  }

  function setSound(on) {
    const a = ensureAudio();
    if (!a) {
      btnSound.textContent = "Sound unavailable";
      btnSound.setAttribute("aria-pressed", "false");
      btnSound.disabled = true;
      return;
    }

    const now = a.ctx.currentTime;
    a.on = on;
    btnSound.setAttribute("aria-pressed", on ? "true" : "false");
    btnSound.textContent = on ? "Sound on" : "Sound off";

    if (a.ctx.state === "suspended") a.ctx.resume().catch(() => {});
    a.master.gain.cancelScheduledValues(now);
    a.master.gain.setTargetAtTime(on ? 0.55 : 0.0, now, 0.05);
  }

  btnSound.addEventListener(
    "click",
    () => {
      setSound(!(audio?.on ?? false));
    },
    { passive: true },
  );

  btnSeed.addEventListener(
    "click",
    () => {
      seed = ((seed + 0x9e3779b9) ^ (performance.now() * 1000)) >>> 0;
      rnd = mulberry32(seed);
      resetScene();
    },
    { passive: true },
  );

  // Gentle autopulse.
  let nextPulseAt = performance.now() + 900;
  function maybePulse(now) {
    if (reduceMotion) return;
    if (now < nextPulseAt) return;
    const px = clamp01(pointer.x / view.w);
    const py = clamp01(pointer.y / view.h);
    const drift = 0.08;
    const x = (px * (1 - drift) + drift * rnd()) * view.w;
    const y = (py * (1 - drift) + drift * rnd()) * view.h;
    placeBloom(x, y, 0.55);
    nextPulseAt = now + lerp(900, 1700, rnd());
  }

  // Main animation loop.
  const start = performance.now();
  function tick(now) {
    const t = (now - start) / 1000;

    // Threads.
    const px = pointer.x / view.w;
    const py = pointer.y / view.h;
    const pullX = (px - 0.5) * 2;
    const pullY = (py - 0.5) * 2;
    const speed = Math.hypot(pointerVel.x, pointerVel.y);
    const flutter = clamp01(speed / 40);

    for (let i = 0; i < threads.length; i++) {
      const th = threads[i];
      const localT = t * th.drift + th.phase;
      const a = th.a;
      const b = th.b;
      const s0 = (Math.sin(localT * 0.7) * 0.5 + 0.5) * a;
      const s1 = (Math.cos(localT * 0.9 + 1.7) * 0.5 + 0.5) * b;

      const side0 = (i + (seed & 3)) % 4;
      const side1 = (side0 + 2) % 4;
      const p0 = edgePoint(s0, side0);
      const p1 = edgePoint(s1, side1);

      const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const bias = 0.18 + th.bend;
      const w = (0.22 + th.bend) * (view.w + view.h) * 0.18;
      const bendAmt = w * (0.6 + 0.55 * Math.sin(localT * 1.1));
      const pull = 0.45 + 0.55 * smoothstep(clamp01(0.35 + flutter * 0.9));

      const pullVecX = (pullX + th.biasX) * view.w * 0.06 * pull;
      const pullVecY = (pullY + th.biasY) * view.h * 0.06 * pull;

      const c0 = {
        x: lerp(p0.x, mid.x, 0.5 + bias) + nx * bendAmt + pullVecX,
        y: lerp(p0.y, mid.y, 0.5 + bias) + ny * bendAmt + pullVecY,
      };
      const c1 = {
        x: lerp(p1.x, mid.x, 0.5 + bias) + nx * bendAmt - pullVecX,
        y: lerp(p1.y, mid.y, 0.5 + bias) + ny * bendAmt - pullVecY,
      };

      th.path.setAttribute("d", cubicPath(p0, c0, c1, p1));
      const dash = 14 + 34 * th.bend;
      const driftDash = (localT * 16) % (dash * 8);
      th.path.style.strokeDasharray = `${dash.toFixed(2)} ${(dash * 2.8).toFixed(2)}`;
      th.path.style.strokeDashoffset = `${(-driftDash).toFixed(2)}`;
    }

    // Blooms fade and lift.
    for (let i = blooms.length - 1; i >= 0; i--) {
      const b = blooms[i];
      const age = now - b.born;
      const u = age / b.lifeMs;
      if (u >= 1) {
        b.g.remove();
        blooms.splice(i, 1);
        continue;
      }
      const fade = 1 - smoothstep(clamp01((u - 0.55) / 0.45));
      const lift = (smoothstep(clamp01(u)) * 1.0) * (reduceMotion ? 0.0 : 9.5);
      b.g.setAttribute("opacity", fade.toFixed(3));
      b.g.setAttribute("transform", `translate(0 ${(-lift).toFixed(2)})`);
    }

    // Sparks drift.
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const tt = t * s.s + s.p;
      const wob = reduceMotion ? 0.6 : 1.35;
      const x = s.x + Math.sin(tt * 0.7) * 18 * wob + pullX * 8;
      const y = s.y + Math.cos(tt * 0.9) * 14 * wob + pullY * 6;
      s.el.setAttribute("cx", x.toFixed(2));
      s.el.setAttribute("cy", y.toFixed(2));
    }

    // Audio mapping.
    if (audio?.on) {
      const a = audio;
      const nowA = a.ctx.currentTime;
      const npx = clamp01(px);
      const npy = clamp01(py);
      const base = lerp(170, 300, 1 - npy);
      const det = lerp(-11, 11, npx);
      const ratios = [1, 5 / 4, 3 / 2];
      for (let i = 0; i < a.oscs.length; i++) {
        const f = base * ratios[i] * Math.pow(2, det / 120);
        a.oscs[i].frequency.setTargetAtTime(f, nowA, 0.04);
      }
      a.filt.frequency.setTargetAtTime(lerp(700, 2400, npx), nowA, 0.05);
    }

    maybePulse(now);
    requestAnimationFrame(tick);
  }

  resetScene();
  requestAnimationFrame(tick);
})();

