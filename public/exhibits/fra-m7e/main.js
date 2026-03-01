(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const overlay = $("#overlay");
  const beginBtn = $("#beginBtn");
  const t = $("#t");
  const clearBtn = $("#clearBtn");
  const scatterBtn = $("#scatterBtn");
  const reseedBtn = $("#reseedBtn");
  const soundBtn = $("#soundBtn");
  const hint = $("#hint");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) throw new Error("2D context not available");

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W = 0;
  let H = 0;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let seed = 1;
  const reseed = () => {
    seed = (Math.random() * 0xffffffff) >>> 0;
  };
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };

  reseed();

  const palette = () => {
    const base = rand() * 360;
    const spread = 70 + rand() * 140;
    const p = [];
    for (let i = 0; i < 6; i++) p.push((base + (i - 2.5) * (spread / 5)) % 360);
    return p;
  };
  let hues = palette();

  const storageKey = "fra-m7e.threadMemory.text.v1";
  const saved = (() => {
    try {
      return localStorage.getItem(storageKey) || "";
    } catch {
      return "";
    }
  })();
  t.value = saved;

  const threads = [];

  const makeThread = (ch, strength = 1) => {
    const code = ch.codePointAt(0) || 0;
    const pick = hues[code % hues.length];
    const tw = 1 + (code % 5) * 0.55;
    const dir = rand() < 0.5 ? "warp" : "weft";
    return {
      ch,
      code,
      hue: pick,
      tw,
      dir,
      strength,
      age: 0,
      phase: rand() * Math.PI * 2,
      a: 0.68 + rand() * 0.24,
      x: rand(),
      y: rand(),
    };
  };

  const warmStartFromText = (text) => {
    threads.length = 0;
    const s = (text || "").slice(-240);
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "\n") continue;
      const strength = 0.55 + 0.45 * (i / Math.max(1, s.length - 1));
      threads.push(makeThread(ch, strength));
    }
  };

  warmStartFromText(t.value);

  const resize = () => {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width * dpr));
    H = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }
  };

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  let pullX = 0;
  let pullY = 0;
  let pullVX = 0;
  let pullVY = 0;
  let dragging = false;
  let lastPX = 0;
  let lastPY = 0;

  const getLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  };

  const onPointerDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    dragging = true;
    const p = getLocal(e);
    lastPX = p.x;
    lastPY = p.y;
    hint.textContent = "Drag to tug.";
    t.focus({ preventScroll: true });
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    const p = getLocal(e);
    const dx = p.x - lastPX;
    const dy = p.y - lastPY;
    lastPX = p.x;
    lastPY = p.y;
    pullVX += dx * 80;
    pullVY += dy * 80;
  };
  const onPointerUp = (e) => {
    dragging = false;
    canvas.releasePointerCapture?.(e.pointerId);
    hint.textContent = "Click canvas to focus.";
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);

  // Audio
  let audio = null;
  let soundOn = false;

  const mkAudio = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.22;
    master.connect(ac.destination);
    return { ac, master };
  };

  const pluck = (v) => {
    if (!audio || !soundOn) return;
    const { ac, master } = audio;
    const now = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;

    const freq = 120 + 900 * Math.pow(v, 1.8);
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.26, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + 0.26 * (1 - v));

    if (p) {
      p.pan.setValueAtTime(lerp(-0.7, 0.7, v), now);
      o.connect(g);
      g.connect(p);
      p.connect(master);
    } else {
      o.connect(g);
      g.connect(master);
    }
    o.start(now);
    o.stop(now + 0.5);
  };

  const setSoundBtn = () => {
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  };

  soundBtn.addEventListener("click", async () => {
    if (!audio) audio = mkAudio();
    if (!audio) return;
    try {
      await audio.ac.resume();
    } catch {
      // ignore
    }
    soundOn = !soundOn;
    setSoundBtn();
    if (soundOn) pluck(0.5);
  });
  setSoundBtn();

  const dropFromText = (text) => {
    const s = (text || "").slice(-400);
    const ch = s.length ? s[s.length - 1] : " ";
    if (ch === "\n") {
      threads.push(makeThread(" ", 0.8));
    } else {
      threads.push(makeThread(ch, 1));
    }
    if (threads.length > 320) threads.splice(0, threads.length - 320);
    pluck(((ch.codePointAt(0) || 0) % 97) / 96);
  };

  const persist = () => {
    try {
      localStorage.setItem(storageKey, t.value);
    } catch {
      // ignore
    }
  };

  t.addEventListener("input", () => {
    persist();
    dropFromText(t.value);
  });

  t.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      dropFromText("\n");
      return;
    }
    if (e.key && e.key.length === 1) dropFromText(e.key);
  });

  clearBtn.addEventListener("click", () => {
    t.value = "";
    persist();
    threads.length = 0;
    pluck(0.08);
  });

  scatterBtn.addEventListener("click", () => {
    for (const th of threads) {
      th.x = rand();
      th.y = rand();
      th.phase = rand() * Math.PI * 2;
    }
    pluck(0.65);
  });

  reseedBtn.addEventListener("click", () => {
    reseed();
    hues = palette();
    for (const th of threads) th.hue = hues[th.code % hues.length];
    pluck(0.35);
  });

  const hideOverlay = () => {
    overlay.classList.add("hidden");
    setTimeout(() => overlay.remove(), 350);
    canvas.focus?.();
    t.focus({ preventScroll: true });
  };
  beginBtn.addEventListener("click", hideOverlay);

  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;

    pullVX *= Math.pow(0.06, dt);
    pullVY *= Math.pow(0.06, dt);
    pullX += pullVX * dt;
    pullY += pullVY * dt;
    pullX *= Math.pow(0.35, dt);
    pullY *= Math.pow(0.35, dt);

    render(dt, now / 1000);
    requestAnimationFrame(tick);
  };

  const bg = () => {
    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, W, H);
  };

  const render = (dt, time) => {
    bg();

    const grid = Math.floor(18 + Math.min(W, H) / 42);
    const cell = Math.max(10, Math.floor(Math.min(W, H) / grid));
    const cols = Math.floor(W / cell);
    const rows = Math.floor(H / cell);

    const ox = (W - cols * cell) * 0.5;
    const oy = (H - rows * cell) * 0.5;

    // faint warp
    ctx.globalAlpha = 0.35;
    for (let x = 0; x <= cols; x++) {
      const xx = ox + x * cell + Math.sin(time * 0.4 + x * 0.25) * 0.6 + pullX * 12;
      ctx.strokeStyle = "rgba(255,255,255,0.04)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xx, oy);
      ctx.lineTo(xx, oy + rows * cell);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // threads
    for (let i = 0; i < threads.length; i++) {
      const th = threads[i];
      th.age += dt;
      const life = 9.5;
      const k = 1 - clamp(th.age / life, 0, 1);
      const wob = Math.sin(th.phase + time * (0.8 + th.strength * 0.7)) * (0.35 + 0.8 * (1 - k));

      const x0 = ox + th.x * cols * cell + pullX * 28;
      const y0 = oy + th.y * rows * cell + pullY * 28;

      const col = `hsla(${th.hue}, 85%, ${55 + 10 * Math.sin(time + th.code)}%, ${th.a * (0.25 + 0.75 * k)})`;

      ctx.strokeStyle = col;
      ctx.lineWidth = th.tw * (0.7 + 0.9 * k);
      ctx.lineCap = "round";

      const span = (0.12 + 0.22 * th.strength) * Math.min(W, H);
      const bend = span * 0.08 * wob;

      ctx.beginPath();
      if (th.dir === "warp") {
        const x = x0 + bend;
        ctx.moveTo(x, y0 - span);
        ctx.quadraticCurveTo(x0 - bend * 0.7, y0, x0 + bend, y0 + span);
      } else {
        const y = y0 + bend;
        ctx.moveTo(x0 - span, y);
        ctx.quadraticCurveTo(x0, y0 - bend * 0.7, x0 + span, y0 + bend);
      }
      ctx.stroke();

      // letter knot
      const knotA = 0.22 + 0.65 * k;
      ctx.fillStyle = `hsla(${th.hue}, 95%, 70%, ${knotA})`;
      ctx.font = `${Math.floor(cell * 0.7)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const fx = x0 + Math.sin(time * 0.9 + th.code) * 6 * (1 - k);
      const fy = y0 + Math.cos(time * 1.1 + th.code) * 6 * (1 - k);
      ctx.fillText(th.ch, fx, fy);
    }

    // bloom
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = "rgba(155,246,255,1)";
    ctx.beginPath();
    ctx.arc(W * 0.2, H * 0.08, Math.min(W, H) * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = "rgba(255,173,255,1)";
    ctx.beginPath();
    ctx.arc(W * 0.8, H * 0.18, Math.min(W, H) * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // soft vignette
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.min(W, H) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };

  requestAnimationFrame(tick);
})();
