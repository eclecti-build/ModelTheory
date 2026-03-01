(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const btnSound = document.getElementById("toggleSound");
  const btnClear = document.getElementById("clear");
  const btnPause = document.getElementById("pause");
  const btnSave = document.getElementById("save");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const now = () => performance.now();

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Value noise. Cheap and steady.
  function noise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const r = (ix, iy) => {
      let h = seed ^ (ix * 374761393) ^ (iy * 668265263);
      h = (h ^ (h >>> 13)) * 1274126177;
      h = (h ^ (h >>> 16)) >>> 0;
      return h / 4294967296;
    };

    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const n00 = r(xi, yi);
    const n10 = r(xi + 1, yi);
    const n01 = r(xi, yi + 1);
    const n11 = r(xi + 1, yi + 1);

    const x1 = lerp(n00, n10, u);
    const x2 = lerp(n01, n11, u);
    return lerp(x1, x2, v);
  }

  function curlField(x, y, t, seed) {
    const s = 0.0022;
    const tt = t * 0.00006;
    const nx = (x * s) + 0.6 * noise2(x * s * 0.6 + 12.3, y * s * 0.6 - 9.1, seed) + tt;
    const ny = (y * s) + 0.6 * noise2(x * s * 0.6 - 2.7, y * s * 0.6 + 5.9, seed ^ 0x9e3779b9) - tt;

    const e = 0.0018;
    const n1 = noise2(nx + e, ny, seed);
    const n2 = noise2(nx - e, ny, seed);
    const n3 = noise2(nx, ny + e, seed);
    const n4 = noise2(nx, ny - e, seed);
    const dx = (n1 - n2) / (2 * e);
    const dy = (n3 - n4) / (2 * e);

    // Rotate gradient to get a curl-like field.
    return { vx: dy, vy: -dx };
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    paused: false,
    seed: 0,
    tick: 0,
    keyShift: 0,
    weights: [],
    pointerDown: false,
    lastPointer: { x: 0, y: 0, t: 0 },
  };

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const w = Math.floor(window.innerWidth);
    const h = Math.floor(window.innerHeight);
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    clear(true);
  }

  function clear(hard = false) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (hard) {
      state.weights.length = 0;
      for (let i = 0; i < particles.length; i++) alive[i] = 0;
    }
  }

  const MAX = prefersReducedMotion ? 1400 : 3200;
  const particles = new Float32Array(MAX * 8);
  const alive = new Uint8Array(MAX);
  let head = 0;

  // layout: x y vx vy life age hue thick
  function spawn(x, y, amount, vigor = 1) {
    for (let i = 0; i < amount; i++) {
      const j = head;
      head = (head + 1) % MAX;
      alive[j] = 1;
      const o = j * 8;
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.7) * 2.2;
      particles[o + 0] = x + Math.cos(a) * r;
      particles[o + 1] = y + Math.sin(a) * r;
      particles[o + 2] = (rng() - 0.5) * 0.5 * vigor;
      particles[o + 3] = (rng() - 0.5) * 0.5 * vigor;
      particles[o + 4] = lerp(0.9, 2.6, rng()) * (prefersReducedMotion ? 0.8 : 1);
      particles[o + 5] = 0;
      particles[o + 6] = (state.tick * 0.4 + rng() * 90) % 360;
      particles[o + 7] = lerp(0.7, 1.9, rng());
    }
  }

  function addWeight(x, y) {
    state.weights.push({
      x,
      y,
      s: lerp(0.7, 1.4, rng()),
      born: now(),
    });
    if (state.weights.length > 8) state.weights.shift();
  }

  function weightInfluence(x, y) {
    let ax = 0;
    let ay = 0;
    const t = now();
    for (const w of state.weights) {
      const age = (t - w.born) * 0.001;
      const fade = Math.exp(-age * 0.28);
      const dx = w.x - x;
      const dy = w.y - y;
      const d2 = dx * dx + dy * dy + 120;
      const k = (180 * w.s * fade) / d2;
      ax += dx * k;
      ay += dy * k;
    }
    return { ax, ay };
  }

  let audio = null;

  function audioOn() {
    if (audio?.ctx?.state === "running") return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const actx = audio?.ctx ?? new AC();
      const master = actx.createGain();
      master.gain.value = 0.08;
      master.connect(actx.destination);

      const drone = actx.createOscillator();
      drone.type = "sine";
      const droneGain = actx.createGain();
      droneGain.gain.value = 0.0;
      drone.connect(droneGain);
      droneGain.connect(master);
      drone.frequency.value = 55;
      drone.start();

      audio = { ctx: actx, master, drone, droneGain };
      return actx.resume().then(() => true).catch(() => false);
    } catch {
      return false;
    }
  }

  function audioOff() {
    if (!audio?.ctx) return;
    try {
      audio.droneGain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.04);
      audio.ctx.suspend().catch(() => {});
    } catch {
      // ignore
    }
  }

  function pluck(strength) {
    if (!audio?.ctx || audio.ctx.state !== "running") return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    osc.type = "triangle";
    const g = audio.ctx.createGain();
    const f = 180 + strength * 420;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  function setSoundLabel(on) {
    btnSound.textContent = on ? "Sound: on" : "Sound: off";
  }

  // Seed: stable per-browser, but not unique to user.
  const stored = localStorage.getItem("kvn-hf6-seed");
  const baseSeed = stored ? Number(stored) >>> 0 : hashString("kvn-hf6");
  if (!stored) localStorage.setItem("kvn-hf6-seed", String(baseSeed));
  state.seed = baseSeed;

  let rng = makeRng(state.seed);

  function reseed(extra = 0) {
    state.seed = (baseSeed ^ (extra >>> 0) ^ (hashString(String(state.keyShift)) * 2654435761)) >>> 0;
    rng = makeRng(state.seed);
  }

  function saveImage() {
    try {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = "signal-loom.png";
      a.rel = "noopener";
      a.click();
      setStatus("Saved");
      setTimeout(() => setStatus("Ready"), 900);
    } catch {
      setStatus("Save blocked");
      setTimeout(() => setStatus("Ready"), 1200);
    }
  }

  function setPaused(p) {
    state.paused = p;
    btnPause.textContent = p ? "Resume" : "Pause";
    setStatus(p ? "Paused" : "Ready");
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointerDown = true;
    const p = pointerPos(e);
    state.lastPointer = { x: p.x, y: p.y, t: now() };
    spawn(p.x, p.y, prefersReducedMotion ? 18 : 34, 1.4);
    pluck(0.35);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.pointerDown) return;
    const p = pointerPos(e);
    const dt = Math.max(1, now() - state.lastPointer.t);
    const dx = p.x - state.lastPointer.x;
    const dy = p.y - state.lastPointer.y;
    const speed = Math.sqrt(dx * dx + dy * dy) / dt;
    const amt = prefersReducedMotion ? 10 : Math.floor(clamp(22 + speed * 180, 16, 64));
    spawn(p.x, p.y, amt, 1 + speed * 2.5);
    state.lastPointer = { x: p.x, y: p.y, t: now() };
    if (audio?.ctx?.state === "running") {
      const t = audio.ctx.currentTime;
      audio.droneGain.gain.setTargetAtTime(clamp(0.02 + speed * 0.12, 0.02, 0.14), t, 0.08);
      audio.drone.frequency.setTargetAtTime(55 + speed * 110, t, 0.12);
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    const p = pointerPos(e);
    state.pointerDown = false;
    if (audio?.ctx?.state === "running") {
      const t = audio.ctx.currentTime;
      audio.droneGain.gain.setTargetAtTime(0.0, t, 0.08);
    }

    // Tap without much movement: drop a weight.
    const dx = p.x - state.lastPointer.x;
    const dy = p.y - state.lastPointer.y;
    if (dx * dx + dy * dy < 10 * 10) {
      addWeight(p.x, p.y);
      spawn(p.x, p.y, prefersReducedMotion ? 55 : 90, 2.2);
      pluck(0.75);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      setPaused(!state.paused);
      return;
    }
    if (e.key === "Escape") {
      clear(true);
      setStatus("Cleared");
      setTimeout(() => setStatus("Ready"), 900);
      return;
    }
    state.keyShift = (state.keyShift + 1) % 1_000_000;
    reseed(hashString(e.key));
    spawn(state.w * 0.5, state.h * 0.5, prefersReducedMotion ? 60 : 120, 2.6);
    pluck(0.55);
  });

  btnClear.addEventListener("click", () => {
    clear(true);
    setStatus("Cleared");
    setTimeout(() => setStatus("Ready"), 900);
  });

  btnPause.addEventListener("click", () => setPaused(!state.paused));

  btnSave.addEventListener("click", () => saveImage());

  btnSound.addEventListener("click", async () => {
    const wasOn = audio?.ctx?.state === "running";
    if (wasOn) {
      audioOff();
      setSoundLabel(false);
      setStatus("Sound off");
      setTimeout(() => setStatus("Ready"), 800);
      return;
    }
    const ok = await audioOn();
    if (ok === true) {
      setSoundLabel(true);
      setStatus("Sound on");
      setTimeout(() => setStatus("Ready"), 800);
      if (audio?.ctx?.state === "running") {
        audio.droneGain.gain.setTargetAtTime(0.04, audio.ctx.currentTime, 0.08);
        audio.drone.frequency.setTargetAtTime(55, audio.ctx.currentTime, 0.08);
      }
      return;
    }
    setStatus("No audio");
    setTimeout(() => setStatus("Ready"), 900);
  });

  function step(t) {
    if (!state.paused) {
      // Gentle fade, keeps trails.
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(11, 13, 18, 0.075)";
      ctx.fillRect(0, 0, state.w, state.h);

      const time = t + state.keyShift * 250;

      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < MAX; i++) {
        if (!alive[i]) continue;
        const o = i * 8;
        let x = particles[o + 0];
        let y = particles[o + 1];
        let vx = particles[o + 2];
        let vy = particles[o + 3];
        const life = particles[o + 4];
        let age = particles[o + 5];
        let hue = particles[o + 6];
        const thick = particles[o + 7];

        const f = curlField(x, y, time, state.seed);
        const w = weightInfluence(x, y);

        vx += (f.vx * 0.9 + w.ax * 0.002) * 0.55;
        vy += (f.vy * 0.9 + w.ay * 0.002) * 0.55;

        const damp = prefersReducedMotion ? 0.88 : 0.92;
        vx *= damp;
        vy *= damp;

        const px = x;
        const py = y;
        x += vx * 14;
        y += vy * 14;

        age += 0.016;
        hue = (hue + 0.25 + (f.vx - f.vy) * 0.6) % 360;

        if (x < -40 || x > state.w + 40 || y < -40 || y > state.h + 40 || age > life) {
          alive[i] = 0;
          continue;
        }

        particles[o + 0] = x;
        particles[o + 1] = y;
        particles[o + 2] = vx;
        particles[o + 3] = vy;
        particles[o + 5] = age;
        particles[o + 6] = hue;

        const fade = 1 - clamp(age / life, 0, 1);
        const a = (0.14 + 0.22 * fade) * (prefersReducedMotion ? 0.8 : 1);
        ctx.strokeStyle = `hsla(${hue}, 92%, 68%, ${a})`;
        ctx.lineWidth = thick * (0.6 + 1.1 * fade);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      // Weight markers.
      ctx.globalCompositeOperation = "source-over";
      for (const w of state.weights) {
        const age = (now() - w.born) * 0.001;
        const fade = Math.exp(-age * 0.28);
        ctx.fillStyle = `rgba(185, 255, 251, ${0.05 * fade})`;
        ctx.beginPath();
        ctx.arc(w.x, w.y, 44 * w.s, 0, Math.PI * 2);
        ctx.fill();
      }

      state.tick++;
    }

    requestAnimationFrame(step);
  }

  window.addEventListener("resize", () => resize(), { passive: true });

  setSoundLabel(false);
  resize();
  requestAnimationFrame(step);
})();

