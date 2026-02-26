(() => {
  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("viz"));
  const hud = $("hud");

  const audioStateEl = $("audioState");
  const toggleAudioBtn = /** @type {HTMLButtonElement} */ ($("toggleAudio"));
  const scanBtn = /** @type {HTMLButtonElement} */ ($("scan"));
  const calmBtn = /** @type {HTMLButtonElement} */ ($("calm"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("reset"));
  const perfEl = $("perf");

  const freqEl = /** @type {HTMLInputElement} */ ($("freq"));
  const qEl = /** @type {HTMLInputElement} */ ($("q"));
  const driftEl = /** @type {HTMLInputElement} */ ($("drift"));
  const driveEl = /** @type {HTMLInputElement} */ ($("drive"));
  const volEl = /** @type {HTMLInputElement} */ ($("vol"));

  const freqVal = $("freqVal");
  const qVal = $("qVal");
  const driftVal = $("driftVal");
  const driveVal = $("driveVal");
  const volVal = $("volVal");

  const STORAGE_KEY = "nos-ovb:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /** @param {number} x */
  const fmtHz = (x) =>
    x >= 1000 ? `${(x / 1000).toFixed(2)} kHz` : `${Math.round(x)} Hz`;

  /** @param {number} x */
  const fmt01 = (x) => x.toFixed(3);

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSettings(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const defaults = {
    freq: 860,
    q: 7.2,
    drift: 0.055,
    drive: 0.52,
    vol: 0.22,
  };

  const settings = {
    ...defaults,
    ...(loadSettings() ?? {}),
  };

  function applySettingsToUI() {
    freqEl.value = String(clamp(settings.freq, 40, 12000));
    qEl.value = String(clamp(settings.q, 0.1, 25));
    driftEl.value = String(clamp(settings.drift, 0, 1));
    driveEl.value = String(clamp(settings.drive, 0, 1));
    volEl.value = String(clamp(settings.vol, 0, 1));

    freqVal.textContent = fmtHz(Number(freqEl.value));
    qVal.textContent = Number(qEl.value).toFixed(1);
    driftVal.textContent = fmt01(Number(driftEl.value));
    driveVal.textContent = fmt01(Number(driveEl.value));
    volVal.textContent = fmt01(Number(volEl.value));
  }

  applySettingsToUI();

  /** @type {AudioContext | null} */
  let actx = null;
  /** @type {AnalyserNode | null} */
  let analyser = null;
  /** @type {BiquadFilterNode | null} */
  let bandpass = null;
  /** @type {BiquadFilterNode | null} */
  let notch = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {GainNode | null} */
  let toneGain = null;
  /** @type {OscillatorNode | null} */
  let toneOsc = null;
  /** @type {WaveShaperNode | null} */
  let shaperNode = null;
  /** @type {GainNode | null} */
  let driveGainNode = null;

  let isAudioOn = false;
  let scanUntil = 0;

  const supportsAudio =
    typeof window.AudioContext !== "undefined" ||
    typeof window.webkitAudioContext !== "undefined";

  if (!supportsAudio) {
    audioStateEl.textContent = "Audio: unsupported";
    toggleAudioBtn.disabled = true;
    toggleAudioBtn.textContent = "Unavailable";
  }

  function setAudioUI(on) {
    isAudioOn = on;
    audioStateEl.textContent = on ? "Audio: on" : "Audio: off";
    toggleAudioBtn.textContent = on ? "Stop" : "Start";
  }

  function makeNoiseBuffer(ctx) {
    const seconds = 2;
    const length = seconds * ctx.sampleRate;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function makeSoftClipCurve(amount) {
    const n = 2048;
    const curve = new Float32Array(n);
    const k = clamp(amount, 0, 1) * 14.0 + 0.5;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    return curve;
  }

  function ensureAudioGraph() {
    if (actx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    actx = new Ctx({ latencyHint: "interactive" });

    const src = actx.createBufferSource();
    src.buffer = makeNoiseBuffer(actx);
    src.loop = true;

    notch = actx.createBiquadFilter();
    notch.type = "notch";
    notch.frequency.value = settings.freq;
    notch.Q.value = 0.08;

    bandpass = actx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = settings.freq;
    bandpass.Q.value = settings.q;

    shaperNode = actx.createWaveShaper();
    shaperNode.curve = makeSoftClipCurve(settings.drive);
    shaperNode.oversample = "4x";

    driveGainNode = actx.createGain();
    driveGainNode.gain.value = lerp(0.55, 1.65, settings.drive);

    analyser = actx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;

    master = actx.createGain();
    master.gain.value = settings.vol;

    toneOsc = actx.createOscillator();
    toneOsc.type = "sine";
    toneOsc.frequency.value = settings.freq;

    toneGain = actx.createGain();
    toneGain.gain.value = lerp(0.0, 0.14, settings.drive);

    src.connect(notch);
    notch.connect(bandpass);
    bandpass.connect(shaperNode);
    shaperNode.connect(driveGainNode);
    driveGainNode.connect(analyser);
    analyser.connect(master);
    master.connect(actx.destination);

    toneOsc.connect(toneGain);
    toneGain.connect(analyser);

    src.start();
    toneOsc.start();
  }

  function setParamSmooth(param, value, time = 0.03) {
    if (!actx) return;
    const now = actx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, time);
  }

  function pushSettingsFromUI() {
    settings.freq = clamp(Number(freqEl.value), 40, 12000);
    settings.q = clamp(Number(qEl.value), 0.1, 25);
    settings.drift = clamp(Number(driftEl.value), 0, 1);
    settings.drive = clamp(Number(driveEl.value), 0, 1);
    settings.vol = clamp(Number(volEl.value), 0, 1);

    freqVal.textContent = fmtHz(settings.freq);
    qVal.textContent = settings.q.toFixed(1);
    driftVal.textContent = fmt01(settings.drift);
    driveVal.textContent = fmt01(settings.drive);
    volVal.textContent = fmt01(settings.vol);

    saveSettings(settings);

    if (actx && bandpass && master) {
      const maxF = Math.min(12000, actx.sampleRate * 0.5 - 50);
      const f = clamp(settings.freq, 40, maxF);
      setParamSmooth(bandpass.frequency, f, 0.05);
      setParamSmooth(bandpass.Q, settings.q, 0.08);
      setParamSmooth(master.gain, settings.vol, 0.08);
      if (toneGain) setParamSmooth(toneGain.gain, lerp(0.0, 0.14, settings.drive), 0.06);
      if (toneOsc) toneOsc.frequency.value = f;
      if (shaperNode) shaperNode.curve = makeSoftClipCurve(settings.drive);
      if (driveGainNode)
        setParamSmooth(driveGainNode.gain, lerp(0.55, 1.65, settings.drive), 0.08);
    }
  }

  async function toggleAudio() {
    if (!supportsAudio) return;

    ensureAudioGraph();
    if (!actx) return;

    if (actx.state === "suspended") {
      try {
        await actx.resume();
      } catch {
        // ignore
      }
    }

    if (!isAudioOn) {
      setAudioUI(true);
      return;
    }

    if (actx.state === "running") {
      try {
        await actx.suspend();
      } catch {
        // ignore
      }
    }
    setAudioUI(false);
  }

  toggleAudioBtn.addEventListener("click", () => {
    void toggleAudio();
  });

  // UI change handlers
  const onChange = () => pushSettingsFromUI();
  freqEl.addEventListener("input", onChange);
  qEl.addEventListener("input", onChange);
  driftEl.addEventListener("input", onChange);
  driveEl.addEventListener("input", onChange);
  volEl.addEventListener("input", onChange);

  scanBtn.addEventListener("click", () => {
    scanUntil = performance.now() + 12000;
  });

  calmBtn.addEventListener("click", () => {
    settings.drift = 0.01;
    settings.q = 4.5;
    settings.drive = 0.22;
    settings.vol = clamp(settings.vol, 0, 0.25);
    applySettingsToUI();
    pushSettingsFromUI();
    notchHold = 0;
  });

  function hardReset() {
    settings.freq = defaults.freq;
    settings.q = defaults.q;
    settings.drift = defaults.drift;
    settings.drive = defaults.drive;
    settings.vol = defaults.vol;
    applySettingsToUI();
    pushSettingsFromUI();
    clearViz();
    notchHold = 0;
  }

  resetBtn.addEventListener("click", hardReset);

  // Canvas + viz
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", {
    alpha: false,
    desynchronized: true,
  }));
  const buffer = document.createElement("canvas");
  const bctx = /** @type {CanvasRenderingContext2D} */ (buffer.getContext("2d", {
    alpha: false,
  }));

  /** @type {ImageData | null} */
  let colImage = null;
  /** @type {Uint8ClampedArray | null} */
  let colData = null;
  /** @type {number[] | null} */
  let yToBin = null;
  let dpr = 1;
  let w = 1;
  let h = 1;

  let fpsLastT = performance.now();
  let fpsAcc = 0;
  let fpsCount = 0;
  let fps = 0;

  let freqWalk = settings.freq;

  // Notch interaction
  let isPointerDown = false;
  let notchFreq = settings.freq;
  let notchHold = 0; // ms remaining

  function clearViz() {
    ctx.fillStyle = "#05060c";
    ctx.fillRect(0, 0, w, h);
    bctx.fillStyle = "#05060c";
    bctx.fillRect(0, 0, w, h);
  }

  function resize() {
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width * dpr));
    h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    buffer.width = w;
    buffer.height = h;

    colImage = ctx.createImageData(1, h);
    colData = colImage.data;
    yToBin = null;

    clearViz();
  }

  function computeYToBin() {
    if (!actx || !analyser) return null;
    const bins = analyser.frequencyBinCount;
    const nyquist = actx.sampleRate * 0.5;
    const minF = 40;
    const maxF = Math.min(12000, nyquist - 50);
    const logMin = Math.log(minF);
    const logMax = Math.log(maxF);

    const map = new Array(h);
    for (let y = 0; y < h; y++) {
      const t = y / Math.max(1, h - 1); // 0 top -> 1 bottom
      const lf = logMax + t * (logMin - logMax);
      const f = Math.exp(lf);
      const bin = Math.round((f / nyquist) * (bins - 1));
      map[y] = clamp(bin, 0, bins - 1);
    }
    return map;
  }

  function yFromFreq(f) {
    if (!actx) return h * 0.5;
    const nyquist = actx.sampleRate * 0.5;
    const minF = 40;
    const maxF = Math.min(12000, nyquist - 50);
    const ff = clamp(f, minF, maxF);
    const logMin = Math.log(minF);
    const logMax = Math.log(maxF);
    const t = (Math.log(ff) - logMax) / (logMin - logMax); // 0 at maxF -> 1 at minF
    return clamp(t, 0, 1) * (h - 1);
  }

  function updateNotchFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const y = clamp((clientY - rect.top) / rect.height, 0, 1);
    // Map y to log frequency
    const minF = 40;
    const maxF = actx ? Math.min(12000, actx.sampleRate * 0.5 - 50) : 12000;
    const logMin = Math.log(minF);
    const logMax = Math.log(maxF);
    const lf = logMax + y * (logMin - logMax);
    notchFreq = Math.exp(lf);

    notchHold = 2400;
    if (notch && actx) {
      setParamSmooth(notch.frequency, notchFreq, 0.02);
      setParamSmooth(notch.Q, 12, 0.03);
    }
  }

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = Math.pow(2, -e.deltaY * 0.0015);
      const next = clamp(settings.freq * factor, 40, 12000);
      settings.freq = next;
      applySettingsToUI();
      pushSettingsFromUI();
    },
    { passive: false }
  );

  canvas.addEventListener("pointerdown", (e) => {
    isPointerDown = true;
    canvas.setPointerCapture(e.pointerId);
    if (!actx) {
      // allow silent interaction
      updateNotchFromPointer(e.clientX, e.clientY);
      return;
    }
    updateNotchFromPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!isPointerDown) return;
    updateNotchFromPointer(e.clientX, e.clientY);
  });

  function pointerUp(e) {
    isPointerDown = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      void toggleAudio();
    } else if (e.key.toLowerCase() === "s") {
      scanUntil = performance.now() + 12000;
    } else if (e.key.toLowerCase() === "r") {
      hardReset();
    }
  });

  // Prevent scrolling when wheel is used over HUD sliders.
  hud.addEventListener(
    "wheel",
    (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (target && target.tagName === "INPUT") e.stopPropagation();
    },
    { passive: true }
  );

  // Render loop
  /** @type {Uint8Array | null} */
  let freqData = null;

  function step(t) {
    requestAnimationFrame(step);

    // FPS
    const dt = t - fpsLastT;
    fpsLastT = t;
    fpsAcc += dt;
    fpsCount++;
    if (fpsAcc > 450) {
      fps = (1000 * fpsCount) / fpsAcc;
      fpsAcc = 0;
      fpsCount = 0;
      perfEl.textContent = `${fps.toFixed(0)} fps`;
    }

    // Keep yToBin updated once audio exists and canvas is sized.
    if (actx && analyser && !yToBin) yToBin = computeYToBin();
    if (actx && analyser && (!freqData || freqData.length !== analyser.frequencyBinCount)) {
      freqData = new Uint8Array(analyser.frequencyBinCount);
    }

    // Copy current frame into buffer, then shift left by 1px.
    bctx.globalCompositeOperation = "copy";
    bctx.drawImage(canvas, 0, 0);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(buffer, -1, 0);
    ctx.globalCompositeOperation = "source-over";

    // Gentle fade.
    ctx.fillStyle = "rgba(5, 6, 12, 0.02)";
    ctx.fillRect(0, 0, w, h);

    // Drift + scan
    const scanning = t < scanUntil;
    const driftAmt = settings.drift * (scanning ? 3.0 : 1.0);
    const jitter = (Math.random() * 2 - 1) * driftAmt;
    freqWalk = clamp(freqWalk * (1 + jitter * 0.006), 40, 12000);
    if (bandpass && actx) {
      const nyqMax = Math.min(12000, actx.sampleRate * 0.5 - 50);
      const f = clamp(lerp(settings.freq, freqWalk, driftAmt), 40, nyqMax);
      setParamSmooth(bandpass.frequency, f, 0.08);
      if (toneOsc) toneOsc.frequency.value = f;
    }

    // Notch decay
    if (notchHold > 0) {
      notchHold = Math.max(0, notchHold - dt);
      const qTarget = lerp(0.08, 12, clamp(notchHold / 2400, 0, 1));
      if (notch) setParamSmooth(notch.Q, qTarget, 0.05);
    } else if (notch) {
      setParamSmooth(notch.Q, 0.08, 0.09);
    }

    // Build the new column
    if (actx && analyser && freqData && colImage && colData && yToBin) {
      analyser.getByteFrequencyData(freqData);

      const x = w - 1;
      const baseHue = scanning ? 48 : 190;
      const hueSwing = scanning ? 220 : 160;
      const sat = scanning ? 86 : 74;
      const minLum = scanning ? 10 : 8;

      for (let y = 0; y < h; y++) {
        const bin = yToBin[y];
        const v = freqData[bin] / 255;
        const vv = Math.pow(v, 1.6);
        const hue = (baseHue + hueSwing * (1 - y / Math.max(1, h - 1))) % 360;
        const lum = minLum + vv * 68;

        // HSL to RGB, small, fast conversion
        const c = (1 - Math.abs(2 * (lum / 100) - 1)) * (sat / 100);
        const hh = hue / 60;
        const xh = c * (1 - Math.abs((hh % 2) - 1));
        let r1 = 0,
          g1 = 0,
          b1 = 0;
        if (hh >= 0 && hh < 1) [r1, g1, b1] = [c, xh, 0];
        else if (hh < 2) [r1, g1, b1] = [xh, c, 0];
        else if (hh < 3) [r1, g1, b1] = [0, c, xh];
        else if (hh < 4) [r1, g1, b1] = [0, xh, c];
        else if (hh < 5) [r1, g1, b1] = [xh, 0, c];
        else [r1, g1, b1] = [c, 0, xh];
        const m = lum / 100 - c / 2;
        const r = Math.round((r1 + m) * 255);
        const g = Math.round((g1 + m) * 255);
        const b = Math.round((b1 + m) * 255);

        const idx = y * 4;
        colData[idx + 0] = r;
        colData[idx + 1] = g;
        colData[idx + 2] = b;
        colData[idx + 3] = 255;
      }

      ctx.putImageData(colImage, x, 0);
    } else {
      // Idle column, subtle star noise.
      ctx.fillStyle = "rgba(232, 233, 241, 0.015)";
      for (let i = 0; i < 60; i++) {
        const x = w - 1;
        const y = Math.floor(Math.random() * h);
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Overlays: tuned freq + notch + scan state
    const yTune = yFromFreq(settings.freq);
    const yNotch = yFromFreq(notchFreq);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // tuned line
    ctx.strokeStyle = "rgba(152, 247, 255, 0.28)";
    ctx.lineWidth = Math.max(1, 1 * dpr);
    ctx.beginPath();
    ctx.moveTo(0, yTune);
    ctx.lineTo(w, yTune);
    ctx.stroke();

    // notch line (if recent)
    if (notchHold > 0.01) {
      ctx.strokeStyle = "rgba(255, 210, 138, 0.20)";
      ctx.beginPath();
      ctx.moveTo(0, yNotch);
      ctx.lineTo(w, yNotch);
      ctx.stroke();
    }

    // scan indicator
    if (t < scanUntil) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.01);
      ctx.fillStyle = `rgba(255, 210, 138, ${0.07 + 0.06 * pulse})`;
      ctx.fillRect(0, 0, w, Math.max(2, 2 * dpr));
    }

    ctx.restore();
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(step);
  clearViz();
})();
