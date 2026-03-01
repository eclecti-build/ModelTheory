(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#view");
  const status = $("#status");
  const modeBtn = $("#mode");
  const stepBtn = $("#step");
  const autoBtn = $("#auto");
  const randomizeBtn = $("#randomize");
  const resetBtn = $("#reset");
  const saveBtn = $("#save");
  const loadBtn = $("#load");
  const copyBtn = $("#copy");
  const applyBtn = $("#apply");
  const jsonTa = $("#json");
  const chips = Array.from(document.querySelectorAll(".chip"));

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const PREFERS_REDUCED =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W = 0;
  let H = 0;

  const MACHINE_KEY = "mt:3i5-bcb:finite-listener:v2";

  const N = 12;
  const K = 4;

  const symNames = ["1", "2", "3", "4"];
  const symColors = ["#79a7ff", "#86f0c9", "#f8b16b", "#ff6fa8"];

  let selectedSym = 0;
  let mode = "play"; // play | edit
  let auto = false;
  let autoAccum = 0;

  let current = 0;
  let sourcePick = null;
  let trace = [];
  const traceMax = 36;

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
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

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  const layout = {
    cx: 0,
    cy: 0,
    r: 0,
    nodes: Array.from({ length: N }, () => ({ x: 0, y: 0 })),
  };

  function relayout() {
    layout.cx = W * 0.5;
    layout.cy = H * 0.55;
    layout.r = Math.max(140, Math.min(W, H) * 0.32);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 - Math.PI * 0.5;
      layout.nodes[i].x = layout.cx + Math.cos(a) * layout.r;
      layout.nodes[i].y = layout.cy + Math.sin(a) * layout.r;
    }
  }

  const machine = {
    transitions: Array.from({ length: N }, () => Array(K).fill(0)),
    seed: hash32(String(Date.now())),
  };

  function canonicalize() {
    for (let s = 0; s < N; s++) {
      for (let k = 0; k < K; k++) {
        machine.transitions[s][k] = (s + 1 + k) % N;
      }
    }
  }

  function randomizeTransitions() {
    const rand = mulberry32(machine.seed);
    for (let s = 0; s < N; s++) {
      for (let k = 0; k < K; k++) {
        machine.transitions[s][k] = Math.floor(rand() * N);
      }
    }
  }

  function resetState() {
    current = 0;
    sourcePick = null;
    trace = [];
    autoAccum = 0;
  }

  function serialize() {
    return {
      v: 2,
      n: N,
      k: K,
      seed: machine.seed >>> 0,
      current,
      transitions: machine.transitions.map((row) => row.slice()),
      trace: trace.slice(),
    };
  }

  function apply(obj) {
    if (!obj || obj.v !== 2) return false;
    if (obj.n !== N || obj.k !== K) return false;
    if (!Array.isArray(obj.transitions) || obj.transitions.length !== N)
      return false;
    for (let s = 0; s < N; s++) {
      const row = obj.transitions[s];
      if (!Array.isArray(row) || row.length !== K) return false;
      for (let k = 0; k < K; k++) {
        const t = row[k];
        if (!Number.isFinite(t)) return false;
        const v = Math.max(0, Math.min(N - 1, Math.floor(t)));
        machine.transitions[s][k] = v;
      }
    }
    machine.seed = (obj.seed >>> 0) || machine.seed;
    current = Math.max(0, Math.min(N - 1, Math.floor(obj.current ?? 0)));
    trace = Array.isArray(obj.trace) ? obj.trace.slice(0, traceMax) : [];
    sourcePick = null;
    autoAccum = 0;
    return true;
  }

  function setMode(next) {
    mode = next;
    sourcePick = null;
    modeBtn.textContent = `Mode: ${mode === "edit" ? "Edit" : "Play"}`;
    syncStatus();
  }

  function setSelectedSym(k) {
    selectedSym = k;
    for (const c of chips) {
      const v = Number(c.dataset.sym);
      c.setAttribute("aria-pressed", String(v === k));
    }
    syncStatus();
  }

  function setAuto(on) {
    auto = on;
    autoBtn.textContent = `Auto: ${auto ? "On" : "Off"}`;
  }

  const audio = (() => {
    let ac = null;
    let master = null;
    let muted = false;
    let started = false;

    function ensure() {
      if (ac) return ac;
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.18;
      master.connect(ac.destination);
      return ac;
    }

    function start() {
      if (started) return;
      started = true;
      const a = ensure();
      if (a.state === "suspended") a.resume().catch(() => {});
    }

    function setMuted(m) {
      muted = m;
      if (!master || !ac) return;
      master.gain.setTargetAtTime(muted ? 0.0 : 0.18, ac.currentTime, 0.02);
    }

    function pluck(freq, color, strength) {
      if (muted) return;
      if (!ac || !master) return;
      const now = ac.currentTime;

      const osc = ac.createOscillator();
      const g = ac.createGain();
      const f = ac.createBiquadFilter();
      const n = ac.createOscillator();
      const ng = ac.createGain();

      const hue = (hash32(color) % 360) / 360;
      const wob = 2.2 + hue * 5.5;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * (1 + 0.02 * wob), now + 0.08);

      n.type = "sine";
      n.frequency.setValueAtTime(freq * 2.01, now);
      ng.gain.setValueAtTime(0.0, now);
      ng.gain.linearRampToValueAtTime(0.02 * strength, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      f.type = "lowpass";
      f.frequency.setValueAtTime(800 + 2200 * strength, now);
      f.Q.setValueAtTime(0.6 + 1.2 * strength, now);

      g.gain.setValueAtTime(0.0, now);
      g.gain.linearRampToValueAtTime(0.08 * strength, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(f);
      f.connect(g);
      g.connect(master);

      n.connect(ng);
      ng.connect(master);

      osc.start(now);
      n.start(now);
      osc.stop(now + 0.2);
      n.stop(now + 0.14);
    }

    function noteForState(s) {
      const base = 180;
      const scale = [0, 2, 3, 5, 7, 8, 10];
      const octave = Math.floor(s / scale.length);
      const step = scale[s % scale.length];
      const semis = octave * 12 + step;
      return base * Math.pow(2, semis / 12);
    }

    return { start, setMuted, pluck, noteForState };
  })();

  function syncStatus(extra) {
    if (!status) return;
    const pick = sourcePick === null ? "none" : `q${sourcePick}`;
    const tail = trace.slice(-18).join(" ");
    const editHint =
      mode === "edit"
        ? `Edit: symbol ${symNames[selectedSym]}, source ${pick}.`
        : `Play: symbol ${symNames[selectedSym]}.`;
    status.textContent = [
      `State q${current}.`,
      editHint,
      tail ? `Trace: ${tail}.` : "Trace is empty.",
      extra ? extra : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  function step(symbolIndex) {
    const s = Math.max(0, Math.min(K - 1, symbolIndex | 0));
    const next = machine.transitions[current][s];
    trace.push(`(${symNames[s]}→q${next})`);
    if (trace.length > traceMax) trace.shift();

    const freq = audio.noteForState(next);
    audio.pluck(freq, symColors[s], 0.9);
    current = next;
    syncStatus();
  }

  function nearestNode(x, y) {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = x - layout.nodes[i].x;
      const dy = y - layout.nodes[i].y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const r = 18;
    if (bd <= r * r) return best;
    return -1;
  }

  function setTransition(src, sym, dst) {
    machine.transitions[src][sym] = dst;
    const freq = audio.noteForState(dst) * 1.25;
    audio.pluck(freq, symColors[sym], 0.65);
    syncStatus(`Set δ(q${src}, ${symNames[sym]}) = q${dst}.`);
  }

  function draw(now) {
    const tt = now * 0.001;
    ctx.fillStyle = "#070913";
    ctx.fillRect(0, 0, W, H);

    const glow = 0.5 + 0.5 * Math.sin(tt * 1.1);
    const pulse = 0.65 + 0.35 * Math.sin(tt * 2.2);

    ctx.save();
    ctx.translate(0.5, 0.5);

    for (let k = 0; k < K; k++) {
      ctx.strokeStyle = symColors[k];
      ctx.globalAlpha = k === selectedSym ? 0.42 : 0.17;
      ctx.lineWidth = k === selectedSym ? 2.1 : 1.2;

      for (let s = 0; s < N; s++) {
        const t = machine.transitions[s][k];
        const a = layout.nodes[s];
        const b = layout.nodes[t];

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = -dy / d;
        const ny = dx / d;
        const bend = 18 + k * 9;

        const mx = (a.x + b.x) * 0.5 + nx * bend;
        const my = (a.y + b.y) * 0.5 + ny * bend;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;

    for (let i = 0; i < N; i++) {
      const n = layout.nodes[i];
      const isCurrent = i === current;
      const isSource = i === sourcePick;

      const r = isCurrent ? 11 + 4 * pulse : 10;
      const rim = isSource ? 3.0 : isCurrent ? 2.6 : 1.6;

      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(10,14,28,0.95)";
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSource
        ? symColors[selectedSym]
        : isCurrent
          ? `rgba(190,210,255,${0.85 + 0.12 * glow})`
          : "rgba(255,255,255,0.22)";
      ctx.lineWidth = rim;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`q${i}`, n.x, n.y);
    }

    ctx.restore();
  }

  let lastNow = 0;
  function raf(now) {
    if (auto && !PREFERS_REDUCED) {
      const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
      autoAccum += dt;
      const pace = 0.19;
      if (autoAccum >= pace) {
        autoAccum = 0;
        step(selectedSym);
      }
    }
    lastNow = now;
    draw(now);
    requestAnimationFrame(raf);
  }

  function exportToTextarea() {
    if (!jsonTa) return;
    jsonTa.value = JSON.stringify(serialize(), null, 2);
  }

  async function copyJson() {
    exportToTextarea();
    const text = jsonTa ? jsonTa.value : "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      syncStatus("Copied JSON to clipboard.");
    } catch {
      if (jsonTa) {
        jsonTa.focus();
        jsonTa.select();
      }
      syncStatus("Select the JSON and copy it.");
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(MACHINE_KEY, JSON.stringify(serialize()));
      syncStatus("Saved to local storage.");
    } catch {
      syncStatus("Save failed.");
    }
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(MACHINE_KEY);
      if (!raw) {
        syncStatus("No saved machine yet.");
        return;
      }
      const obj = JSON.parse(raw);
      if (apply(obj)) syncStatus("Loaded from local storage.");
      else syncStatus("Saved machine did not match this version.");
    } catch {
      syncStatus("Load failed.");
    }
  }

  function applyFromTextarea() {
    if (!jsonTa) return;
    try {
      const obj = JSON.parse(jsonTa.value);
      if (apply(obj)) syncStatus("Applied JSON.");
      else syncStatus("That JSON does not fit this machine.");
    } catch {
      syncStatus("JSON parse failed.");
    }
  }

  function onInteractStart() {
    audio.start();
  }

  chips.forEach((b) => {
    b.addEventListener("click", () => {
      onInteractStart();
      setSelectedSym(Number(b.dataset.sym) | 0);
    });
  });

  modeBtn?.addEventListener("click", () => {
    onInteractStart();
    setMode(mode === "play" ? "edit" : "play");
  });

  stepBtn?.addEventListener("click", () => {
    onInteractStart();
    step(selectedSym);
  });

  autoBtn?.addEventListener("click", () => {
    onInteractStart();
    setAuto(!auto);
  });

  randomizeBtn?.addEventListener("click", () => {
    onInteractStart();
    machine.seed = hash32(String(Date.now()) + ":" + Math.random());
    randomizeTransitions();
    sourcePick = null;
    syncStatus("Randomized wiring.");
  });

  resetBtn?.addEventListener("click", () => {
    onInteractStart();
    resetState();
    syncStatus("Reset state.");
  });

  saveBtn?.addEventListener("click", () => {
    onInteractStart();
    saveLocal();
  });

  loadBtn?.addEventListener("click", () => {
    onInteractStart();
    loadLocal();
  });

  copyBtn?.addEventListener("click", () => {
    onInteractStart();
    copyJson();
  });

  applyBtn?.addEventListener("click", () => {
    onInteractStart();
    applyFromTextarea();
  });

  canvas.addEventListener("pointerdown", (e) => {
    onInteractStart();
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const hit = nearestNode(x, y);
    if (hit < 0) {
      sourcePick = null;
      syncStatus();
      return;
    }

    if (mode === "play") {
      current = hit;
      audio.pluck(audio.noteForState(current), symColors[selectedSym], 0.7);
      syncStatus(`Jumped to q${current}.`);
      return;
    }

    if (sourcePick === null) {
      sourcePick = hit;
      syncStatus();
      return;
    }

    setTransition(sourcePick, selectedSym, hit);
    sourcePick = null;
  });

  let audioMuted = false;
  window.addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      e.preventDefault();
      onInteractStart();
      audioMuted = !audioMuted;
      audio.setMuted(audioMuted);
      syncStatus(audioMuted ? "Muted." : "Unmuted.");
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      onInteractStart();
      step(selectedSym);
      return;
    }

    if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
      e.preventDefault();
      onInteractStart();
      const k = Number(e.key) - 1;
      setSelectedSym(k);
      if (mode === "play") step(k);
      return;
    }

    if (e.key === "Escape") {
      sourcePick = null;
      syncStatus();
    }
  });

  function init() {
    resize();
    relayout();
    canonicalize();
    randomizeTransitions();
    setSelectedSym(0);
    setMode("play");
    setAuto(false);
    syncStatus();
    exportToTextarea();
    requestAnimationFrame(raf);
  }

  window.addEventListener("resize", () => {
    resize();
    relayout();
  });

  init();
})();
