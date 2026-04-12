(() => {
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {HTMLButtonElement} */
  const startBtn = document.getElementById("start");
  /** @type {HTMLButtonElement} */
  const muteBtn = document.getElementById("mute");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(r.width));
    h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  const bg = {
    a: [7, 16, 26],
    b: [4, 10, 18],
  };

  function fillBackground(t) {
    const g = ctx.createRadialGradient(
      w * 0.32,
      h * 0.26,
      Math.min(w, h) * 0.05,
      w * 0.5,
      h * 0.55,
      Math.max(w, h) * 0.9,
    );
    const drift = 0.5 + 0.5 * Math.sin(t * 0.00018);
    g.addColorStop(0, `rgb(${Math.round(bg.a[0] + 18 * drift)},${Math.round(bg.a[1] + 30 * drift)},${Math.round(bg.a[2] + 38 * drift)})`);
    g.addColorStop(1, `rgb(${bg.b[0]},${bg.b[1]},${bg.b[2]})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** @typedef {{x:number,y:number,r:number,dr:number,a:number,hue:number,seed:number}} Ring */
  /** @type {Ring[]} */
  const rings = [];

  function addRing(x, y, intensity = 1) {
    const seed = Math.random();
    const hue = 195 + 60 * (seed - 0.5);
    rings.push({
      x,
      y,
      r: 0,
      dr: 210 + 260 * intensity,
      a: 0.95,
      hue,
      seed,
    });
    if (rings.length > 90) rings.splice(0, rings.length - 90);
    pingSound(x, y, intensity, hue);
  }

  let isDown = false;
  let lastEmit = 0;

  function pointerXY(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    return { x: x * w, y: y * h };
  }

  function onDown(e) {
    isDown = true;
    const p = pointerXY(e);
    addRing(p.x, p.y, 1);
    lastEmit = performance.now();
  }
  function onMove(e) {
    if (!isDown) return;
    const now = performance.now();
    if (now - lastEmit < 38) return;
    lastEmit = now;
    const p = pointerXY(e);
    addRing(p.x, p.y, 0.7);
  }
  function onUp() {
    isDown = false;
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    onDown(e);
  });
  canvas.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  // Audio (optional)
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  let muted = false;

  function ensureAudio() {
    if (ac) return true;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return false;
    ac = new AudioContextCtor();
    master = ac.createGain();
    master.gain.value = 0.78;
    master.connect(ac.destination);
    return true;
  }

  function setMuted(next) {
    muted = next;
    if (master) master.gain.value = muted ? 0 : 0.78;
    muteBtn.textContent = muted ? "Unmute" : "Mute";
  }

  function pingSound(x, y, intensity, hue) {
    if (!ac || !master) return;
    if (muted) return;
    const now = ac.currentTime;

    const nx = x / Math.max(1, w);
    const ny = y / Math.max(1, h);
    const base = 180 + (1 - ny) * 600 + (hue - 180) * 1.2;
    const detune = (nx - 0.5) * 18;

    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(base, now);
    o.detune.setValueAtTime(detune, now);

    const noise = ac.createBufferSource();
    const nBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.08), ac.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nData.length; i++) nData[i] = (Math.random() * 2 - 1) * 0.25;
    noise.buffer = nBuf;

    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(base * 1.1, now);
    bp.Q.setValueAtTime(9 + intensity * 7, now);

    const g = ac.createGain();
    const peak = 0.03 + 0.055 * intensity;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);

    o.connect(g);
    noise.connect(bp);
    bp.connect(g);
    g.connect(master);

    o.start(now);
    noise.start(now);
    o.stop(now + 0.42);
    noise.stop(now + 0.12);
  }

  startBtn.addEventListener("click", async () => {
    if (!ensureAudio()) {
      startBtn.textContent = "No audio";
      startBtn.disabled = true;
      return;
    }
    try {
      if (ac && ac.state !== "running") await ac.resume();
      startBtn.textContent = "Sound on";
      startBtn.disabled = true;
      muteBtn.disabled = false;
    } catch {
      startBtn.textContent = "Blocked";
      startBtn.disabled = true;
    }
  });

  muteBtn.addEventListener("click", () => setMuted(!muted));

  let lastT = performance.now();
  function frame(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;

    fillBackground(t);

    // faint stars
    ctx.save();
    ctx.globalAlpha = 0.11;
    for (let i = 0; i < 90; i++) {
      const s = (i * 99991) % 233;
      const x = ((s * 37) % 97) / 97;
      const y = ((s * 19) % 89) / 89;
      const tw = 0.35 + 0.65 * Math.sin(t * 0.001 + i);
      ctx.fillStyle = `rgba(210,240,255,${0.25 * tw})`;
      ctx.fillRect(x * w, y * h, 1, 1);
    }
    ctx.restore();

    // rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += r.dr * dt;
      r.a *= Math.pow(0.07, dt);

      const wobble = 1 + 0.012 * Math.sin(t * 0.004 + r.seed * 20);
      const rr = r.r * wobble;
      const width = 1 + 1.6 * Math.min(1, rr / 220);

      ctx.lineWidth = width;
      ctx.strokeStyle = `hsla(${r.hue.toFixed(1)}, 92%, 74%, ${Math.min(0.85, r.a)})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rr, 0, Math.PI * 2);
      ctx.stroke();

      // inner whisper
      ctx.lineWidth = 1;
      ctx.strokeStyle = `hsla(${(r.hue + 10).toFixed(1)}, 100%, 90%, ${Math.min(0.35, r.a * 0.6)})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0, rr - 6), 0, Math.PI * 2);
      ctx.stroke();

      if (r.a < 0.015 || rr > Math.max(w, h) * 1.15) rings.splice(i, 1);
    }

    // idle emitter
    if (!isDown && rings.length < 14 && Math.random() < 0.06) {
      const x = (0.1 + 0.8 * Math.random()) * w;
      const y = (0.1 + 0.8 * Math.random()) * h;
      addRing(x, y, 0.25);
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
