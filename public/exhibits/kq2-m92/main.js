(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ui = $("#ui");
  const help = $("#help");
  const btnAdd = /** @type {HTMLButtonElement} */ ($("#btnAdd"));
  const btnReset = /** @type {HTMLButtonElement} */ ($("#btnReset"));
  const btnPause = /** @type {HTMLButtonElement} */ ($("#btnPause"));
  const btnMute = /** @type {HTMLButtonElement} */ ($("#btnMute"));
  const btnHide = /** @type {HTMLButtonElement} */ ($("#btnHide"));
  const meterFill = $("#meterFill");
  const stoneCount = $("#stoneCount");
  const kindName = $("#kindName");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const off = document.createElement("canvas");
  const offCtx = off.getContext("2d", { alpha: false });
  if (!offCtx) return;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const TAU = Math.PI * 2;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r1 = 0,
      g1 = 0,
      b1 = 0;
    if (hp >= 0 && hp < 1) [r1, g1, b1] = [c, x, 0];
    else if (hp >= 1 && hp < 2) [r1, g1, b1] = [x, c, 0];
    else if (hp >= 2 && hp < 3) [r1, g1, b1] = [0, c, x];
    else if (hp >= 3 && hp < 4) [r1, g1, b1] = [0, x, c];
    else if (hp >= 4 && hp < 5) [r1, g1, b1] = [x, 0, c];
    else if (hp >= 5 && hp < 6) [r1, g1, b1] = [c, 0, x];
    const m = l - c / 2;
    return [
      Math.round((r1 + m) * 255),
      Math.round((g1 + m) * 255),
      Math.round((b1 + m) * 255),
    ];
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

  const seed =
    (typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0]
      : (Date.now() ^ (performance.now() * 1000)) >>> 0) >>> 0;
  const rand = mulberry32(seed);

  const kinds = [
    { label: "Kind 1", glyph: "∀", hue: 165, sign: 1, twist: 1.0 },
    { label: "Kind 2", glyph: "∃", hue: 210, sign: 1, twist: 1.25 },
    { label: "Kind 3", glyph: "¬", hue: 290, sign: -1, twist: 0.9 },
    { label: "Kind 4", glyph: "→", hue: 335, sign: 1, twist: 0.7 },
  ];

  /** @typedef {{id:number,x:number,y:number,kind:number,strength:number,freq:number,phase:number,speed:number}} Stone */

  const state = {
    paused: false,
    uiHidden: false,
    muted: true,
    kind: 0,
    audioArmed: false,
  };

  /** @type {Stone[]} */
  let stones = [];
  let nextId = 1;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let lowW = 0;
  let lowH = 0;
  /** @type {ImageData | null} */
  let img = null;
  /** @type {Uint8ClampedArray | null} */
  let px = null;

  let consistency = 0.6;
  let consistencySmooth = 0.6;

  function setKind(k) {
    state.kind = (k + 4) % 4;
    kindName.textContent = `${kinds[state.kind].label} (${kinds[state.kind].glyph})`;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const targetPixels = reduceMotion ? 140_000 : 220_000;
    const scale = Math.min(1, Math.sqrt(targetPixels / (W * H)));
    lowW = Math.max(160, Math.floor(W * scale));
    lowH = Math.max(120, Math.floor(H * scale));

    off.width = lowW;
    off.height = lowH;
    img = offCtx.createImageData(lowW, lowH);
    px = img.data;
  }

  function addStone(nx, ny, kind = state.kind) {
    const k = kinds[kind];
    const s = /** @type {Stone} */ ({
      id: nextId++,
      x: clamp01(nx),
      y: clamp01(ny),
      kind,
      strength: lerp(0.55, 1.0, rand()),
      freq: lerp(0.55, 1.35, rand()),
      phase: rand() * TAU,
      speed: lerp(0.55, 1.15, rand()) * (k.sign < 0 ? 0.9 : 1.0),
    });
    stones.push(s);
    if (stones.length > 24) stones.shift();
    syncUi();
    return s;
  }

  function resetStones() {
    stones = [];
    nextId = 1;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand() * 0.2;
      const r = 0.22 + rand() * 0.18;
      addStone(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, i % 4);
    }
    addStone(0.5, 0.5, 2);
    setKind(0);
    syncUi();
  }

  function syncUi() {
    const n = stones.length;
    stoneCount.textContent = `${n} stone${n === 1 ? "" : "s"}`;
  }

  function canvasPointFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    return { nx: clamp01(x), ny: clamp01(y), px: x * W, py: y * H };
  }

  function nearestStone(pxX, pxY) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      const sx = s.x * W;
      const sy = s.y * H;
      const dx = pxX - sx;
      const dy = pxY - sy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return { idx: best, d2: bestD2 };
  }

  let drag = {
    active: false,
    id: -1,
    offsetX: 0,
    offsetY: 0,
  };

  function stoneRadiusPx() {
    return Math.max(16, Math.min(28, Math.min(W, H) * 0.034));
  }

  canvas.addEventListener("pointerdown", (e) => {
    armAudio();
    const p = canvasPointFromEvent(e);
    const r = stoneRadiusPx();
    const hit = nearestStone(p.px, p.py);
    if (hit.idx >= 0 && hit.d2 <= r * r) {
      const s = stones[hit.idx];
      drag.active = true;
      drag.id = s.id;
      drag.offsetX = p.nx - s.x;
      drag.offsetY = p.ny - s.y;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    addStone(p.nx, p.ny, state.kind);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drag.active) return;
    const p = canvasPointFromEvent(e);
    const i = stones.findIndex((s) => s.id === drag.id);
    if (i < 0) return;
    stones[i].x = clamp01(p.nx - drag.offsetX);
    stones[i].y = clamp01(p.ny - drag.offsetY);
  });

  canvas.addEventListener("pointerup", () => {
    drag.active = false;
    drag.id = -1;
  });

  canvas.addEventListener("pointercancel", () => {
    drag.active = false;
    drag.id = -1;
  });

  canvas.addEventListener("dblclick", (e) => {
    armAudio();
    const p = canvasPointFromEvent(e);
    const r = stoneRadiusPx() * 1.2;
    const hit = nearestStone(p.px, p.py);
    if (hit.idx >= 0 && hit.d2 <= r * r) {
      stones.splice(hit.idx, 1);
      syncUi();
    }
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      const p = canvasPointFromEvent(e);
      const r = stoneRadiusPx() * 1.4;
      const hit = nearestStone(p.px, p.py);
      if (hit.idx < 0 || hit.d2 > r * r) return;
      e.preventDefault();
      const s = stones[hit.idx];
      const delta = Math.sign(e.deltaY);
      s.strength = clamp01(s.strength + (delta > 0 ? -0.06 : 0.06));
    },
    { passive: false },
  );

  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === " ") {
      e.preventDefault();
      togglePause();
    } else if (k === "m") {
      toggleMute();
    } else if (k === "h") {
      toggleUi();
    } else if (k === "r") {
      resetStones();
    } else if (k === "1") setKind(0);
    else if (k === "2") setKind(1);
    else if (k === "3") setKind(2);
    else if (k === "4") setKind(3);
  });

  btnAdd.addEventListener("click", () => {
    armAudio();
    addStone(0.5 + (rand() - 0.5) * 0.2, 0.5 + (rand() - 0.5) * 0.2, state.kind);
  });
  btnReset.addEventListener("click", () => resetStones());
  btnPause.addEventListener("click", () => togglePause());
  btnMute.addEventListener("click", () => toggleMute());
  btnHide.addEventListener("click", () => toggleUi());

  const mini = document.createElement("button");
  mini.type = "button";
  mini.textContent = "Show";
  mini.className = "btn";
  mini.style.position = "fixed";
  mini.style.right = "12px";
  mini.style.top = "12px";
  mini.style.pointerEvents = "auto";
  mini.style.display = "none";
  mini.style.zIndex = "5";
  mini.addEventListener("click", () => toggleUi());
  document.body.appendChild(mini);

  function toggleUi() {
    state.uiHidden = !state.uiHidden;
    ui.classList.toggle("hidden", state.uiHidden);
    mini.style.display = state.uiHidden ? "block" : "none";
  }

  function togglePause() {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Play" : "Pause";
  }

  function toggleMute() {
    state.muted = !state.muted;
    btnMute.textContent = state.muted ? "Sound: off" : "Sound: on";
    if (audio) audio.setMuted(state.muted);
  }

  // Audio
  /** @type {{setMuted:(m:boolean)=>void, setEnergy:(e:number)=>void} | null} */
  let audio = null;

  function armAudio() {
    state.audioArmed = true;
    if (!audio) audio = createAudio();
    if (audio) audio.setMuted(state.muted);
  }

  function createAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();

    const master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);

    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1200;
    lp.Q.value = 0.6;
    lp.connect(master);

    const oscA = ac.createOscillator();
    const oscB = ac.createOscillator();
    const oscC = ac.createOscillator();
    oscA.type = "sine";
    oscB.type = "triangle";
    oscC.type = "sine";

    const gA = ac.createGain();
    const gB = ac.createGain();
    const gC = ac.createGain();
    gA.gain.value = 0.0;
    gB.gain.value = 0.0;
    gC.gain.value = 0.0;

    oscA.connect(gA);
    oscB.connect(gB);
    oscC.connect(gC);
    gA.connect(lp);
    gB.connect(lp);
    gC.connect(lp);

    oscA.start();
    oscB.start();
    oscC.start();

    let muted = true;
    let energySmooth = 0.0;

    function setMuted(m) {
      muted = !!m;
      const now = ac.currentTime;
      const target = muted ? 0 : 0.16;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(target, now, 0.03);
    }

    function setEnergy(e) {
      energySmooth = lerp(energySmooth, clamp01(e), 0.06);
      const now = ac.currentTime;
      const base = 150 + energySmooth * 520;
      oscA.frequency.setTargetAtTime(base, now, 0.04);
      oscB.frequency.setTargetAtTime(base * (1.5 + energySmooth * 0.2), now, 0.04);
      oscC.frequency.setTargetAtTime(base * (2.0 + energySmooth * 0.35), now, 0.04);

      const a = 0.02 + energySmooth * 0.05;
      const b = 0.015 + energySmooth * 0.035;
      const c = 0.01 + energySmooth * 0.025;
      gA.gain.setTargetAtTime(a, now, 0.06);
      gB.gain.setTargetAtTime(b, now, 0.06);
      gC.gain.setTargetAtTime(c, now, 0.06);

      lp.frequency.setTargetAtTime(600 + 2100 * (1 - energySmooth), now, 0.08);
    }

    ac.resume?.().catch(() => {});
    setMuted(muted);

    return { setMuted, setEnergy };
  }

  // Rendering
  function render(tSec) {
    if (!img || !px) return;

    const t = tSec;
    const n = lowW * lowH;

    let sumSq = 0;
    let sumAbs = 0;

    const wScale = W / lowW;
    const hScale = H / lowH;

    for (let y = 0; y < lowH; y++) {
      const fy = (y + 0.5) * hScale;
      for (let x = 0; x < lowW; x++) {
        const fx = (x + 0.5) * wScale;

        let v = 0;
        for (let i = 0; i < stones.length; i++) {
          const s = stones[i];
          const k = kinds[s.kind];
          const sx = s.x * W;
          const sy = s.y * H;
          const dx = fx - sx;
          const dy = fy - sy;
          const dist = Math.hypot(dx, dy) + 1;
          const fall = 1 / (1 + dist * 0.01);
          const ang = Math.atan2(dy, dx);
          const ph = dist * 0.025 * s.freq - t * (0.9 + s.speed) + s.phase + ang * k.twist;
          v += k.sign * s.strength * Math.sin(ph) * fall;
        }

        // Drift, small but always present.
        v += 0.28 * Math.sin(fx * 0.003 + fy * 0.002 + t * 0.7);
        v += 0.12 * Math.sin(fx * 0.0011 - fy * 0.0015 + t * 1.2);
        v += 0.07 * Math.sin((fx + fy) * 0.0019 + t * 0.55);

        sumSq += v * v;
        sumAbs += Math.abs(v);

        const t01 = 0.5 + 0.5 * Math.tanh(v * 0.85);
        const mag = Math.min(1, Math.abs(v) * 0.55);

        const hue = lerp(185, 332, t01) + 18 * Math.sin(v * 0.35 + t * 0.12);
        const sat = clamp01(0.56 + 0.28 * mag);
        const lig = clamp01(0.10 + 0.24 * t01 + 0.08 * mag);
        const [r, g, b] = hslToRgb(hue, sat, lig);

        const idx = (y * lowW + x) * 4;
        px[idx + 0] = r;
        px[idx + 1] = g;
        px[idx + 2] = b;
        px[idx + 3] = 255;
      }
    }

    const variance = sumSq / Math.max(1, n);
    const intensity = sumAbs / Math.max(1, n);

    const conflict = clamp01(variance / 1.9);
    consistency = 1 - conflict;
    consistencySmooth = lerp(consistencySmooth, consistency, 0.06);

    const meter = clamp01(consistencySmooth);
    meterFill.style.transform = `scaleX(${meter.toFixed(4)})`;

    if (audio && state.audioArmed) {
      const energy = clamp01(intensity / 0.9) * (1 - 0.35 * meter);
      audio.setEnergy(energy);
    }

    offCtx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, lowW, lowH, 0, 0, W, H);
  }

  function drawOverlay(tSec) {
    const t = tSec;
    const r = stoneRadiusPx();
    ctx.save();

    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      const k = kinds[s.kind];
      const x = s.x * W;
      const y = s.y * H;
      const pulse = 0.5 + 0.5 * Math.sin(t * (0.9 + s.speed) + s.phase);

      ctx.beginPath();
      ctx.arc(x, y, r + 8, 0, TAU);
      ctx.fillStyle = `rgba(0,0,0,${0.22 + 0.08 * pulse})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = `rgba(12, 12, 30, ${0.62 + 0.12 * pulse})`;
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = `hsla(${k.hue}, 85%, 70%, ${0.75 + 0.12 * pulse})`;
      ctx.stroke();

      ctx.font = `600 ${Math.floor(r * 0.9)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = `rgba(232,232,237,${0.85})`;
      ctx.fillText(k.glyph, x, y + 1);

      const sr = r * (0.55 + 0.55 * s.strength);
      ctx.beginPath();
      ctx.arc(x, y, sr, 0, TAU);
      ctx.strokeStyle = `rgba(232,232,237,${0.10 + 0.08 * pulse})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  let lastT = 0;
  function frame(ms) {
    const t = ms / 1000;
    const dt = Math.min(0.05, t - lastT);
    lastT = t;

    if (!state.paused) render(t);
    drawOverlay(t);

    // Small UI hint if motion is reduced.
    if (reduceMotion && help && t < 6) {
      help.style.opacity = `${clamp01(1 - (t - 2) / 3)}`;
    }

    // If paused, keep the overlay alive a bit.
    if (!state.paused) {
      requestAnimationFrame(frame);
    } else {
      // Lower rate while paused.
      setTimeout(() => requestAnimationFrame(frame), 120);
    }

    // Nudge phases forward.
    if (!state.paused && stones.length && dt > 0) {
      for (let i = 0; i < stones.length; i++) {
        stones[i].phase += dt * (0.08 + stones[i].speed * 0.06);
      }
    }
  }

  resize();
  resetStones();
  window.addEventListener("resize", () => resize(), { passive: true });
  requestAnimationFrame(frame);
})();

