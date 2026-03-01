(() => {
  "use strict";

  const el = (id) => document.getElementById(id);
  const canvas = el("c");
  const pill = el("pill");
  const sentenceEl = el("sentence");
  const statusEl = el("status");
  const nVal = el("nVal");

  const btnNew = el("new");
  const btnMut = el("mut");
  const btnPause = el("pause");
  const btnSound = el("sound");
  const btnNDown = el("nDown");
  const btnNUp = el("nUp");
  const btnReseed = el("reseed");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const S = {
    dpr: 1,
    w: 1,
    h: 1,
    t0: performance.now(),
    t: 0,
    pointer: { x: 0.5, y: 0.5, down: false, vx: 0, vy: 0, last: 0 },
    run: true,
    n: 5,
    tokens: [],
    model: null,
    attempts: 0,
    seedTag: "",
    audio: {
      ok: false,
      enabled: false,
      ctx: null,
      master: null,
      noise: null,
      nodes: [],
    },
  };

  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  function setStatus(text) {
    statusEl.textContent = text || "";
  }

  function setPill(text, tone) {
    pill.textContent = text;
    pill.style.borderColor =
      tone === "good"
        ? "rgba(140, 255, 190, 0.35)"
        : tone === "bad"
          ? "rgba(255, 150, 140, 0.35)"
          : "rgba(255, 255, 255, 0.16)";
    pill.style.background =
      tone === "good"
        ? "rgba(120, 255, 190, 0.10)"
        : tone === "bad"
          ? "rgba(255, 130, 120, 0.10)"
          : "rgba(255, 255, 255, 0.06)";
    pill.style.color =
      tone === "good"
        ? "rgba(230, 255, 242, 0.9)"
        : tone === "bad"
          ? "rgba(255, 235, 230, 0.9)"
          : "rgba(255, 255, 255, 0.72)";
  }

  function resize() {
    S.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    S.w = Math.max(1, Math.floor(window.innerWidth));
    S.h = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(S.w * S.dpr);
    canvas.height = Math.floor(S.h * S.dpr);
    canvas.style.width = S.w + "px";
    canvas.style.height = S.h + "px";
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  function pointerFromEvent(e) {
    const x = clamp(e.clientX / Math.max(1, S.w), 0, 1);
    const y = clamp(e.clientY / Math.max(1, S.h), 0, 1);
    const now = performance.now();
    const dt = Math.max(1, now - (S.pointer.last || now));
    const vx = (x - S.pointer.x) / dt;
    const vy = (y - S.pointer.y) / dt;
    S.pointer.vx = 0.85 * S.pointer.vx + 0.15 * vx;
    S.pointer.vy = 0.85 * S.pointer.vy + 0.15 * vy;
    S.pointer.x = x;
    S.pointer.y = y;
    S.pointer.last = now;
  }

  window.addEventListener(
    "pointerdown",
    (e) => {
      S.pointer.down = true;
      pointerFromEvent(e);
      wakeAudio().catch(() => {});
    },
    { passive: true },
  );
  window.addEventListener(
    "pointerup",
    () => {
      S.pointer.down = false;
    },
    { passive: true },
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      pointerFromEvent(e);
    },
    { passive: true },
  );

  function renderTokens(tokens) {
    S.tokens = tokens || [];
    sentenceEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const tok of S.tokens) {
      const span = document.createElement("span");
      span.className = tok.slotKey ? "tok slot" : "tok";
      span.textContent = tok.text;
      if (tok.slotKey) span.dataset.slotKey = tok.slotKey;
      frag.appendChild(span);
    }
    sentenceEl.appendChild(frag);
  }

  sentenceEl.addEventListener("click", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    const key = t.dataset.slotKey;
    if (!key) return;
    worker?.postMessage({ type: "cycleSlot", slotKey: key });
  });

  function setN(n) {
    const nn = clamp(Math.round(n), 2, 9);
    S.n = nn;
    nVal.textContent = String(nn);
    worker?.postMessage({ type: "setN", n: nn });
  }

  btnNDown.addEventListener("click", () => setN(S.n - 1));
  btnNUp.addEventListener("click", () => setN(S.n + 1));

  btnPause.addEventListener("click", () => {
    S.run = !S.run;
    btnPause.textContent = S.run ? "Pause" : "Resume";
    worker?.postMessage({ type: "setRun", run: S.run });
  });

  btnNew.addEventListener("click", () => worker?.postMessage({ type: "newSentence" }));
  btnMut.addEventListener("click", () => worker?.postMessage({ type: "mutate" }));
  btnReseed.addEventListener("click", () => worker?.postMessage({ type: "reseed" }));

  btnSound.addEventListener("click", () => {
    S.audio.enabled = !S.audio.enabled;
    btnSound.textContent = S.audio.enabled ? "Sound on" : "Sound off";
    if (S.audio.ok) {
      const a = S.audio;
      const now = a.ctx.currentTime;
      const target = S.audio.enabled ? 0.15 : 0.0;
      a.master.gain.cancelScheduledValues(now);
      a.master.gain.setValueAtTime(a.master.gain.value, now);
      a.master.gain.linearRampToValueAtTime(target, now + 0.15);
    } else if (S.audio.enabled) {
      wakeAudio().catch(() => {});
    }
  });

  let worker = null;
  try {
    worker = new Worker("./worker.js");
  } catch (err) {
    worker = null;
  }

  if (!worker) {
    setPill("worker missing", "bad");
    setStatus("Your browser blocked the worker. This exhibit needs it.");
  } else {
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "sentence") {
        renderTokens(msg.tokens || []);
        setStatus(msg.note || "");
        setPill(S.run ? "searching" : "paused", S.run ? "mid" : "mid");
      }

      if (msg.type === "model") {
        S.model = msg.model || null;
        S.attempts = msg.attempts || 0;
        S.seedTag = msg.seedTag || S.seedTag;
        if (msg.satisfied) setPill("satisfied", "good");
        else setPill(S.run ? "searching" : "paused", msg.hardFail ? "bad" : "mid");
        if (typeof msg.n === "number") setN(msg.n);
        updateAudioFromModel();
      }

      if (msg.type === "status") {
        setStatus(msg.text || "");
      }
    };

    worker.postMessage({ type: "init", n: S.n, run: S.run });
  }

  function makeNoiseBuffer(audioCtx, seconds) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * seconds));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let x = 0x12345678;
    for (let i = 0; i < len; i++) {
      x = (x * 1664525 + 1013904223) >>> 0;
      const u = (x / 4294967296) * 2 - 1;
      data[i] = u * 0.35;
    }
    return buf;
  }

  async function wakeAudio() {
    if (S.audio.ok) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const audioCtx = new AudioContext();

    const master = audioCtx.createGain();
    master.gain.value = 0.0;
    master.connect(audioCtx.destination);

    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = makeNoiseBuffer(audioCtx, 2);
    noiseSrc.loop = true;

    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 700;
    noiseFilter.Q.value = 0.7;

    const noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.0;

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSrc.start();

    S.audio.ok = true;
    S.audio.ctx = audioCtx;
    S.audio.master = master;
    S.audio.noise = { src: noiseSrc, filter: noiseFilter, gain: noiseGain };
    S.audio.nodes = [];

    const now = audioCtx.currentTime;
    const target = S.audio.enabled ? 0.15 : 0.0;
    master.gain.linearRampToValueAtTime(target, now + 0.12);

    updateAudioFromModel();
  }

  function ensureOscCount(n) {
    if (!S.audio.ok) return;
    const a = S.audio;
    const audioCtx = a.ctx;
    while (a.nodes.length < n) {
      const osc = audioCtx.createOscillator();
      osc.type = "sine";
      const g = audioCtx.createGain();
      g.gain.value = 0.0;
      osc.connect(g);
      g.connect(a.master);
      osc.start();
      a.nodes.push({ osc, gain: g });
    }
    while (a.nodes.length > n) {
      const node = a.nodes.pop();
      try {
        node.gain.gain.value = 0.0;
        node.osc.stop(audioCtx.currentTime + 0.02);
      } catch {}
    }
  }

  function updateAudioFromModel() {
    if (!S.audio.ok) return;
    const model = S.model;
    const a = S.audio;
    const audioCtx = a.ctx;
    const now = audioCtx.currentTime;
    if (!model || !model.N) {
      a.noise.gain.gain.setTargetAtTime(0.0, now, 0.08);
      return;
    }

    const N = model.N;
    ensureOscCount(N);
    const P = model.P || [];
    const R = model.R || [];

    let edges = 0;
    for (let i = 0; i < R.length; i++) edges += R[i] ? 1 : 0;
    const density = R.length ? edges / R.length : 0;

    a.noise.filter.frequency.setTargetAtTime(220 + 1600 * density, now, 0.06);
    a.noise.filter.Q.setTargetAtTime(0.6 + 2.2 * (1 - density), now, 0.06);
    a.noise.gain.gain.setTargetAtTime(S.audio.enabled ? 0.02 + 0.08 * density : 0.0, now, 0.1);

    const base = 110;
    for (let i = 0; i < N; i++) {
      const p = P[i] ? 1 : 0;
      const step = (i / Math.max(1, N - 1)) * 10;
      const f = base * Math.pow(2, step / 12);
      a.nodes[i].osc.frequency.setTargetAtTime(f, now, 0.08);
      const g = S.audio.enabled ? (p ? 0.018 : 0.0025) : 0.0;
      a.nodes[i].gain.gain.setTargetAtTime(g, now, 0.12);
    }
  }

  function drawBackground() {
    const w = S.w;
    const h = S.h;
    ctx.fillStyle = "#070811";
    ctx.fillRect(0, 0, w, h);

    const cx = w * (0.25 + 0.5 * S.pointer.x);
    const cy = h * (0.25 + 0.5 * S.pointer.y);
    const rad = Math.min(w, h) * 0.7;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, "rgba(120, 170, 255, 0.10)");
    g.addColorStop(0.42, "rgba(150, 120, 255, 0.06)");
    g.addColorStop(1, "rgba(7, 8, 17, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const grid = 34;
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= grid; i++) {
      const k = i / grid;
      const x = k * w;
      const y = k * h;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  function nodeLayout(N) {
    const w = S.w;
    const h = S.h;
    const m = Math.min(w, h);
    const r = m * 0.32;
    const cx = w * 0.62;
    const cy = h * 0.58;

    const stir = S.pointer.down ? 1 : 0.35;
    const rx = (S.pointer.x - 0.5) * m * 0.08 * stir;
    const ry = (S.pointer.y - 0.5) * m * 0.08 * stir;
    const spin = (S.pointer.vx - S.pointer.vy) * 4.2;

    const pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + S.t * 0.08 + spin;
      pts.push({
        x: cx + rx + Math.cos(a) * r,
        y: cy + ry + Math.sin(a) * r,
      });
    }
    return pts;
  }

  function drawModel() {
    const model = S.model;
    if (!model || !model.N) return;

    const N = model.N;
    const P = model.P || [];
    const R = model.R || [];
    const pts = nodeLayout(N);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1.2;

    const edgeAlpha = 0.12 + 0.14 * Math.sin(S.t * 0.6) ** 2;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const v = R[i * N + j] ? 1 : 0;
        if (!v) continue;
        const a = pts[i];
        const b = pts[j];
        const midx = (a.x + b.x) * 0.5;
        const midy = (a.y + b.y) * 0.5;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const nlen = Math.hypot(nx, ny) || 1;
        const bend = (12 + 16 * Math.sin((i + j) * 0.7 + S.t * 0.9)) / nlen;
        const qx = midx + nx * bend;
        const qy = midy + ny * bend;

        ctx.strokeStyle = `rgba(160, 210, 255, ${edgeAlpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(qx, qy, b.x, b.y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < N; i++) {
      const p = P[i] ? 1 : 0;
      const r = 7 + (p ? 3 : 0);
      const glow = p ? 0.22 : 0.1;
      ctx.fillStyle = p ? "rgba(140,255,200,0.85)" : "rgba(235,240,255,0.55)";
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(140,255,200,${glow})`;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, r * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y + 1, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
  }

  function drawHud() {
    const w = S.w;
    const h = S.h;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const a = S.attempts ? `attempts ${S.attempts}` : "attempts 0";
    const b = S.seedTag ? `seed ${S.seedTag}` : "";
    const text = b ? `${a}   ${b}` : a;
    ctx.fillText(text, 16, h - 16);

    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillText("P is green. R is light blue.", 16, h - 34);

    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillText("Click a highlighted token to change it.", 16, h - 52);
  }

  function frame(now) {
    S.t = (now - S.t0) / 1000;
    drawBackground();
    drawModel();
    drawHud();
    requestAnimationFrame(frame);
  }

  setPill("searching", "mid");
  renderTokens([{ text: "loading" }]);
  setStatus("Some tokens are clickable.");
  requestAnimationFrame(frame);
})();

