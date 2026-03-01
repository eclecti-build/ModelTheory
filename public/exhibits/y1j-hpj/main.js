(() => {
  const svg = document.getElementById("score");
  const gGrain = document.getElementById("paperGrain");
  const gStaves = document.getElementById("staves");
  const gRibbons = document.getElementById("ribbons");
  const gNotes = document.getElementById("notes");
  const gCaption = document.getElementById("caption");

  const startBtn = document.getElementById("startAudio");
  const shuffleBtn = document.getElementById("shuffle");
  const statusEl = document.getElementById("status");
  const tempoFill = document.getElementById("tempoFill");
  const densFill = document.getElementById("densFill");
  const briteFill = document.getElementById("briteFill");

  if (!svg || !gGrain || !gStaves || !gRibbons || !gNotes || !gCaption) return;

  const W = 1000;
  const H = 700;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    return () => {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFromString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function newSeed() {
    const a = crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : (Math.random() * 2 ** 32) >>> 0;
    const b = Date.now() >>> 0;
    return (a ^ b) >>> 0;
  }

  const SEED_KEY = "y1j-hpj.seed.v1";
  const MODE_KEY = "y1j-hpj.mode.v1";
  const savedSeed = Number(localStorage.getItem(SEED_KEY));
  let seed = Number.isFinite(savedSeed) ? savedSeed : newSeed();
  localStorage.setItem(SEED_KEY, String(seed));

  const MODES = [
    { name: "A", steps: [0, 3, 5, 7, 10] },
    { name: "B", steps: [0, 2, 5, 7, 9] },
    { name: "C", steps: [0, 2, 3, 7, 8] },
    { name: "D", steps: [0, 1, 5, 6, 10] },
    { name: "E", steps: [0, 4, 6, 7, 11] },
    { name: "F", steps: [0, 2, 4, 6, 8, 10] },
  ];

  const savedMode = Number(localStorage.getItem(MODE_KEY));
  let modeIndex = Number.isFinite(savedMode) ? Math.max(0, Math.min(MODES.length - 1, savedMode | 0)) : 2;
  localStorage.setItem(MODE_KEY, String(modeIndex));

  const pointer = { x: 0.55, y: 0.45, active: false };
  let lastMoveAt = performance.now();

  function onPointerMove(e) {
    const rect = svg.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    pointer.x = clamp01(x);
    pointer.y = clamp01(y);
    pointer.active = true;
    lastMoveAt = performance.now();
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });

  window.addEventListener(
    "pointerleave",
    () => {
      pointer.active = false;
    },
    { passive: true },
  );

  window.addEventListener(
    "blur",
    () => {
      pointer.active = false;
    },
    { passive: true },
  );

  function el(name, attrs = {}) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  let rng = mulberry32(seed);

  function buildPaper() {
    clear(gGrain);
    const count = 460;
    for (let i = 0; i < count; i++) {
      const cx = rng() * W;
      const cy = rng() * H;
      const r = lerp(0.35, 1.25, rng());
      const o = lerp(0.02, 0.06, rng());
      const c = rng() < 0.6 ? "rgba(26,27,31,0.36)" : "rgba(217,93,57,0.25)";
      gGrain.appendChild(el("circle", { cx, cy, r, fill: c, opacity: o }));
    }
  }

  function buildStaves() {
    clear(gStaves);
    const marginX = 64;
    const blocks = 5;
    const gapY = 92;
    for (let b = 0; b < blocks; b++) {
      const y0 = 86 + b * gapY;
      for (let i = 0; i < 5; i++) {
        const y = y0 + i * 10.8 + (rng() - 0.5) * 0.6;
        gStaves.appendChild(
          el("line", {
            x1: marginX,
            x2: W - marginX,
            y1: y,
            y2: y,
            stroke: "rgba(26,27,31,0.14)",
            "stroke-width": 1,
            "stroke-linecap": "round",
          }),
        );
      }
    }
  }

  function buildCaption() {
    clear(gCaption);
    const t = el("text", {
      x: 64,
      y: H - 34,
      fill: "rgba(26,27,31,0.52)",
      "font-size": 13,
      "font-weight": 600,
      "letter-spacing": 0.2,
    });
    t.textContent = "Move to conduct. Click Start sound if you want audio.";
    gCaption.appendChild(t);
  }

  function strokeForHue(h, a) {
    return `hsla(${h}deg, 58%, 34%, ${a})`;
  }

  const voices = [];
  const noteDots = [];

  function buildVoices() {
    clear(gRibbons);
    clear(gNotes);
    voices.length = 0;
    noteDots.length = 0;

    const voiceCount = 6;
    for (let i = 0; i < voiceCount; i++) {
      const band = i / (voiceCount - 1);
      const baseY = lerp(120, 600, band) + (rng() - 0.5) * 34;
      const amp = lerp(12, 46, rng());
      const speed = lerp(0.55, 1.2, rng()) * (rng() < 0.5 ? 1 : 0.9);
      const freq = lerp(0.55, 1.55, rng());
      const phase = rng() * Math.PI * 2;
      const hue = Math.round(lerp(10, 250, rng()));
      const width = lerp(1.6, 3.2, rng());

      const path = el("path", {
        d: "",
        fill: "none",
        stroke: strokeForHue(hue, 0.55),
        "stroke-width": width,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: lerp(0.65, 0.95, rng()),
      });

      gRibbons.appendChild(path);

      const dotCount = 8 + ((rng() * 7) | 0);
      const dots = [];
      for (let j = 0; j < dotCount; j++) {
        const dot = el("circle", {
          cx: 0,
          cy: baseY,
          r: lerp(2.0, 4.8, rng()),
          fill: strokeForHue(hue, 0.68),
          opacity: 0.18,
        });
        gNotes.appendChild(dot);
        dots.push({
          node: dot,
          t0: rng(),
          r0: Number(dot.getAttribute("r") || 3),
          pulse: 0,
        });
      }

      voices.push({
        i,
        path,
        baseY,
        amp,
        speed,
        freq,
        phase,
        hue,
        width,
        dots,
        step: (rng() * 12) | 0,
        tilt: (rng() - 0.5) * 0.25,
        drift: rng() * 1000,
      });
      noteDots.push(...dots);
    }
  }

  function waveY(v, xN, tSec, swell, conductor) {
    const x = xN * W;
    const bend = conductor * 0.55 + (1 - conductor) * 0.18;
    const a = v.amp * swell * lerp(0.7, 1.22, bend);
    const w1 = Math.sin((xN * (2.2 + v.freq * 1.2) + tSec * v.speed * 0.28) * Math.PI * 2 + v.phase);
    const w2 = Math.sin((xN * (0.85 + v.freq * 0.5) - tSec * v.speed * 0.12) * Math.PI * 2 + v.phase * 0.7);
    const w3 = Math.sin((xN * (4.4 + v.freq * 0.8) + tSec * v.speed * 0.055) * Math.PI * 2 + v.phase * 1.33);
    const wobble = (w1 * 0.62 + w2 * 0.34 + w3 * 0.11) * a;
    const tilt = (xN - 0.5) * (v.tilt * 240);
    const curl = Math.sin((xN + tSec * 0.03 + v.drift * 0.0002) * Math.PI * 2) * (6 + 10 * bend);
    return v.baseY + wobble + tilt + curl;
  }

  function buildPathD(v, tSec, swell, conductor) {
    const steps = 86;
    const marginX = 62;
    const w = W - marginX * 2;
    let d = "";
    for (let s = 0; s <= steps; s++) {
      const xN = s / steps;
      const x = marginX + xN * w;
      const y = waveY(v, xN, tSec, swell, conductor);
      d += s === 0 ? `M ${x.toFixed(2)} ${y.toFixed(2)}` : ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return d;
  }

  function setMeter(elm, v) {
    if (!elm) return;
    elm.style.width = `${Math.round(clamp01(v) * 100)}%`;
  }

  // Audio
  let audio = null;
  let schedulerOn = false;

  function freqForStep(step, rootHz) {
    return rootHz * 2 ** (step / 12);
  }

  function pickFromMode(mode, r) {
    const s = mode.steps;
    return s[(r * s.length) | 0];
  }

  function startAudio() {
    if (audio) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      if (statusEl) statusEl.textContent = "Sound: unavailable";
      return;
    }

    const ctx = new AudioCtx({ latencyHint: "interactive" });

    const master = ctx.createGain();
    master.gain.value = 0.58;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 55;
    hp.Q.value = 0.62;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    lp.Q.value = 0.58;

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.21;

    const fb = ctx.createGain();
    fb.gain.value = 0.24;

    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    const dry = ctx.createGain();
    dry.gain.value = 0.78;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 18;
    comp.ratio.value = 2.7;
    comp.attack.value = 0.01;
    comp.release.value = 0.12;

    master.connect(hp);
    hp.connect(lp);
    lp.connect(comp);
    comp.connect(ctx.destination);

    // Delay network (parallel)
    lp.connect(dry);
    dry.connect(comp);

    lp.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(comp);

    audio = {
      ctx,
      master,
      hp,
      lp,
      delay,
      fb,
      wet,
      dry,
      comp,
      tNext: 0,
      lastStepAt: 0,
      stepCount: 0,
      rootHz: 196,
    };

    const resume = () => ctx.resume().catch(() => {});
    resume();

    if (statusEl) statusEl.textContent = `Sound: on, mode ${MODES[modeIndex].name}`;
    if (startBtn) startBtn.textContent = "Sound is on";
  }

  function stopAudio() {
    if (!audio) return;
    const ctx = audio.ctx;
    audio = null;
    schedulerOn = false;
    ctx.close().catch(() => {});
    if (statusEl) statusEl.textContent = "Sound: off";
    if (startBtn) startBtn.textContent = "Start sound";
  }

  function playTone(freq, t, voiceIndex, strength, brightness) {
    if (!audio) return;
    const { ctx, master } = audio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();

    const shapeRoll = (seedFromString(String(seed ^ (voiceIndex * 997))) + audio.stepCount) % 3;
    osc.type = shapeRoll === 0 ? "sine" : shapeRoll === 1 ? "triangle" : "sawtooth";

    const det = (Math.sin((audio.stepCount + voiceIndex * 11) * 0.37) * 6 + (pointer.x - 0.5) * 10) * strength;
    osc.detune.value = det;

    const a = 0.006;
    const d = lerp(0.06, 0.14, brightness);
    const r = lerp(0.12, 0.42, strength);
    const peak = lerp(0.045, 0.12, strength);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + a);
    gain.gain.exponentialRampToValueAtTime(0.0009, t + a + d);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d + r);

    const p = lerp(-0.65, 0.65, (voiceIndex + 0.5) / Math.max(1, voices.length));
    pan.pan.setValueAtTime(p * lerp(0.6, 1.0, strength), t);

    osc.frequency.setValueAtTime(freq, t);

    osc.connect(gain);
    gain.connect(pan);
    pan.connect(master);

    osc.start(t);
    osc.stop(t + a + d + r + 0.03);
  }

  function tickScheduler(now) {
    if (!audio) return;
    const ctx = audio.ctx;
    const tNow = ctx.currentTime;
    const lookAhead = 0.18;

    const tempo = lerp(44, 168, clamp01(pointer.x * 0.92 + (1 - pointer.y) * 0.08));
    const beat = 60 / tempo;
    const density = lerp(0.12, 1.0, clamp01(1 - pointer.y));
    const brightness = lerp(0.1, 1.0, clamp01(1 - pointer.y * 0.96));

    const root = lerp(160, 260, clamp01(0.35 + (pointer.x - 0.5) * 0.55));
    audio.rootHz = root;

    audio.lp.frequency.setTargetAtTime(lerp(900, 5200, brightness), tNow, 0.04);
    audio.delay.delayTime.setTargetAtTime(lerp(0.12, 0.32, 1 - pointer.x), tNow, 0.05);
    audio.wet.gain.setTargetAtTime(lerp(0.24, 0.46, density), tNow, 0.08);
    audio.master.gain.setTargetAtTime(lerp(0.44, 0.72, brightness), tNow, 0.1);

    if (audio.tNext === 0) audio.tNext = tNow + 0.04;

    while (audio.tNext < tNow + lookAhead) {
      const stepIndex = audio.stepCount++;
      const mode = MODES[modeIndex];

      for (const v of voices) {
        const voiceBias = 0.26 + (v.i / Math.max(1, voices.length - 1)) * 0.42;
        const prob = clamp01(density * 0.82 + voiceBias * 0.2);
        if (rng() > prob) continue;

        const octave = rng() < 0.62 ? (rng() < 0.55 ? 0 : 12) : 24;
        const step = pickFromMode(mode, rng()) + octave + ((v.step + stepIndex) % 12);
        const f = freqForStep(step - 12, root);
        const strength = clamp01(0.18 + (1 - pointer.y) * 0.9) * lerp(0.55, 1.0, rng());
        playTone(f, audio.tNext, v.i, strength, brightness);

        const dot = v.dots[(rng() * v.dots.length) | 0];
        if (dot) dot.pulse = Math.max(dot.pulse, strength);
      }

      audio.tNext += beat * (rng() < 0.2 ? 0.5 : 1);
    }

    setMeter(tempoFill, (tempo - 44) / (168 - 44));
    setMeter(densFill, density);
    setMeter(briteFill, brightness);

    const idle = now - lastMoveAt > 2600;
    if (statusEl) {
      const m = MODES[modeIndex].name;
      statusEl.textContent = audio ? `Sound: on, mode ${m}${idle ? ", drifting" : ""}` : "Sound: off";
    }
  }

  function setMode(nextIndex) {
    modeIndex = (nextIndex + MODES.length) % MODES.length;
    localStorage.setItem(MODE_KEY, String(modeIndex));
    if (statusEl) statusEl.textContent = audio ? `Sound: on, mode ${MODES[modeIndex].name}` : "Sound: off";
  }

  if (startBtn) {
    startBtn.addEventListener("click", () => {
      if (!audio) startAudio();
    });
  }

  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", () => {
      seed = newSeed();
      localStorage.setItem(SEED_KEY, String(seed));
      rng = mulberry32(seed);
      buildAll();
    });
  }

  window.addEventListener("keydown", (e) => {
    const k = String(e.key || "").toLowerCase();
    if (k === "m") setMode(modeIndex + 1);
    if (k === "s") {
      if (audio) stopAudio();
      else startAudio();
    }
  });

  function buildAll() {
    buildPaper();
    buildStaves();
    buildVoices();
    buildCaption();
  }

  buildAll();

  let rafId = 0;
  let t0 = performance.now();

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const tSec = (now - t0) / 1000;

    const conductor = pointer.active ? 1 : 0;
    const settle = clamp01(1 - (now - lastMoveAt) / 4200);
    const swell = lerp(0.65, 1.16, settle);

    for (const v of voices) {
      v.path.setAttribute("d", buildPathD(v, tSec, swell, conductor));

      const softness = clamp01(0.55 + settle * 0.55);
      v.path.setAttribute("stroke", strokeForHue(v.hue, lerp(0.32, 0.62, softness)));
      v.path.setAttribute("stroke-width", lerp(v.width * 0.85, v.width * 1.22, softness));
    }

    const driftSpeed = lerp(0.06, 0.36, clamp01(pointer.x * 0.8 + (1 - pointer.y) * 0.2));
    for (const v of voices) {
      const marginX = 62;
      const w = W - marginX * 2;
      for (let j = 0; j < v.dots.length; j++) {
        const d = v.dots[j];
        const t = (d.t0 + tSec * driftSpeed * (0.45 + v.speed * 0.45) + v.i * 0.03) % 1;
        const x = marginX + t * w;
        const xN = t;
        const y = waveY(v, xN, tSec, swell, conductor);

        d.pulse *= 0.925;
        const pulse = d.pulse;
        const r = d.r0 * (0.85 + 1.9 * pulse);
        const op = lerp(0.1, 0.62, clamp01(0.22 + pulse));

        d.node.setAttribute("cx", x.toFixed(2));
        d.node.setAttribute("cy", y.toFixed(2));
        d.node.setAttribute("r", r.toFixed(2));
        d.node.setAttribute("opacity", op.toFixed(3));
      }
    }

    if (audio) tickScheduler(now);
    else {
      const tempo = lerp(44, 168, clamp01(pointer.x * 0.92 + (1 - pointer.y) * 0.08));
      const density = lerp(0.12, 1.0, clamp01(1 - pointer.y));
      const brightness = lerp(0.1, 1.0, clamp01(1 - pointer.y * 0.96));
      setMeter(tempoFill, (tempo - 44) / (168 - 44));
      setMeter(densFill, density);
      setMeter(briteFill, brightness);
    }
  }

  rafId = requestAnimationFrame(frame);
})();
