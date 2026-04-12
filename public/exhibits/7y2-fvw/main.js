(() => {
  "use strict";

  const svg = document.getElementById("svg");
  const tokensG = document.getElementById("tokens");
  const trackPath = document.getElementById("track");
  const tapeFillPath = document.getElementById("tapeFill");
  const headLine = document.getElementById("headLine");
  const headDot = document.getElementById("headDot");
  const markerA = document.getElementById("markerA");
  const markerB = document.getElementById("markerB");

  const audioBtn = document.getElementById("audioBtn");
  const cutBtn = document.getElementById("cutBtn");
  const undoBtn = document.getElementById("undoBtn");
  const binBtn = document.getElementById("binBtn");
  const newBtn = document.getElementById("newBtn");

  const panel = document.getElementById("panel");
  const closePanel = document.getElementById("closePanel");
  const binList = document.getElementById("binList");

  const speedOut = document.getElementById("speedOut");
  const loopOut = document.getElementById("loopOut");
  const soundOut = document.getElementById("soundOut");

  const NS = "http://www.w3.org/2000/svg";
  const TAU = Math.PI * 2;

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hashSeed() {
    const u = new Uint32Array(4);
    crypto.getRandomValues(u);
    return (u[0] ^ u[1] ^ u[2] ^ u[3]) >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const track = {
    x: 140,
    y: 150,
    w: 720,
    h: 340,
    r: 120,
  };

  const perim = () =>
    2 * (track.w - 2 * track.r) + 2 * (track.h - 2 * track.r) + TAU * track.r;

  function roundedRectD() {
    const { x, y, w, h, r } = track;
    const x2 = x + w;
    const y2 = y + h;
    return [
      `M ${x + r} ${y}`,
      `L ${x2 - r} ${y}`,
      `A ${r} ${r} 0 0 1 ${x2} ${y + r}`,
      `L ${x2} ${y2 - r}`,
      `A ${r} ${r} 0 0 1 ${x2 - r} ${y2}`,
      `L ${x + r} ${y2}`,
      `A ${r} ${r} 0 0 1 ${x} ${y2 - r}`,
      `L ${x} ${y + r}`,
      `A ${r} ${r} 0 0 1 ${x + r} ${y}`,
      "Z",
    ].join(" ");
  }

  function posOnTrack(u) {
    const { x, y, w, h, r } = track;
    const L = perim();
    let s = ((u % 1) + 1) % 1;
    s *= L;

    const top = w - 2 * r;
    const right = h - 2 * r;
    const arc = (TAU * r) / 4;

    const seg = [top, arc, right, arc, top, arc, right, arc];
    let i = 0;
    while (i < seg.length && s > seg[i]) {
      s -= seg[i];
      i++;
    }

    const cx = x + r;
    const cy = y + r;
    const cx2 = x + w - r;
    const cy2 = y + h - r;

    if (i === 0) return { x: x + r + s, y: y, a: 0 };
    if (i === 1) {
      const t = s / arc;
      const ang = -Math.PI / 2 + t * (Math.PI / 2);
      return { x: cx2 + Math.cos(ang) * r, y: cy + Math.sin(ang) * r, a: ang + Math.PI / 2 };
    }
    if (i === 2) return { x: x + w, y: y + r + s, a: Math.PI / 2 };
    if (i === 3) {
      const t = s / arc;
      const ang = 0 + t * (Math.PI / 2);
      return { x: cx2 + Math.cos(ang) * r, y: cy2 + Math.sin(ang) * r, a: ang + Math.PI / 2 };
    }
    if (i === 4) return { x: x + w - r - s, y: y + h, a: Math.PI };
    if (i === 5) {
      const t = s / arc;
      const ang = Math.PI / 2 + t * (Math.PI / 2);
      return { x: cx + Math.cos(ang) * r, y: cy2 + Math.sin(ang) * r, a: ang + Math.PI / 2 };
    }
    if (i === 6) return { x: x, y: y + h - r - s, a: -Math.PI / 2 };
    {
      const t = s / arc;
      const ang = Math.PI + t * (Math.PI / 2);
      return { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r, a: ang + Math.PI / 2 };
    }
  }

  function nearestU(px, py) {
    let bestU = 0;
    let bestD = Infinity;
    const N = 420;
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const p = posOnTrack(u);
      const dx = p.x - px;
      const dy = p.y - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        bestU = u;
      }
    }
    return bestU;
  }

  function svgPoint(evt) {
    const rect = svg.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / Math.max(1, rect.width)) * 1000;
    const y = ((evt.clientY - rect.top) / Math.max(1, rect.height)) * 650;
    return { x, y };
  }

  function makeTape(seed) {
    const r = mulberry32(seed);
    const words = [
      "glue",
      "dust",
      "loop",
      "soft",
      "knife",
      "late",
      "wire",
      "hiss",
      "paper",
      "hand",
      "ink",
      "room",
      "clock",
      "slow",
      "grain",
      "small",
      "warm",
      "tight",
      "spare",
      "again",
      "listen",
      "hold",
      "turn",
      "tape",
      "light",
      "metal",
      "sleeve",
      "edge",
      "count",
      "near",
      "far",
    ];
    const out = [];
    const target = 1100 + Math.floor(r() * 600);
    while (out.join(" ").length < target) {
      const w = words[Math.floor(r() * words.length)];
      const extra = r() < 0.12 ? "," : "";
      out.push(w + extra);
      if (r() < 0.09) out.push("|");
    }
    return out.join(" ").replace(/\s+\|/g, " |").trim() + " ";
  }

  function safeParse(json, fallback) {
    try {
      return JSON.parse(json);
    } catch {
      return fallback;
    }
  }

  const BIN_KEY = "tapeLoopDesk_bin_v1";

  const state = {
    seed: hashSeed(),
    tape: "",
    playU: 0.0,
    speed: 1.0,
    targetSpeed: 1.0,
    pointer: { x: 0.5, y: 0.5, moved: false },
    headU: 0.09,
    aU: 0.25,
    bU: 0.62,
    drag: null,
    lastHeadIdx: -1,
    undo: [],
    bin: [],
    audio: null,
    soundEnabled: false,
  };

  function initTape() {
    state.tape = makeTape(state.seed);
    state.playU = 0;
    state.lastHeadIdx = -1;
    state.undo = [];
    state.aU = 0.25;
    state.bU = 0.62;
    loopOut.textContent = "full";
  }

  function loadBin() {
    const raw = localStorage.getItem(BIN_KEY);
    const b = safeParse(raw || "[]", []);
    state.bin = Array.isArray(b) ? b.slice(0, 50) : [];
  }

  function saveBin() {
    try {
      localStorage.setItem(BIN_KEY, JSON.stringify(state.bin.slice(0, 50)));
    } catch {
      /* ignore */
    }
  }

  function openPanel() {
    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");
    renderBin();
  }

  function closeBinPanel() {
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
  }

  function renderBin() {
    binList.innerHTML = "";
    if (state.bin.length === 0) {
      const div = document.createElement("div");
      div.className = "binItem";
      div.innerHTML =
        '<div class="binItem__meta"><span>Empty</span><span></span></div><div class="binItem__text">Cut something.</div>';
      binList.appendChild(div);
      return;
    }
    state.bin.forEach((item, idx) => {
      const div = document.createElement("div");
      div.className = "binItem";
      const meta = document.createElement("div");
      meta.className = "binItem__meta";
      meta.textContent = `Scrap ${idx + 1} · ${item.len} chars`;
      const text = document.createElement("div");
      text.className = "binItem__text";
      text.textContent = item.text;
      div.appendChild(meta);
      div.appendChild(text);
      binList.appendChild(div);
    });
  }

  function lenBetween(u0, u1) {
    const d = ((u1 - u0) % 1 + 1) % 1;
    return d;
  }

  function idxAtU(u, n) {
    return Math.floor((((u % 1) + 1) % 1) * n);
  }

  function segmentBetween(u0, u1, text) {
    const n = text.length;
    const i0 = idxAtU(u0, n);
    const i1 = idxAtU(u1, n);
    if (i0 === i1) return { seg: "", rest: text };
    if (i0 < i1) {
      const seg = text.slice(i0, i1);
      const rest = text.slice(0, i0) + text.slice(i1);
      return { seg, rest };
    }
    const seg = text.slice(i0) + text.slice(0, i1);
    const rest = text.slice(i1, i0);
    return { seg, rest };
  }

  function cut() {
    const d = lenBetween(state.aU, state.bU);
    if (d < 0.01) return;

    state.undo.push({ tape: state.tape, aU: state.aU, bU: state.bU });
    const { seg, rest } = segmentBetween(state.aU, state.bU, state.tape);
    if (rest.trim().length > 0) {
      state.bin.unshift({ text: rest.trim(), len: rest.trim().length, t: Date.now() });
      state.bin = state.bin.slice(0, 50);
      saveBin();
    }
    state.tape = (seg.trim().length ? seg.trim() : seg) + " ";
    state.playU = 0;
    state.lastHeadIdx = -1;
    loopOut.textContent = `${Math.max(1, Math.floor(d * 100))}%`;
  }

  function undo() {
    const prev = state.undo.pop();
    if (!prev) return;
    state.tape = prev.tape;
    state.aU = prev.aU;
    state.bU = prev.bU;
    state.playU = 0;
    state.lastHeadIdx = -1;
    loopOut.textContent = "full";
  }

  function buildTokens() {
    tokensG.innerHTML = "";
    const count = 120;
    const els = [];
    for (let i = 0; i < count; i++) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "token");
      t.textContent = "·";
      tokensG.appendChild(t);
      els.push(t);
    }
    return els;
  }

  const tokenEls = buildTokens();

  function setMarkerTransform(el, u) {
    const p = posOnTrack(u);
    el.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
  }

  function setHead() {
    const p = posOnTrack(state.headU);
    const q = posOnTrack(state.headU + 0.002);
    headDot.setAttribute("cx", p.x.toFixed(2));
    headDot.setAttribute("cy", p.y.toFixed(2));
    headLine.setAttribute("x1", p.x.toFixed(2));
    headLine.setAttribute("y1", p.y.toFixed(2));
    headLine.setAttribute("x2", q.x.toFixed(2));
    headLine.setAttribute("y2", q.y.toFixed(2));
  }

  function setTrackPaths() {
    const d = roundedRectD();
    trackPath.setAttribute("d", d);
    tapeFillPath.setAttribute("d", d);
  }

  function inCutRegion(u) {
    const d = lenBetween(state.aU, state.bU);
    if (d < 0.01) return true;
    const fromA = lenBetween(state.aU, u);
    return fromA <= d;
  }

  function updateTokens(dt) {
    const n = Math.max(1, state.tape.length);
    const count = tokenEls.length;
    const baseU = state.playU;

    for (let i = 0; i < count; i++) {
      const u = (baseU + i / count) % 1;
      const p = posOnTrack(u);
      const idx = idxAtU(u, n);
      const ch = state.tape[idx] || " ";
      const el = tokenEls[i];

      el.textContent = ch === "\n" ? " " : ch;
      const isIn = inCutRegion(u);
      el.setAttribute("class", isIn ? "token" : "token token--dim");

      const rot = (p.a * 180) / Math.PI;
      el.setAttribute(
        "transform",
        `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${rot.toFixed(2)})`
      );
      el.setAttribute("text-anchor", "middle");
      el.setAttribute("dominant-baseline", "central");
    }

    const headIdx = idxAtU((state.playU + state.headU) % 1, n);
    if (headIdx !== state.lastHeadIdx) {
      state.lastHeadIdx = headIdx;
      tickSound(state.tape[headIdx] || " ");
    }

    const wobble = 0.07 * Math.sin(performance.now() / 1200);
    state.targetSpeed = lerp(0.2, 2.8, clamp01(state.pointer.x + wobble));
    state.speed = lerp(state.speed, state.targetSpeed, 0.09);
    speedOut.textContent = `${state.speed.toFixed(1)}x`;

    state.playU = (state.playU + (dt * 0.08 * state.speed)) % 1;
  }

  function setupMarkerDrag(el, key) {
    const onDown = (e) => {
      e.preventDefault();
      state.drag = key;
      el.setPointerCapture?.(e.pointerId);
    };
    el.addEventListener("pointerdown", onDown);
  }

  setupMarkerDrag(markerA, "a");
  setupMarkerDrag(markerB, "b");

  svg.addEventListener("pointermove", (e) => {
    const p = svgPoint(e);
    state.pointer.x = clamp01(p.x / 1000);
    state.pointer.y = clamp01(p.y / 650);
    state.pointer.moved = true;

    if (!state.drag) return;
    const u = nearestU(p.x, p.y);
    if (state.drag === "a") state.aU = u;
    if (state.drag === "b") state.bU = u;
  });

  svg.addEventListener("pointerup", () => {
    state.drag = null;
  });
  svg.addEventListener("pointercancel", () => {
    state.drag = null;
  });

  binBtn.addEventListener("click", () => openPanel());
  closePanel.addEventListener("click", () => closeBinPanel());

  cutBtn.addEventListener("click", () => cut());
  undoBtn.addEventListener("click", () => undo());
  newBtn.addEventListener("click", () => {
    state.seed = hashSeed();
    initTape();
  });

  let audio = null;

  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 3800;
    filter.Q.value = 0.7;
    master.gain.value = 0.0;
    filter.connect(master);
    master.connect(ac.destination);

    const noise = ac.createBufferSource();
    const len = Math.floor(ac.sampleRate * 1.5);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
    noise.buffer = buf;
    noise.loop = true;
    const noiseGain = ac.createGain();
    noiseGain.gain.value = 0.0;
    noise.connect(noiseGain);
    noiseGain.connect(filter);
    noise.start();

    audio = { ac, master, filter, noiseGain };
    return audio;
  }

  function tickSound(ch) {
    if (!state.soundEnabled || !audio) return;
    const ac = audio.ac;
    const t = ac.currentTime;

    const code = (ch || " ").charCodeAt(0);
    const base = 180 + ((code * 13) % 620);
    const freq = base * (1 + 0.05 * Math.sin(performance.now() / 700));

    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = freq;
    g.gain.value = 0;
    o.connect(g);
    g.connect(audio.filter);

    const v = 0.05 + 0.06 * clamp01(state.pointer.y);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.06);

    o.start(t);
    o.stop(t + 0.07);

    const scrape = 0.006 + 0.02 * clamp01(state.pointer.y);
    audio.noiseGain.gain.setTargetAtTime(scrape, t, 0.02);
    audio.noiseGain.gain.setTargetAtTime(0.0, t + 0.08, 0.07);
  }

  audioBtn.addEventListener("click", async () => {
    const a = ensureAudio();
    if (!a) {
      audioBtn.textContent = "No audio here";
      audioBtn.disabled = true;
      return;
    }
    try {
      if (a.ac.state !== "running") await a.ac.resume();
      state.soundEnabled = true;
      a.master.gain.setTargetAtTime(0.16, a.ac.currentTime, 0.05);
      audioBtn.textContent = "Sound enabled";
      audioBtn.disabled = true;
      soundOut.textContent = "on";
    } catch {
      audioBtn.textContent = "Audio blocked";
    }
  });

  function render() {
    setTrackPaths();
    setHead();
    setMarkerTransform(markerA, state.aU);
    setMarkerTransform(markerB, state.bU);
  }

  let last = performance.now();
  function loop() {
    const t = performance.now();
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;

    updateTokens(dt);
    render();
    requestAnimationFrame(loop);
  }

  loadBin();
  initTape();
  render();
  requestAnimationFrame(loop);
})();
