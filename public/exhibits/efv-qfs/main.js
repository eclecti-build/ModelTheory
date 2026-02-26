(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement | null} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctxMaybe = canvas?.getContext?.("2d", { alpha: false }) || null;
  if (!ctxMaybe) {
    document.body.innerHTML =
      '<div style="padding:16px;font:14px ui-monospace,monospace;color:#e8e8ed;background:#05050f;min-height:100vh;box-sizing:border-box">Canvas is not available in this browser.</div>';
    return;
  }
  const ctx = /** @type {CanvasRenderingContext2D} */ (ctxMaybe);

  const elSeed = /** @type {HTMLInputElement} */ ($("seed"));
  const elSources = /** @type {HTMLInputElement} */ ($("sources"));
  const elParticles = /** @type {HTMLInputElement} */ ($("particles"));
  const elCurl = /** @type {HTMLInputElement} */ ($("curl"));
  const elVisc = /** @type {HTMLInputElement} */ ($("visc"));
  const elTrails = /** @type {HTMLInputElement} */ ($("trails"));
  const elLabels = /** @type {HTMLInputElement} */ ($("labels"));

  const btnHelp = /** @type {HTMLButtonElement} */ ($("btnHelp"));
  const btnReset = /** @type {HTMLButtonElement} */ ($("btnReset"));
  const btnAudio = /** @type {HTMLButtonElement} */ ($("btnAudio"));
  const help = /** @type {HTMLElement} */ ($("help"));
  const btnCloseHelp = /** @type {HTMLButtonElement} */ ($("btnCloseHelp"));

  const LS_KEY = "efv-qfs:v1";

  /** @type {{seed: string, sources: number, particles: number, curl: number, visc: number, trails: boolean, labels: boolean}} */
  const DEFAULTS = {
    seed: "touch to begin",
    sources: 12,
    particles: 2600,
    curl: 0.35,
    visc: 0.965,
    trails: true,
    labels: false,
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash32(str) {
    // FNV-1a
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function makeRng(seedU32) {
    let s = seedU32 >>> 0;
    return () => {
      // xorshift32
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return { ...DEFAULTS };
      const v = JSON.parse(raw);
      return {
        seed: typeof v.seed === "string" ? v.seed : DEFAULTS.seed,
        sources: Number.isFinite(v.sources) ? clamp(v.sources, 3, 32) : DEFAULTS.sources,
        particles: Number.isFinite(v.particles) ? clamp(v.particles, 300, 7000) : DEFAULTS.particles,
        curl: Number.isFinite(v.curl) ? clamp(v.curl, 0, 1) : DEFAULTS.curl,
        visc: Number.isFinite(v.visc) ? clamp(v.visc, 0.75, 0.999) : DEFAULTS.visc,
        trails: typeof v.trails === "boolean" ? v.trails : DEFAULTS.trails,
        labels: typeof v.labels === "boolean" ? v.labels : DEFAULTS.labels,
      };
    } catch {
      return { ...DEFAULTS };
    }
  }

  /** @param {ReturnType<typeof loadState>} state */
  function saveState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  let W = 0;
  let H = 0;
  let DPR = 1;

  function resize() {
    DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(canvas.clientWidth));
    H = Math.max(1, Math.floor(canvas.clientHeight));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  /** @typedef {{x:number,y:number,q:number, born:number}} Source */
  /** @typedef {{x:number,y:number,vx:number,vy:number,age:number, hue:number}} Particle */

  /** @type {Source[]} */
  let baseSources = [];
  /** @type {Source[]} */
  let extraSources = [];
  /** @type {Particle[]} */
  let particles = [];

  const state = loadState();

  elSeed.value = state.seed;
  elSources.value = String(state.sources);
  elParticles.value = String(state.particles);
  elCurl.value = String(state.curl);
  elVisc.value = String(state.visc);
  elTrails.checked = state.trails;
  elLabels.checked = state.labels;

  function getAllSources() {
    return baseSources.concat(extraSources);
  }

  function buildBaseSources() {
    const seed = elSeed.value.trim() || DEFAULTS.seed;
    const n = Number(elSources.value) | 0;
    const rng = makeRng(hash32(seed));
    /** @type {Source[]} */
    const out = [];

    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(rng());
      const a = rng() * Math.PI * 2;
      const x = 0.5 + Math.cos(a) * r * 0.42 + (rng() - 0.5) * 0.03;
      const y = 0.5 + Math.sin(a) * r * 0.42 + (rng() - 0.5) * 0.03;
      const q = (rng() < 0.5 ? -1 : 1) * (0.7 + rng() * 1.3);
      out.push({ x, y, q, born: performance.now() });
    }

    baseSources = out;
  }

  function resetSources() {
    extraSources = [];
    buildBaseSources();
  }

  function spawnParticle(rng) {
    const edge = rng();
    let x = 0, y = 0;
    if (edge < 0.25) { x = -10; y = rng() * H; }
    else if (edge < 0.50) { x = W + 10; y = rng() * H; }
    else if (edge < 0.75) { x = rng() * W; y = -10; }
    else { x = rng() * W; y = H + 10; }

    const hue = (rng() * 360) | 0;
    return { x, y, vx: 0, vy: 0, age: 0, hue };
  }

  function rebuildParticles(keepMotion) {
    const seed = elSeed.value.trim() || DEFAULTS.seed;
    const rng = makeRng(hash32(seed) ^ 0x9e3779b9);
    const target = Number(elParticles.value) | 0;
    /** @type {Particle[]} */
    const out = [];
    for (let i = 0; i < target; i++) {
      if (keepMotion && particles[i]) {
        out.push(particles[i]);
      } else {
        out.push(spawnParticle(rng));
      }
    }
    particles = out;
  }

  function fieldAt(x, y, sources, curl) {
    // x,y in pixels. sources normalized.
    let fx = 0;
    let fy = 0;
    const soft = 90; // px^2
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const sx = s.x * W;
      const sy = s.y * H;
      const dx = x - sx;
      const dy = y - sy;
      const r2 = dx * dx + dy * dy + soft;
      const inv = s.q / r2;
      fx += dx * inv;
      fy += dy * inv;
    }

    // Blend between radial and rotated (curl) to create eddies.
    const rx = fx;
    const ry = fy;
    const cx = -ry;
    const cy = rx;
    fx = lerp(rx, cx, curl);
    fy = lerp(ry, cy, curl);

    return { fx, fy };
  }

  let raf = 0;
  let lastT = performance.now();
  let t0 = lastT;

  function setHelp(open) {
    help.dataset.open = open ? "true" : "false";
    help.setAttribute("aria-hidden", open ? "false" : "true");
    btnHelp.setAttribute("aria-pressed", open ? "true" : "false");
  }

  btnHelp.addEventListener("click", () => setHelp(help.dataset.open !== "true"));
  btnCloseHelp.addEventListener("click", () => setHelp(false));
  help.addEventListener("click", (e) => {
    if (e.target === help) setHelp(false);
  });

  btnReset.addEventListener("click", () => {
    resetSources();
    rebuildParticles(false);
  });

  // Audio (opt-in)
  /** @type {AudioContext | null} */
  let audioCtx = null;
  /** @type {GainNode | null} */
  let audioGain = null;
  /** @type {BiquadFilterNode | null} */
  let audioFilter = null;
  /** @type {OscillatorNode[] | null} */
  let audioOsc = null;
  let audioOn = false;
  let audioEnergy = 0;

  function audioSupported() {
    return typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function";
  }

  function ensureAudio() {
    if (audioCtx) return true;
    if (!audioSupported()) return false;
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    audioGain = audioCtx.createGain();
    audioGain.gain.value = 0.0;

    audioFilter = audioCtx.createBiquadFilter();
    audioFilter.type = "lowpass";
    audioFilter.frequency.value = 800;
    audioFilter.Q.value = 0.6;

    audioGain.connect(audioFilter);
    audioFilter.connect(audioCtx.destination);

    const o1 = audioCtx.createOscillator();
    const o2 = audioCtx.createOscillator();
    o1.type = "sine";
    o2.type = "triangle";
    o1.frequency.value = 110;
    o2.frequency.value = 220;
    o2.detune.value = 7;
    o1.connect(audioGain);
    o2.connect(audioGain);
    o1.start();
    o2.start();
    audioOsc = [o1, o2];
    return true;
  }

  function setAudio(on) {
    if (on) {
      if (!ensureAudio()) {
        btnAudio.textContent = "Audio unavailable";
        btnAudio.setAttribute("aria-pressed", "false");
        audioOn = false;
        return;
      }
      audioCtx.resume?.();
      audioOn = true;
      btnAudio.textContent = "Audio on";
      btnAudio.setAttribute("aria-pressed", "true");
    } else {
      audioOn = false;
      btnAudio.textContent = "Audio off";
      btnAudio.setAttribute("aria-pressed", "false");
      if (audioGain) audioGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.02);
    }
  }

  btnAudio.addEventListener("click", () => setAudio(!audioOn));

  function handleSeedCommit() {
    resetSources();
    rebuildParticles(false);
  }

  let seedTimer = 0;
  elSeed.addEventListener("input", () => {
    window.clearTimeout(seedTimer);
    seedTimer = window.setTimeout(handleSeedCommit, 200);
  });

  elSources.addEventListener("input", () => {
    buildBaseSources();
  });
  elSources.addEventListener("change", () => {
    buildBaseSources();
  });

  elParticles.addEventListener("input", () => rebuildParticles(true));
  elParticles.addEventListener("change", () => rebuildParticles(true));

  function commitUIToState() {
    state.seed = elSeed.value;
    state.sources = Number(elSources.value) | 0;
    state.particles = Number(elParticles.value) | 0;
    state.curl = Number(elCurl.value);
    state.visc = Number(elVisc.value);
    state.trails = !!elTrails.checked;
    state.labels = !!elLabels.checked;
    saveState(state);
  }

  for (const el of [elCurl, elVisc]) {
    el.addEventListener("input", commitUIToState);
    el.addEventListener("change", commitUIToState);
  }
  for (const el of [elTrails, elLabels]) {
    el.addEventListener("change", commitUIToState);
  }
  for (const el of [elSeed, elSources, elParticles]) {
    el.addEventListener("change", commitUIToState);
  }

  // Interaction
  document.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("pointerdown", (e) => {
    // Avoid accidental page scrolling on touch.
    canvas.setPointerCapture?.(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);

    const qSign = e.shiftKey ? -1 : 1;
    const strength = e.altKey ? 3.0 : 1.4;

    extraSources.push({
      x: x / rect.width,
      y: y / rect.height,
      q: qSign * strength,
      born: performance.now(),
    });

    if (!audioOn && (e.pointerType === "mouse" || e.pointerType === "touch" || e.pointerType === "pen")) {
      // This does not turn audio on, it only primes the context so the toggle feels instant.
      ensureAudio();
    }
  });

  window.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    const typing =
      active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.getAttribute("contenteditable") === "true");
    if (typing) return;

    const k = e.key;
    if (k === "?" || (k === "/" && e.shiftKey)) {
      e.preventDefault();
      setHelp(help.dataset.open !== "true");
      return;
    }
    if (k === "r" || k === "R") {
      e.preventDefault();
      resetSources();
      rebuildParticles(false);
      return;
    }
    if (k === "a" || k === "A") {
      e.preventDefault();
      setAudio(!audioOn);
      return;
    }
    if (k === "t" || k === "T") {
      e.preventDefault();
      elTrails.checked = !elTrails.checked;
      commitUIToState();
      return;
    }
    if (k === "l" || k === "L") {
      e.preventDefault();
      elLabels.checked = !elLabels.checked;
      commitUIToState();
      return;
    }
  });

  function drawSources(now, sources) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const x = s.x * W;
      const y = s.y * H;
      const age = clamp((now - s.born) / 600, 0, 1);
      const r = 7 + age * 12;
      const glow = 0.25 + 0.45 * age;
      const col = s.q >= 0 ? "122,240,255" : "255,107,143";

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${col},${glow})`;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${col},${0.9})`;
      ctx.fill();

      if (elLabels.checked) {
        ctx.font = "12px " + getComputedStyle(document.documentElement).getPropertyValue("--mono");
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(232,232,237,.85)";
        const sign = s.q >= 0 ? "+" : "-";
        ctx.fillText(sign, x, y - 18);
      }
    }
    ctx.restore();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = clamp((now - lastT) / 1000, 0.001, 0.033);
    lastT = now;

    const curl = Number(elCurl.value);
    const visc = Number(elVisc.value);
    const sources = getAllSources();

    // Fade
    if (elTrails.checked) {
      ctx.fillStyle = "rgba(5,5,15,0.08)";
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = "rgba(5,5,15,1)";
      ctx.fillRect(0, 0, W, H);
    }

    // Motion
    let energy = 0;
    const speedScale = 820;
    const rng = makeRng((hash32(elSeed.value || DEFAULTS.seed) ^ 0x85ebca6b) >>> 0);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.age += dt;

      const { fx, fy } = fieldAt(p.x, p.y, sources, curl);
      p.vx += fx * dt * speedScale;
      p.vy += fy * dt * speedScale;
      p.vx *= visc;
      p.vy *= visc;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const sp = Math.hypot(p.vx, p.vy);
      energy += sp;

      // Recycle if too slow, too old, or far out.
      if (p.age > 14 || sp < 1.2 || p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80) {
        particles[i] = spawnParticle(rng);
        continue;
      }

      const hue = (p.hue + (now - t0) * 0.012 + sp * 0.06) % 360;
      const a = elTrails.checked ? 0.13 : 0.22;
      ctx.strokeStyle = `hsla(${hue}, 92%, 62%, ${a})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * dt * 0.9, p.y - p.vy * dt * 0.9);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = "source-over";

    if (sources.length && (elLabels.checked || extraSources.length)) {
      drawSources(now, sources);
    }

    // Audio mapping
    const avg = energy / Math.max(1, particles.length);
    audioEnergy = lerp(audioEnergy, avg, 0.07);
    if (audioOn && audioCtx && audioGain && audioFilter && audioOsc) {
      const t = audioCtx.currentTime;
      const gain = clamp((audioEnergy / 240) ** 1.35, 0, 0.22);
      const base = 55 + clamp(audioEnergy * 0.55, 0, 420);
      const cutoff = 260 + clamp(audioEnergy * 4.6, 0, 4200);

      audioGain.gain.setTargetAtTime(gain, t, 0.03);
      audioFilter.frequency.setTargetAtTime(cutoff, t, 0.05);
      audioOsc[0].frequency.setTargetAtTime(base, t, 0.04);
      audioOsc[1].frequency.setTargetAtTime(base * 2, t, 0.04);
      audioOsc[1].detune.setTargetAtTime(6 + clamp(curl * 40, 0, 40), t, 0.06);
    }

    // Persist UI state occasionally (cheap, debounced by time)
    if ((now | 0) % 1000 < 17) commitUIToState();
  }

  // Init
  resize();
  window.addEventListener("resize", () => {
    resize();
    rebuildParticles(true);
  });

  resetSources();
  rebuildParticles(false);

  ctx.fillStyle = "rgba(5,5,15,1)";
  ctx.fillRect(0, 0, W, H);
  setHelp(false);
  loop(performance.now());
})();
