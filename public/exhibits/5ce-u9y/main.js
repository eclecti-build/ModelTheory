(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const powerBtn = $("power");
  const seekBtn = $("seek");
  const clearBtn = $("clear");
  const freq = /** @type {HTMLInputElement} */ ($("freq"));
  const width = /** @type {HTMLInputElement} */ ($("width"));
  const drift = /** @type {HTMLInputElement} */ ($("drift"));
  const captionsToggle = /** @type {HTMLInputElement} */ ($("captions"));

  const sPower = $("sPower");
  const sFreq = $("sFreq");
  const captionEl = $("caption");

  const wash = /** @type {SVGRectElement} */ ($("wash"));
  const barsG = /** @type {SVGGElement} */ ($("bars"));
  const scanG = /** @type {SVGGElement} */ ($("scan"));

  const VIEW_W = 1000;
  const VIEW_H = 600;
  const BAR_N = 92;

  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)"
  )?.matches;

  const storageKey = "lost-channel:v1";

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function makeRng(seed) {
    let s = hash32(seed);
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function fToKhz(v) {
    return (v * 1.0).toFixed(1);
  }

  let state = {
    on: false,
    tuning: Number(freq.value),
    width: Number(width.value),
    drift: Number(drift.value),
    captions: captionsToggle.checked,
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return;
      state.tuning = clamp(Number(s.tuning ?? state.tuning), 120, 980);
      state.width = clamp(Number(s.width ?? state.width), 1, 100);
      state.drift = clamp(Number(s.drift ?? state.drift), 0, 100);
      state.captions = Boolean(s.captions ?? state.captions);
    } catch {
      // ignore
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          tuning: state.tuning,
          width: state.width,
          drift: state.drift,
          captions: state.captions,
        })
      );
    } catch {
      // ignore
    }
  }

  loadState();
  freq.value = String(state.tuning);
  width.value = String(state.width);
  drift.value = String(state.drift);
  captionsToggle.checked = state.captions;

  function setStatus() {
    sPower.textContent = state.on ? "on" : "off";
    sPower.style.borderColor = state.on
      ? "rgba(140,255,226,0.35)"
      : "rgba(255,255,255,0.14)";
    sPower.style.background = state.on
      ? "rgba(140,255,226,0.08)"
      : "rgba(255,255,255,0.06)";
    sFreq.textContent = fToKhz(state.tuning);
  }

  setStatus();

  // Visuals: bars, scanlines, and a color wash that follows tuning.
  const bars = [];
  for (let i = 0; i < BAR_N; i++) {
    const x = (i + 0.5) * (VIEW_W / BAR_N);
    const w = (VIEW_W / BAR_N) * 0.8;

    const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    r.setAttribute("x", String(x - w / 2));
    r.setAttribute("width", String(w));
    r.setAttribute("y", String(VIEW_H - 20));
    r.setAttribute("height", "10");
    r.setAttribute("rx", "6");
    r.setAttribute("fill", "url(#barGrad)");
    r.setAttribute("opacity", "0.9");
    barsG.appendChild(r);
    bars.push({ el: r, v: 0, a: 0 });
  }

  const scans = [];
  for (let i = 0; i < 9; i++) {
    const y = (i / 9) * VIEW_H;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    line.setAttribute("x", "0");
    line.setAttribute("y", String(y));
    line.setAttribute("width", String(VIEW_W));
    line.setAttribute("height", "2");
    line.setAttribute("fill", "rgba(255,255,255,0.03)");
    scanG.appendChild(line);
    scans.push({ el: line, y });
  }

  function washColor(tuning, on) {
    const u = (tuning - 120) / (980 - 120);
    const a = on ? 0.22 : 0.08;
    const b = on ? 0.18 : 0.05;
    const c1 = `rgba(140,255,226,${a})`;
    const c2 = `rgba(255,220,170,${b})`;
    return `radial-gradient(900px 700px at ${Math.round(
      10 + u * 80
    )}% 25%, ${c1}, transparent 60%), radial-gradient(900px 700px at ${Math.round(
      80 - u * 60
    )}% 75%, ${c2}, transparent 55%), rgba(0,0,0,0)`;
  }

  // Audio: noise + tuned oscillator + bandpass, analyzer drives bars.
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {AnalyserNode | null} */
  let analyser = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {BiquadFilterNode | null} */
  let filter = null;
  /** @type {OscillatorNode | null} */
  let osc = null;
  /** @type {AudioBufferSourceNode | null} */
  let noise = null;
  /** @type {GainNode | null} */
  let noiseGain = null;

  const fallbackRng = makeRng((Date.now() ^ (performance.now() * 1000)) | 0);
  const fft = new Uint8Array(256);

  function makeNoiseBuffer(context, seconds = 2) {
    const rate = context.sampleRate;
    const n = Math.floor(rate * seconds);
    const buf = context.createBuffer(1, n, rate);
    const data = buf.getChannelData(0);
    const r = makeRng(((state.tuning * 999) | 0) ^ 0x1234abcd);
    let last = 0;
    for (let i = 0; i < n; i++) {
      // A little "radio static": white noise with a cheap one-pole filter.
      const white = r() * 2 - 1;
      last = last * 0.92 + white * 0.08;
      data[i] = last * 0.75;
    }
    return buf;
  }

  function clickSound() {
    if (!ac || !master) return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(220 + 40 * (state.on ? 1 : 0), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.07);
  }

  function ensureAudio() {
    if (ac) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();
    master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.85;

    filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 6;

    noiseGain = ac.createGain();
    noiseGain.gain.value = 0.0;

    const buf = makeNoiseBuffer(ac);
    noise = ac.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    osc = ac.createOscillator();
    osc.type = "sine";

    noise.connect(noiseGain).connect(filter).connect(analyser).connect(master);
    osc.connect(filter);

    noise.start();
    osc.start();
  }

  function setAudioOn(on) {
    ensureAudio();
    state.on = on;
    setStatus();
    saveState();

    if (!ac || !master || !noiseGain) return;
    const t = ac.currentTime;
    const target = on ? 0.22 : 0.0;
    const noiseTarget = on ? 0.55 : 0.0;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(target, t, 0.03);
    noiseGain.gain.cancelScheduledValues(t);
    noiseGain.gain.setTargetAtTime(noiseTarget, t, 0.04);
  }

  function updateAudioParams() {
    if (!ac || !filter || !osc) return;
    const t = ac.currentTime;

    // Translate "tuning" to a bandpass center. Not real kHz, just a dial.
    const dial = state.tuning;
    const center = lerp(180, 2200, (dial - 120) / (980 - 120));
    const q = lerp(2.5, 16, state.width / 100);

    filter.frequency.setTargetAtTime(center, t, 0.03);
    filter.Q.setTargetAtTime(q, t, 0.03);

    // Add a weak carrier so the filter has something to shape.
    const carrier = lerp(90, 320, (dial - 120) / (980 - 120));
    osc.frequency.setTargetAtTime(carrier, t, 0.04);
  }

  // Captions: decode small phrases from tuning.
  const fragments = {
    a: [
      "hold still",
      "tune slower",
      "you are close",
      "do not trust the hiss",
      "say it again",
      "listen between words",
      "it keeps looping",
      "the dial remembers",
    ],
    b: [
      "a room with one window",
      "a person clearing their throat",
      "a train that never arrives",
      "a lamp left on for years",
      "a small apology",
      "a list of names",
      "a map with missing streets",
      "a sealed envelope",
    ],
    c: [
      "if you touch the knob, it drifts",
      "if you wait, it speaks in shorter sentences",
      "if you seek, you will skip the quiet parts",
      "if you clear it, it comes back cleaner",
      "if you leave it running, it learns your pace",
    ],
  };

  function pick(list, r) {
    return list[Math.floor(r() * list.length)];
  }

  function captionFromDial() {
    const seed =
      ((state.tuning * 4096) | 0) ^
      ((state.width * 131) | 0) ^
      ((state.drift * 977) | 0);
    const r = makeRng(seed);
    const line1 = pick(fragments.a, r);
    const line2 = pick(fragments.b, r);
    const line3 = pick(fragments.c, r);

    const w = Math.round(lerp(4, 13, state.width / 100));
    const p = Math.round(lerp(0, 9, state.drift / 100));
    return `${line1}. ${line2}. ${line3}. (${w}, ${p})`;
  }

  let captionCooldown = 0;
  let lastCaption = "";

  function setCaption(text) {
    if (!state.captions) return;
    captionEl.textContent = text;
  }

  function clearCaption() {
    captionEl.textContent = "";
  }

  function seek() {
    const jump = lerp(90, 220, fallbackRng());
    const dir = fallbackRng() < 0.5 ? -1 : 1;
    state.tuning = clamp(state.tuning + dir * jump, 120, 980);
    freq.value = String(Math.round(state.tuning));
    setStatus();
    saveState();
    clickSound();

    const text = captionFromDial();
    lastCaption = text;
    setCaption(text);
    captionCooldown = 1.4;
  }

  function clearAll() {
    lastCaption = "";
    captionCooldown = 0;
    clearCaption();
    clickSound();
  }

  function onDialChange() {
    state.tuning = Number(freq.value);
    state.width = Number(width.value);
    state.drift = Number(drift.value);
    state.captions = captionsToggle.checked;
    setStatus();
    saveState();
    updateAudioParams();

    if (state.on && state.captions && captionCooldown <= 0) {
      const text = captionFromDial();
      if (text !== lastCaption) {
        lastCaption = text;
        setCaption(text);
        captionCooldown = 1.2;
      }
    }
  }

  function setWash() {
    const bg = washColor(state.tuning, state.on);
    wash.setAttribute("fill", "rgba(0,0,0,0)");
    document.getElementById("bg").style.backgroundImage = bg;
  }

  function renderVisuals(dt, t) {
    setWash();

    const dialU = (state.tuning - 120) / (980 - 120);
    const calm = prefersReducedMotion ? 0.6 : 1.0;
    const driftAmt = (state.drift / 100) * 0.9 * calm;

    let energy = 0;
    if (state.on && analyser && ac) {
      analyser.getByteFrequencyData(fft);
      energy = 0;
      for (let i = 0; i < fft.length; i++) energy += fft[i];
      energy /= fft.length * 255;
    } else {
      // Fallback signal when audio is not available or off.
      const k = 0.25 + 0.35 * Math.sin(t * 0.7 + dialU * 6.0);
      energy = k;
      for (let i = 0; i < fft.length; i++) {
        const n = 0.35 * (fallbackRng() - 0.5);
        fft[i] = clamp(
          Math.floor(255 * clamp(k + n + 0.12 * Math.sin(i * 0.07 + t), 0, 1)),
          0,
          255
        );
      }
    }

    const peak = clamp(energy * 1.6, 0, 1);
    const base = lerp(0.08, 0.16, peak);

    for (let i = 0; i < BAR_N; i++) {
      const idx = Math.floor((i / BAR_N) * (fft.length * 0.8));
      const f = fft[idx] / 255;
      const target = clamp(base + f * (0.9 + 0.5 * peak), 0, 1);

      const wobble =
        0.07 *
        Math.sin(t * (0.8 + i * 0.01) + dialU * 5.0 + i * 0.15) *
        (0.4 + driftAmt);

      bars[i].v = lerp(bars[i].v, target, 1 - Math.pow(0.02, dt * 60));
      bars[i].a = lerp(bars[i].a, wobble, 1 - Math.pow(0.04, dt * 60));

      const h = clamp(bars[i].v + bars[i].a, 0, 1) * (VIEW_H * 0.78);
      const y = VIEW_H - 16 - h;
      const op = state.on ? 0.95 : 0.55;
      bars[i].el.setAttribute("y", y.toFixed(2));
      bars[i].el.setAttribute("height", Math.max(4, h).toFixed(2));
      bars[i].el.setAttribute("opacity", String(op));
    }

    for (let i = 0; i < scans.length; i++) {
      const s = scans[i];
      const y =
        (s.y + (t * (14 + 70 * dialU) * (0.3 + 0.9 * driftAmt)) + i * 7) %
        VIEW_H;
      s.el.setAttribute("y", y.toFixed(2));
      s.el.setAttribute(
        "opacity",
        String(state.on ? 0.08 + 0.10 * peak : 0.05)
      );
    }

    if (captionCooldown > 0) captionCooldown -= dt;
  }

  let lastT = performance.now();
  function raf(now) {
    const dt = clamp((now - lastT) / 1000, 0, 0.05);
    lastT = now;
    const t = now / 1000;

    if (state.on) updateAudioParams();
    renderVisuals(dt, t);

    requestAnimationFrame(raf);
  }

  powerBtn.addEventListener("click", async () => {
    ensureAudio();
    if (!ac) {
      state.on = !state.on;
      setStatus();
      saveState();
      setWash();
      if (state.on && state.captions) {
        setCaption("Audio is not available here. Visual-only mode.");
      }
      return;
    }
    if (ac && ac.state === "suspended") {
      try {
        await ac.resume();
      } catch {
        // ignore
      }
    }
    clickSound();
    setAudioOn(!state.on);
    setWash();
    if (state.on && state.captions) setCaption(captionFromDial());
  });

  seekBtn.addEventListener("click", seek);
  clearBtn.addEventListener("click", clearAll);

  freq.addEventListener("input", onDialChange);
  width.addEventListener("input", onDialChange);
  drift.addEventListener("input", onDialChange);
  captionsToggle.addEventListener("change", () => {
    state.captions = captionsToggle.checked;
    saveState();
    if (!state.captions) clearCaption();
    else if (state.on) setCaption(captionFromDial());
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      powerBtn.click();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      seek();
      return;
    }
    if (e.key === "c" || e.key === "C") {
      clearAll();
      return;
    }
  });

  setWash();
  requestAnimationFrame((t) => {
    lastT = t;
    requestAnimationFrame(raf);
  });
})();
