(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function randomSeedString() {
    const buf = new Uint32Array(2);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(buf);
    else {
      buf[0] = (Math.random() * 2 ** 32) >>> 0;
      buf[1] = (Math.random() * 2 ** 32) >>> 0;
    }
    return `${buf[0].toString(36)}-${buf[1].toString(36)}`;
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore
    }
  }

  const STORAGE_KEY = "mr9-wvu:settings";

  /** @type {{n:number, focus:number, drift:number, noise:number, audioOn:boolean, seed:string, frozen:boolean}} */
  const state = {
    n: 24,
    focus: 0.55,
    drift: 0.42,
    noise: 0.18,
    audioOn: false,
    seed: randomSeedString(),
    frozen: false,
  };

  const stored = safeStorageGet(STORAGE_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (typeof parsed?.n === "number") state.n = clamp(parsed.n, 2, 64);
      if (typeof parsed?.focus === "number") state.focus = clamp(parsed.focus, 0, 1);
      if (typeof parsed?.drift === "number") state.drift = clamp(parsed.drift, 0, 1);
      if (typeof parsed?.noise === "number") state.noise = clamp(parsed.noise, 0, 1);
      if (typeof parsed?.audioOn === "boolean") state.audioOn = parsed.audioOn;
      if (typeof parsed?.seed === "string") state.seed = parsed.seed.slice(0, 64);
      if (typeof parsed?.frozen === "boolean") state.frozen = parsed.frozen;
    } catch {
      // ignore
    }
  }

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const ui = {
    n: $("n"),
    focus: $("focus"),
    drift: $("drift"),
    noise: $("noise"),
    nOut: $("nOut"),
    focusOut: $("focusOut"),
    driftOut: $("driftOut"),
    noiseOut: $("noiseOut"),
    seed: $("seed"),
    blend: $("blend"),
    reseed: $("reseed"),
    freeze: $("freeze"),
    audio: $("audio"),
  };

  /** @type {{f1:number,f2:number,f3:number,f4:number,v1:number,v2:number,v3:number,v4:number,p1:number,p2:number,p3:number,p4:number,hue:number,score:number,phase:number,note:number}[]} */
  let structures = [];

  /** @type {Float32Array} */
  let px = new Float32Array(0);
  /** @type {Float32Array} */
  let py = new Float32Array(0);
  /** @type {Float32Array} */
  let life = new Float32Array(0);

  let W = 1;
  let H = 1;
  let dpr = 1;
  let cx = 0;
  let cy = 0;
  let norm = 1;

  let pointerX = 0;
  let pointerY = 0;
  let impulse = 0;
  let impulseT = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    dpr = clamp(Math.floor((globalThis.devicePixelRatio || 1) * 100) / 100, 1, 2);

    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cx = W * 0.5;
    cy = H * 0.5;
    norm = Math.min(W, H) * 0.48;

    const targetCount = clamp(Math.floor((W * H) / 380), 1600, 5200);
    if (px.length !== targetCount) {
      px = new Float32Array(targetCount);
      py = new Float32Array(targetCount);
      life = new Float32Array(targetCount);
      for (let i = 0; i < targetCount; i++) {
        px[i] = Math.random() * W;
        py[i] = Math.random() * H;
        life[i] = Math.random();
      }
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#050510";
    ctx.fillRect(0, 0, W, H);
  }

  function buildStructures() {
    const rng = mulberry32(hashSeed(state.seed));
    const n = state.n;
    structures = [];

    // A scale that is consonant but not too sweet.
    const scale = [0, 2, 3, 7, 9, 10];

    for (let i = 0; i < n; i++) {
      const score = rng();
      const base = 0.7 + rng() * 2.2;
      const wob = 0.7 + rng() * 1.4;
      const hue = (rng() * 360 + i * 11.7) % 360;
      const note = scale[(i + Math.floor(rng() * 997)) % scale.length];
      structures.push({
        f1: base * (0.65 + rng() * 1.2),
        f2: base * (0.65 + rng() * 1.2),
        f3: base * (0.65 + rng() * 1.2),
        f4: base * (0.65 + rng() * 1.2),
        v1: wob * (0.25 + rng() * 0.95),
        v2: wob * (0.25 + rng() * 0.95),
        v3: wob * (0.25 + rng() * 0.95),
        v4: wob * (0.25 + rng() * 0.95),
        p1: rng() * Math.PI * 2,
        p2: rng() * Math.PI * 2,
        p3: rng() * Math.PI * 2,
        p4: rng() * Math.PI * 2,
        hue,
        score,
        phase: rng() * Math.PI * 2,
        note,
      });
    }

    ui.seed.textContent = state.seed;
  }

  function persist() {
    safeStorageSet(
      STORAGE_KEY,
      JSON.stringify({
        n: state.n,
        focus: state.focus,
        drift: state.drift,
        noise: state.noise,
        audioOn: state.audioOn,
        seed: state.seed,
        frozen: state.frozen,
      })
    );
  }

  function fmt01(x) {
    return (Math.round(x * 1000) / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  }

  function setFromState() {
    ui.n.value = String(state.n);
    ui.focus.value = String(state.focus);
    ui.drift.value = String(state.drift);
    ui.noise.value = String(state.noise);
    ui.nOut.value = String(state.n);
    ui.focusOut.value = fmt01(state.focus);
    ui.driftOut.value = fmt01(state.drift);
    ui.noiseOut.value = fmt01(state.noise);
    ui.seed.textContent = state.seed;
    ui.freeze.textContent = state.frozen ? "Unfreeze" : "Freeze";
  }

  class AudioEngine {
    constructor() {
      /** @type {AudioContext | null} */
      this.ac = null;
      /** @type {GainNode | null} */
      this.master = null;
      /** @type {{osc:OscillatorNode,gain:GainNode,filter:BiquadFilterNode}[]} */
      this.voices = [];
      this.ready = false;
    }

    get supported() {
      return !!(globalThis.AudioContext || globalThis.webkitAudioContext);
    }

    async ensure() {
      if (this.ready) return;
      const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Ctor) return;

      this.ac = new Ctor();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(this.ac.destination);

      const voiceCount = 5;
      for (let i = 0; i < voiceCount; i++) {
        const osc = this.ac.createOscillator();
        const filter = this.ac.createBiquadFilter();
        const gain = this.ac.createGain();
        osc.type = "triangle";
        filter.type = "lowpass";
        filter.frequency.value = 900 + i * 300;
        filter.Q.value = 0.5;
        gain.gain.value = 0.0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start();
        this.voices.push({ osc, gain, filter });
      }

      this.ready = true;
    }

    async setEnabled(on) {
      if (!on) {
        if (this.ac && this.ac.state !== "suspended") await this.ac.suspend();
        if (this.master) this.master.gain.setTargetAtTime(0.0, this.ac?.currentTime || 0, 0.05);
        return;
      }
      await this.ensure();
      if (!this.ac || !this.master) return;
      if (this.ac.state === "suspended") await this.ac.resume();
      this.master.gain.setTargetAtTime(0.12, this.ac.currentTime, 0.08);
    }

    update(top) {
      if (!state.audioOn) return;
      if (!this.ac || !this.master || !this.ready) return;
      if (this.ac.state !== "running") return;

      const now = this.ac.currentTime;
      const baseHz = 110;

      for (let i = 0; i < this.voices.length; i++) {
        const v = this.voices[i];
        const pick = top[i] || top[top.length - 1];
        const note = pick ? pick.note : 0;
        const w = pick ? pick.w : 0;
        const oct = i < 2 ? 0 : i < 4 ? 1 : 2;
        const detune = (i - 2) * 3.5;
        const freq = baseHz * 2 ** ((note + 12 * oct) / 12);
        v.osc.frequency.setTargetAtTime(freq, now, 0.12);
        v.osc.detune.setTargetAtTime(detune, now, 0.12);
        v.gain.gain.setTargetAtTime(0.018 * w, now, 0.15);
      }
    }
  }

  const audio = new AudioEngine();
  if (!audio.supported) {
    ui.audio.disabled = true;
    ui.audio.textContent = "Audio: unavailable";
  }

  function computeBlend(t) {
    const n = structures.length;
    const sharp = 0.25 + state.focus * 7.5;
    const driftAmt = state.drift * 0.28;

    /** @type {{i:number,w:number}[]} */
    const weights = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const s = structures[i];
      const wob = driftAmt * Math.sin(t * (0.00022 + i * 0.000001) + s.phase);
      const score = clamp(s.score + wob, 0, 1);
      const w = Math.exp((score - 0.5) * sharp * 2.0);
      weights.push({ i, w });
      sum += w;
    }

    for (let k = 0; k < weights.length; k++) weights[k].w /= sum || 1;
    weights.sort((a, b) => b.w - a.w);

    const K = Math.min(8, n);
    const top = weights.slice(0, K);
    let topSum = 0;
    for (const p of top) topSum += p.w;
    for (const p of top) p.w /= topSum || 1;

    let hue = 0;
    for (const p of top) hue += structures[p.i].hue * p.w;
    hue = (hue + 30 * Math.sin(t * 0.00012)) % 360;

    const labelParts = top
      .slice(0, 3)
      .map((p) => `${p.i + 1}:${Math.round(p.w * 100)}%`);
    ui.blend.textContent = `${labelParts.join(" ")}${n > 3 ? " …" : ""}`;

    /** @type {{i:number,w:number,note:number}[]} */
    const audioTop = top.slice(0, 5).map((p) => ({
      i: p.i,
      w: p.w,
      note: structures[p.i].note,
    }));

    return { top, hue, audioTop };
  }

  function flowAt(nx, ny, t, top) {
    let vx = 0;
    let vy = 0;
    for (let k = 0; k < top.length; k++) {
      const p = top[k];
      const s = structures[p.i];
      const w = p.w;

      const a1 = nx * s.f1 + t * s.v1 + s.p1;
      const a2 = ny * s.f2 - t * s.v2 + s.p2;
      const a3 = nx * s.f3 - t * s.v3 + s.p3;
      const a4 = ny * s.f4 + t * s.v4 + s.p4;

      vx += w * (Math.sin(a1) + Math.cos(a2));
      vy += w * (Math.cos(a3) - Math.sin(a4));
    }
    return { vx, vy };
  }

  function respawn(i) {
    px[i] = Math.random() * W;
    py[i] = Math.random() * H;
    life[i] = Math.random();
  }

  function step(now) {
    const t = now;

    if (!state.frozen) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `rgba(5, 5, 16, ${0.06 + state.noise * 0.05})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      const blend = computeBlend(t);
      const top = blend.top;

      const hue = blend.hue;
      const alpha = 0.065 + state.noise * 0.035;
      ctx.fillStyle = `hsla(${hue}, 88%, 72%, ${alpha})`;

      // Pointer impulse decays quickly.
      const imp = impulse * Math.exp(-(t - impulseT) / 420);
      const hasImpulse = imp > 0.002;
      const sigma = Math.min(W, H) * (0.16 + 0.22 * state.noise);
      const inv2s2 = 1 / (2 * sigma * sigma);

      const baseStep = (0.55 + state.noise * 1.15) * (norm / 240);

      for (let i = 0; i < px.length; i++) {
        let x = px[i];
        let y = py[i];

        const nx = (x - cx) / norm;
        const ny = (y - cy) / norm;
        const f = flowAt(nx, ny, t * 0.001, top);

        let vx = f.vx;
        let vy = f.vy;

        if (hasImpulse) {
          const dx = x - pointerX;
          const dy = y - pointerY;
          const g = Math.exp(-(dx * dx + dy * dy) * inv2s2);
          const swirl = imp * g * 6.2;
          vx += (-dy / (sigma + 1)) * swirl;
          vy += (dx / (sigma + 1)) * swirl;
        }

        x += vx * baseStep;
        y += vy * baseStep;

        life[i] += 0.0035 + state.noise * 0.006;

        if (x < -40 || y < -40 || x > W + 40 || y > H + 40 || life[i] > 1.0) {
          respawn(i);
          continue;
        }

        px[i] = x;
        py[i] = y;

        // Slight size variation without per-frame randomness.
        const s = 0.9 + 0.9 * Math.sin(i * 12.9898 + t * 0.0007);
        ctx.fillRect(x, y, s, s);
      }

      audio.update(blend.audioTop);
    }

    requestAnimationFrame(step);
  }

  function reseed() {
    state.seed = randomSeedString();
    buildStructures();
    for (let i = 0; i < px.length; i++) respawn(i);
    persist();
  }

  function toggleFreeze() {
    state.frozen = !state.frozen;
    ui.freeze.textContent = state.frozen ? "Unfreeze" : "Freeze";
    persist();
  }

  async function toggleAudio() {
    if (!audio.supported) return;
    state.audioOn = !state.audioOn;
    await audio.setEnabled(state.audioOn);
    ui.audio.textContent = state.audioOn ? "Audio: on" : "Audio: off";
    ui.audio.classList.toggle("pill--quiet", !state.audioOn);
    persist();
  }

  function hookInputs() {
    const onInput = () => {
      state.n = clamp(parseInt(ui.n.value, 10) || 24, 2, 64);
      state.focus = clamp(parseFloat(ui.focus.value) || 0.5, 0, 1);
      state.drift = clamp(parseFloat(ui.drift.value) || 0.4, 0, 1);
      state.noise = clamp(parseFloat(ui.noise.value) || 0.2, 0, 1);

      ui.nOut.value = String(state.n);
      ui.focusOut.value = fmt01(state.focus);
      ui.driftOut.value = fmt01(state.drift);
      ui.noiseOut.value = fmt01(state.noise);

      buildStructures();
      persist();
    };

    ui.n.addEventListener("input", onInput);
    ui.focus.addEventListener("input", onInput);
    ui.drift.addEventListener("input", onInput);
    ui.noise.addEventListener("input", onInput);

    ui.reseed.addEventListener("click", reseed);
    ui.freeze.addEventListener("click", toggleFreeze);
    ui.audio.addEventListener("click", toggleAudio);

    const onPointer = (ev) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = (ev.clientX - rect.left) * (W / rect.width);
      pointerY = (ev.clientY - rect.top) * (H / rect.height);
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener(
      "pointerdown",
      (ev) => {
        onPointer(ev);
        impulse = 1.0;
        impulseT = performance.now();
      },
      { passive: true }
    );
    window.addEventListener(
      "pointerup",
      () => {
        impulse = 0.0;
      },
      { passive: true }
    );

    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        toggleFreeze();
      } else if (ev.key === "r" || ev.key === "R") {
        reseed();
      } else if (ev.key === "a" || ev.key === "A") {
        toggleAudio();
      }
    });
  }

  // Boot
  setFromState();
  hookInputs();
  resize();
  buildStructures();

  ui.audio.textContent = state.audioOn ? "Audio: on" : "Audio: off";
  ui.audio.classList.toggle("pill--quiet", !state.audioOn);
  if (state.audioOn) audio.setEnabled(true);

  let resizeQueued = false;
  window.addEventListener(
    "resize",
    () => {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(() => {
        resizeQueued = false;
        resize();
      });
    },
    { passive: true }
  );

  requestAnimationFrame(step);
})();
