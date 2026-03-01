/* Small Worlds
   A seeded flow field you can stir and plant.
*/

(() => {
  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const hud = $(".hud");

  const seedText = /** @type {HTMLElement} */ ($("#seedText"));
  const modeText = /** @type {HTMLElement} */ ($("#modeText"));
  const energyText = /** @type {HTMLElement} */ ($("#energyText"));
  const memoryList = /** @type {HTMLElement} */ ($("#memoryList"));

  const audioBtn = /** @type {HTMLButtonElement} */ ($("#audioBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("#resetBtn"));

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const prefersReducedMotion = matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const MODES = [
    { id: "drift", label: "drift" },
    { id: "orbit", label: "orbit" },
    { id: "pulse", label: "pulse" },
  ];

  const LS_KEY = "mt_3wb6xb_smallWorlds_v1";

  /** @typedef {{ x:number, y:number, vx:number, vy:number, hue:number }} Particle */
  /** @typedef {{ x:number, y:number, s:number, born:number }} Plant */
  /** @typedef {{ x:number, y:number, sx:number, sy:number, ttl:number }} Impulse */

  /** @type {Particle[]} */
  let particles = [];
  /** @type {Plant[]} */
  let plants = [];
  /** @type {Impulse[]} */
  let impulses = [];

  let w = 0;
  let h = 0;
  let dpr = 1;
  let t = 0;
  let lastNow = performance.now();
  let paused = false;
  let uiHidden = false;
  let pointerDown = false;

  let pointerX = 0;
  let pointerY = 0;
  let pointerVX = 0;
  let pointerVY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let downX = 0;
  let downY = 0;
  let moved = false;

  let modeIndex = 0;
  let seed = "";
  let energy = 0;
  let energyTarget = 0;

  /** @type {{ r:()=>number, u:(a:number,b:number)=>number, i:(a:number,b:number)=>number }} */
  let rng = makeRng("init");
  /** @type {{ f:number[], s:number[], speed:number, drag:number, ink:number, hue0:number, hueW:number, centerPull:number }} */
  let params = makeParams(rng);

  // Audio
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {GainNode | null} */
  let ambienceGain = null;
  /** @type {BiquadFilterNode | null} */
  let ambienceFilter = null;
  /** @type {boolean} */
  let audioOn = false;

  function safeClamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function makeRng(seedStr) {
    const seedFn = xmur3(seedStr);
    const a = seedFn();
    const b = seedFn();
    const c = seedFn();
    const d = seedFn();
    const r = sfc32(a, b, c, d);
    return {
      r,
      u: (min, max) => min + (max - min) * r(),
      i: (min, max) => Math.floor(min + (max - min + 1) * r()),
    };
  }

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0;
      b >>>= 0;
      c >>>= 0;
      d >>>= 0;
      let t0 = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t0 = (t0 + d) | 0;
      c = (c + t0) | 0;
      return (t0 >>> 0) / 4294967296;
    };
  }

  function makeParams(r) {
    const f = [
      r.u(0.8, 2.4),
      r.u(0.8, 2.4),
      r.u(0.8, 2.4),
      r.u(0.8, 2.4),
    ];
    const s = [
      r.u(0.14, 0.44),
      r.u(0.12, 0.40),
      r.u(0.10, 0.36),
      r.u(0.12, 0.42),
    ];
    return {
      f,
      s,
      speed: r.u(0.85, 1.35),
      drag: r.u(0.86, 0.93),
      ink: r.u(0.05, 0.11),
      hue0: r.u(190, 230),
      hueW: r.u(40, 80),
      centerPull: r.u(0.002, 0.011),
    };
  }

  function randomSeed() {
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    let out = "";
    for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return null;
      return s;
    } catch {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function getMemory() {
    const st = loadState();
    const arr = Array.isArray(st?.memory) ? st.memory : [];
    return arr.filter((x) => typeof x === "string").slice(0, 12);
  }

  function pushMemory(s) {
    const mem = getMemory();
    const next = [s, ...mem.filter((x) => x !== s)].slice(0, 10);
    const st = loadState() ?? {};
    st.memory = next;
    st.seed = s;
    st.modeIndex = modeIndex;
    saveState(st);
    renderMemory(next);
  }

  function renderMemory(mem) {
    memoryList.innerHTML = "";
    for (const s of mem) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = s;
      b.title = "Load seed";
      b.addEventListener("click", () => reseed(s));
      memoryList.appendChild(b);
    }
  }

  function setMode(i) {
    modeIndex = ((i % MODES.length) + MODES.length) % MODES.length;
    const st = loadState() ?? {};
    st.modeIndex = modeIndex;
    saveState(st);
  }

  function reseed(s) {
    seed = (s || randomSeed()).toLowerCase();
    rng = makeRng(seed);
    params = makeParams(rng);
    plants = [];
    impulses = [];
    energy = 0;
    energyTarget = 0;
    initParticles();
    pushMemory(seed);
    updateHud();
  }

  function initParticles() {
    const base = Math.floor((w * h) / (prefersReducedMotion ? 1200 : 650));
    const n = safeClamp(base, 900, prefersReducedMotion ? 2200 : 5200);
    particles = new Array(n);
    for (let i = 0; i < n; i++) {
      particles[i] = {
        x: rng.u(0, w),
        y: rng.u(0, h),
        vx: rng.u(-0.2, 0.2),
        vy: rng.u(-0.2, 0.2),
        hue: rng.u(0, 1),
      };
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = safeClamp(Math.floor((window.devicePixelRatio || 1) * 100) / 100, 1, 2.5);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initParticles();
  }

  function field(x, y, time) {
    const s = Math.min(w, h);
    const nx = (x - w * 0.5) / s;
    const ny = (y - h * 0.5) / s;

    const a =
      Math.sin(nx * params.f[0] * 4.6 + time * params.s[0]) +
      Math.cos(ny * params.f[1] * 4.2 - time * params.s[1]);
    const b =
      Math.cos(nx * params.f[2] * 4.1 - time * params.s[2]) -
      Math.sin(ny * params.f[3] * 4.7 + time * params.s[3]);

    let vx = a;
    let vy = b;

    // center pull keeps things together
    vx += -nx * (params.centerPull * s);
    vy += -ny * (params.centerPull * s);

    // plants add local curl
    for (let i = 0; i < plants.length; i++) {
      const p = plants[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const r2 = dx * dx + dy * dy + 90;
      const k = p.s / r2;
      vx += (-dy * k) * 120;
      vy += (dx * k) * 120;
    }

    // impulses are short lived stirs
    for (let i = 0; i < impulses.length; i++) {
      const im = impulses[i];
      const dx = x - im.x;
      const dy = y - im.y;
      const r2 = dx * dx + dy * dy + 60;
      const k = im.ttl / r2;
      vx += (im.sx * k) * 260;
      vy += (im.sy * k) * 260;
    }

    const mode = MODES[modeIndex]?.id ?? "drift";
    if (mode === "orbit") {
      const cx = x - w * 0.5;
      const cy = y - h * 0.5;
      const rr = (cx * cx + cy * cy + 1) ** 0.5;
      const oo = 0.18 + 0.12 * Math.sin(time * 0.35);
      vx += (-cy / rr) * oo * 140;
      vy += (cx / rr) * oo * 140;
    } else if (mode === "pulse") {
      const rr = Math.sqrt(nx * nx + ny * ny);
      const m = 0.85 + 0.35 * Math.sin(time * 0.9 + rr * 9.0);
      vx *= m;
      vy *= m;
    }

    return [vx, vy];
  }

  function step(dt) {
    energyTarget *= Math.pow(0.2, dt); // gentle decay
    energy += (energyTarget - energy) * (1 - Math.pow(0.0006, dt));

    // update impulses ttl
    for (let i = impulses.length - 1; i >= 0; i--) {
      impulses[i].ttl -= dt * 1.2;
      if (impulses[i].ttl <= 0) impulses.splice(i, 1);
    }

    const speed = params.speed * (prefersReducedMotion ? 0.72 : 1);
    const drag = params.drag;
    const time = t;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const px = p.x;
      const py = p.y;
      const v = field(px, py, time);

      p.vx = (p.vx + v[0] * speed * dt) * drag;
      p.vy = (p.vy + v[1] * speed * dt) * drag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // wrap
      if (p.x < -10) p.x = w + 10;
      if (p.x > w + 10) p.x = -10;
      if (p.y < -10) p.y = h + 10;
      if (p.y > h + 10) p.y = -10;

      // small jitter to avoid lock-in
      if ((i & 255) === 0 && rng.r() < 0.02) {
        p.vx += rng.u(-12, 12) * dt;
        p.vy += rng.u(-12, 12) * dt;
      }

      // keep hue drifting
      p.hue = (p.hue + 0.003 * dt) % 1;
    }
  }

  function draw(dt) {
    const fade = prefersReducedMotion ? 0.16 : 0.085;
    ctx.fillStyle = `rgba(7, 9, 15, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    const mode = MODES[modeIndex]?.id ?? "drift";
    const hue = params.hue0 + params.hueW * Math.sin(t * 0.12 + (modeIndex + 1) * 0.7);
    const alpha = safeClamp(params.ink + energy * 0.055, 0.04, 0.17);
    ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 88%, 70%, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    const stride = prefersReducedMotion ? 2 : 1;
    ctx.beginPath();
    for (let i = 0; i < particles.length; i += stride) {
      const p = particles[i];
      const x0 = p.x - p.vx * dt;
      const y0 = p.y - p.vy * dt;
      ctx.moveTo(x0, y0);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // plants
    if (plants.length) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < plants.length; i++) {
        const p = plants[i];
        const age = (performance.now() - p.born) / 1000;
        const r = safeClamp(6 + p.s * 0.02 + age * 2.6, 6, 28);
        const a = safeClamp(0.16 - age * 0.02, 0.03, 0.16);
        ctx.fillStyle = `rgba(146, 204, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // pointer hint
    if (pointerDown) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(245, 246, 255, ${safeClamp(0.06 + energy * 0.08, 0.04, 0.22)})`;
      ctx.beginPath();
      ctx.arc(pointerX, pointerY, 12 + energy * 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // audio ambience reacts to energy
    if (audioOn) updateAmbience();

    // HUD refresh is cheap but do it at low cadence
    if ((Math.floor(t * 8) & 3) === 0) updateHud();
  }

  function updateHud() {
    seedText.textContent = seed || "…";
    modeText.textContent = MODES[modeIndex]?.label ?? "drift";
    energyText.textContent = `${Math.round(energy * 100)}%`;
  }

  function addImpulse(x, y, vx, vy) {
    const v = Math.hypot(vx, vy);
    const mag = safeClamp(v * 0.0025, 0, 1);
    impulses.push({
      x,
      y,
      sx: vx * 0.006,
      sy: vy * 0.006,
      ttl: 1.0 + mag * 1.6,
    });
    if (impulses.length > 42) impulses.splice(0, impulses.length - 42);
    energyTarget = safeClamp(energyTarget + mag * 0.6, 0, 1);
  }

  function plant(x, y, strength = 1) {
    const s = safeClamp(220 * strength + rng.u(-40, 40), 80, 360);
    plants.push({ x, y, s, born: performance.now() });
    if (plants.length > 14) plants.shift();
    energyTarget = safeClamp(energyTarget + 0.35, 0, 1);
    if (audioOn) playPlantSound(x, y, s);
  }

  function clearField() {
    plants = [];
    impulses = [];
    energyTarget = 0;
  }

  function animate(now) {
    const dt = Math.min(0.032, (now - lastNow) / 1000);
    lastNow = now;
    if (!paused) {
      t += dt;
      step(dt);
    }
    draw(dt);
    requestAnimationFrame(animate);
  }

  function setHudHidden(next) {
    uiHidden = next;
    hud?.classList.toggle("is-hidden", uiHidden);
  }

  // Input
  function getCanvasPos(ev) {
    const r = canvas.getBoundingClientRect();
    const x = safeClamp(ev.clientX - r.left, 0, r.width);
    const y = safeClamp(ev.clientY - r.top, 0, r.height);
    return [x, y];
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    pointerDown = true;
    moved = false;
    const [x, y] = getCanvasPos(ev);
    pointerX = x;
    pointerY = y;
    downX = x;
    downY = y;
    lastPointerX = x;
    lastPointerY = y;
  });

  canvas.addEventListener("pointermove", (ev) => {
    const [x, y] = getCanvasPos(ev);
    pointerVX = x - lastPointerX;
    pointerVY = y - lastPointerY;
    pointerX = x;
    pointerY = y;
    lastPointerX = x;
    lastPointerY = y;

    if (!pointerDown) return;
    if (Math.hypot(x - downX, y - downY) > 6) moved = true;

    const v = Math.hypot(pointerVX, pointerVY);
    if (v > 0.8) addImpulse(x, y, pointerVX, pointerVY);
  });

  canvas.addEventListener("pointerup", (ev) => {
    pointerDown = false;
    const [x, y] = getCanvasPos(ev);
    const tap = !moved && Math.hypot(x - downX, y - downY) < 10;
    if (tap) plant(x, y, 1);
  });

  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if (k === "r") {
      reseed(randomSeed());
    } else if (k === "p") {
      paused = !paused;
      updateHud();
    } else if (k === "c") {
      clearField();
    } else if (k === "h") {
      setHudHidden(!uiHidden);
    } else if (k === "m") {
      setMode(modeIndex + 1);
      updateHud();
    }
  });

  resetBtn?.addEventListener("click", () => {
    reseed(randomSeed());
  });

  // Audio
  function setupAudio() {
    if (ac) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();

    master = ac.createGain();
    master.gain.value = 0.85;

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.01;
    comp.release.value = 0.18;

    master.connect(comp);
    comp.connect(ac.destination);

    // ambience
    ambienceGain = ac.createGain();
    ambienceGain.gain.value = 0.0;
    ambienceFilter = ac.createBiquadFilter();
    ambienceFilter.type = "lowpass";
    ambienceFilter.frequency.value = 420;
    ambienceFilter.Q.value = 0.7;

    const noise = makeNoiseSource(ac);
    noise.connect(ambienceFilter);
    ambienceFilter.connect(ambienceGain);
    ambienceGain.connect(master);
    noise.start();
  }

  function makeNoiseSource(ac0) {
    const sr = ac0.sampleRate;
    const len = Math.floor(sr * 1.0);
    const buf = ac0.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.985 * last + 0.015 * white;
      data[i] = last;
    }
    const src = ac0.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    return src;
  }

  function toggleAudio() {
    setupAudio();
    if (!ac || !master) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    audioOn = !audioOn;
    audioBtn.textContent = audioOn ? "Mute sound" : "Enable sound";
    const g = audioOn ? 0.85 : 0.0;
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(g, now, 0.03);
  }

  audioBtn?.addEventListener("click", () => {
    toggleAudio();
  });

  function quantizeFreq(x, y) {
    const steps = [0, 2, 4, 7, 9];
    const pos = (x / Math.max(1, w)) * 0.85 + (1 - y / Math.max(1, h)) * 0.55;
    const oct = Math.floor(pos * 2.4);
    const idx = safeClamp(Math.floor((pos * 10) % steps.length), 0, steps.length - 1);
    const midi = 45 + oct * 12 + steps[idx];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function playPlantSound(x, y, s) {
    if (!ac || !master) return;
    const now = ac.currentTime;
    const freq = quantizeFreq(x, y);

    const g = ac.createGain();
    g.gain.value = 0.0;
    const p = ac.createStereoPanner();
    p.pan.value = safeClamp((x / Math.max(1, w)) * 2 - 1, -1, 1);

    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = safeClamp(freq * 1.8, 180, 2600);
    f.Q.value = safeClamp(0.8 + (s / 360) * 6, 0.7, 7.5);

    const o1 = ac.createOscillator();
    o1.type = "sine";
    o1.frequency.value = freq;

    const o2 = ac.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = freq * (1.005 + rng.u(-0.001, 0.001));

    const voice = ac.createGain();
    voice.gain.value = 0.0;

    o1.connect(voice);
    o2.connect(voice);
    voice.connect(f);
    f.connect(p);
    p.connect(g);
    g.connect(master);

    const amp = safeClamp(0.04 + energy * 0.12, 0.03, 0.18);
    const att = 0.005;
    const dec = safeClamp(0.18 + (s / 360) * 0.55, 0.18, 0.78);

    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(amp, now + att);
    g.gain.exponentialRampToValueAtTime(0.0008, now + att + dec);

    const bend = safeClamp(1 + (modeIndex - 1) * 0.02, 0.95, 1.05);
    o1.frequency.setValueAtTime(freq * bend, now);
    o1.frequency.exponentialRampToValueAtTime(freq, now + dec);
    o2.frequency.setValueAtTime(freq * 2, now);
    o2.frequency.exponentialRampToValueAtTime(freq * (1.5 + rng.u(-0.02, 0.02)), now + 0.12);

    o1.start(now);
    o2.start(now);
    o1.stop(now + att + dec + 0.06);
    o2.stop(now + att + dec + 0.06);
  }

  function updateAmbience() {
    if (!ac || !ambienceGain || !ambienceFilter) return;
    const now = ac.currentTime;
    const target = safeClamp(0.012 + energy * 0.08, 0.0, 0.09);
    ambienceGain.gain.setTargetAtTime(target, now, 0.08);
    const f = safeClamp(260 + energy * 1400, 240, 1900);
    ambienceFilter.frequency.setTargetAtTime(f, now, 0.1);
  }

  // Boot
  function boot() {
    resize();
    const st = loadState();
    if (typeof st?.modeIndex === "number") setMode(st.modeIndex);
    const initial = typeof st?.seed === "string" ? st.seed : randomSeed();
    renderMemory(getMemory());
    reseed(initial);
    updateHud();
    requestAnimationFrame(animate);
  }

  window.addEventListener("resize", () => resize(), { passive: true });
  boot();
})();

