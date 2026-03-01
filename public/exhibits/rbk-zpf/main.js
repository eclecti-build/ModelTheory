(() => {
  const svg = document.getElementById("scene");
  const ribbonsG = document.getElementById("ribbons");
  const soundBtn = document.getElementById("soundBtn");
  const foldTurb = document.getElementById("foldTurb");

  if (!svg || !ribbonsG || !soundBtn || !foldTurb) return;

  const NS = "http://www.w3.org/2000/svg";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const rand = (seed) => {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  };

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const view = { w: 100, h: 100 };
  const pointer = {
    x: 50,
    y: 50,
    sx: 50,
    sy: 50,
    vx: 0,
    vy: 0,
    down: false,
    seen: false,
  };

  function clientToView(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return { x: 50, y: 50 };
    const x = ((clientX - r.left) / r.width) * view.w;
    const y = ((clientY - r.top) / r.height) * view.h;
    return { x: clamp(x, 0, view.w), y: clamp(y, 0, view.h) };
  }

  function onPointerMove(e) {
    const p = clientToView(e.clientX, e.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.seen = true;
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener(
    "pointerdown",
    (e) => {
      pointer.down = true;
      onPointerMove(e);
    },
    { passive: true }
  );
  window.addEventListener("pointerup", () => {
    pointer.down = false;
  });
  window.addEventListener("pointercancel", () => {
    pointer.down = false;
  });
  window.addEventListener(
    "blur",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  function catmullRomPath(points) {
    if (points.length < 2) return "";
    const p = points;
    const toStr = (n) => (Math.round(n * 1000) / 1000).toString();
    let d = `M ${toStr(p[0].x)} ${toStr(p[0].y)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i];
      const p1 = p[i];
      const p2 = p[i + 1];
      const p3 = p[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${toStr(c1x)} ${toStr(c1y)} ${toStr(c2x)} ${toStr(c2y)} ${toStr(
        p2.x
      )} ${toStr(p2.y)}`;
    }
    return d;
  }

  const RIBBON_COUNT = prefersReducedMotion ? 28 : 42;
  const SEGMENTS = 10;

  const ribbons = [];
  for (let i = 0; i < RIBBON_COUNT; i++) {
    const r = rand(1000 + i * 77);
    const y0 = lerp(8, 92, (i + 0.5) / RIBBON_COUNT) + (r() - 0.5) * 2.2;
    const thickness = lerp(0.16, 0.62, Math.pow(r(), 1.6));
    const phase = r() * Math.PI * 2;
    const speed = lerp(0.18, 0.75, Math.pow(r(), 1.35)) * (prefersReducedMotion ? 0.35 : 1);
    const freq = lerp(0.055, 0.16, r());
    const drift = lerp(0.15, 1.3, Math.pow(r(), 1.5));
    const amp0 = lerp(1.1, 5.0, Math.pow(r(), 1.2));
    const grad = i % 3 === 0 ? "url(#inkB)" : "url(#inkA)";
    const opacity = lerp(0.14, 0.52, Math.pow(r(), 0.7));

    const path = document.createElementNS(NS, "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", grad);
    path.setAttribute("stroke-width", thickness.toFixed(3));
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("opacity", opacity.toFixed(3));
    path.style.mixBlendMode = "multiply";
    ribbonsG.appendChild(path);

    ribbons.push({
      y0,
      thickness,
      phase,
      speed,
      freq,
      drift,
      amp0,
      path,
      r,
    });
  }

  // Audio: gentle, optional, user-initiated.
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let audio = null;
  let soundOn = false;
  let soundIntent = 0;
  let lastEnergy = 0;

  function setSoundButton() {
    soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  }

  function initAudio() {
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;
    filter.Q.value = 0.6;

    const air = ctx.createBiquadFilter();
    air.type = "highpass";
    air.frequency.value = 90;
    air.Q.value = 0.5;

    master.connect(filter);
    filter.connect(air);
    air.connect(ctx.destination);

    const voices = [];
    const ratios = [1, 5 / 4, 3 / 2, 2];
    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 1 ? "triangle" : "sine";
      gain.gain.value = 0.0;
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      voices.push({ osc, gain, ratio: ratios[i] });
    }

    return { ctx, master, filter, voices };
  }

  if (!AudioCtx) {
    soundBtn.disabled = true;
    soundBtn.textContent = "Sound: unavailable";
  } else {
    setSoundButton();
    soundBtn.addEventListener(
      "click",
      async () => {
        try {
          if (!audio) audio = initAudio();
          if (!audio) return;
          if (audio.ctx.state !== "running") await audio.ctx.resume();
          soundOn = !soundOn;
          soundIntent = soundOn ? 1 : 0;
          setSoundButton();
        } catch {
          soundBtn.disabled = true;
          soundBtn.textContent = "Sound: unavailable";
        }
      },
      { passive: true }
    );
  }

  // Animation loop.
  let t0 = performance.now();
  let lastPx = pointer.sx;
  let lastPy = pointer.sy;

  function frame(now) {
    const dt = clamp((now - t0) / 1000, 0, 0.05);
    t0 = now;

    // Smooth pointer for calmer motion.
    const follow = prefersReducedMotion ? 0.07 : 0.10;
    const targetX = pointer.seen ? pointer.x : view.w * 0.55;
    const targetY = pointer.seen ? pointer.y : view.h * 0.42;
    pointer.sx = lerp(pointer.sx, targetX, follow);
    pointer.sy = lerp(pointer.sy, targetY, follow);

    pointer.vx = (pointer.sx - lastPx) / Math.max(dt, 1e-3);
    pointer.vy = (pointer.sy - lastPy) / Math.max(dt, 1e-3);
    lastPx = pointer.sx;
    lastPy = pointer.sy;

    const v = Math.hypot(pointer.vx, pointer.vy);
    const vNorm = clamp(v / 240, 0, 1);
    const press = pointer.down ? 1 : 0;
    const pressEase = press ? 1 : 0;

    const foldFreq = clamp(0.006 + vNorm * 0.012, 0.006, 0.020);
    const foldScale = clamp(8 + vNorm * 16 + pressEase * 14, 6, 34);
    foldTurb.setAttribute("baseFrequency", foldFreq.toFixed(4));

    // Keep displacement map scale coupled to motion.
    const foldFilter = svg.querySelector("#fold feDisplacementMap");
    if (foldFilter) foldFilter.setAttribute("scale", foldScale.toFixed(2));

    const px = pointer.sx;
    const py = pointer.sy;
    const sigma = 14;

    let energy = 0;

    for (let i = 0; i < ribbons.length; i++) {
      const rb = ribbons[i];
      const dy = (rb.y0 - py) / sigma;
      const prox = Math.exp(-dy * dy);
      const t = now / 1000;
      const wander = Math.sin(t * rb.speed + rb.phase) * rb.drift;
      const grip = (0.25 + 0.85 * prox) * (0.55 + 0.45 * pressEase);
      const amp = rb.amp0 * (0.35 + 0.65 * (1 - smoothstep(0, 1.2, Math.abs(dy)))) * (1 + 0.35 * vNorm);

      const base = rb.y0 + wander + (py - rb.y0) * 0.06 * prox;
      const points = [];

      for (let s = 0; s <= SEGMENTS; s++) {
        const x = (s / SEGMENTS) * view.w;
        const wave =
          Math.sin(t * rb.speed * 1.15 + x * rb.freq + rb.phase) *
          Math.cos(t * rb.speed * 0.62 + rb.phase * 0.7);
        const near = 1 - clamp(Math.abs(x - px) / 42, 0, 1);
        const crease = Math.tanh((x - px) / 10);
        const fold = crease * 6.2 * grip * (0.25 + 0.75 * near);
        const y = base + wave * amp + fold;
        points.push({ x, y });
        energy += Math.abs(fold) * 0.002 + Math.abs(wave) * 0.0007;
      }

      rb.path.setAttribute("d", catmullRomPath(points));
    }

    energy = clamp(energy / ribbons.length, 0, 1);
    lastEnergy = lerp(lastEnergy, energy, 0.08);

    if (audio) {
      const ctx = audio.ctx;
      const on = soundIntent;
      const vol = clamp(0.014 + lastEnergy * 0.095 + vNorm * 0.04, 0, 0.14);
      const target = on ? vol : 0.0001;
      audio.master.gain.setTargetAtTime(target, ctx.currentTime, 0.06);

      const base = 140 + (px / view.w) * 180;
      const wobble = 1 + Math.sin(now / 1000) * 0.002;

      for (let i = 0; i < audio.voices.length; i++) {
        const voice = audio.voices[i];
        const f = base * voice.ratio * wobble;
        voice.osc.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
        const g = (0.11 - i * 0.018) * (0.25 + 0.75 * lastEnergy);
        voice.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.08);
      }

      const brighten = clamp(900 + 1400 * lastEnergy + 800 * vNorm, 700, 3200);
      audio.filter.frequency.setTargetAtTime(brighten, ctx.currentTime, 0.12);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
