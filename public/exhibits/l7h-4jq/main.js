const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const hud = $("#hud");
const statusEl = $("#status");
const presetSel = /** @type {HTMLSelectElement} */ ($("#preset"));
const qualitySel = /** @type {HTMLSelectElement} */ ($("#quality"));
const brushRange = /** @type {HTMLInputElement} */ ($("#brush"));
const resetBtn = /** @type {HTMLButtonElement} */ ($("#resetBtn"));
const helpBtn = /** @type {HTMLButtonElement} */ ($("#helpBtn"));
const help = $("#help");

/** @type {CanvasRenderingContext2D} */
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

let simCanvas = document.createElement("canvas");
let simCtx = simCanvas.getContext("2d", { alpha: false });

let worker = null;
let inFlight = false;
let simW = 0;
let simH = 0;
let dpr = 1;

let lastPointer = null;
let isPainting = false;

function setStatus(text) {
  statusEl.textContent = text;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function qualityToMaxDim(q) {
  if (q === "low") return 220;
  if (q === "high") return 380;
  return 300;
}

function computeSimSize() {
  const rect = canvas.getBoundingClientRect();
  const maxDim = qualityToMaxDim(qualitySel.value);
  const aspect = rect.width / Math.max(1, rect.height);

  let w = maxDim;
  let h = Math.max(140, Math.round(maxDim / Math.max(0.45, aspect)));

  if (aspect < 0.9) {
    h = maxDim;
    w = Math.max(140, Math.round(maxDim * aspect));
  }

  w = clamp(w | 0, 140, 420);
  h = clamp(h | 0, 140, 420);
  return { w, h };
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  ctx.imageSmoothingEnabled = true;

  const size = computeSimSize();
  if (size.w !== simW || size.h !== simH) {
    initWorker(size.w, size.h);
  }
}

function initWorker(w, h) {
  simW = w;
  simH = h;

  simCanvas.width = simW;
  simCanvas.height = simH;
  simCtx = simCanvas.getContext("2d", { alpha: false });
  simCtx.imageSmoothingEnabled = false;

  if (worker) worker.terminate();
  if (!("Worker" in window)) {
    setStatus("Web Workers are not supported here.");
    worker = null;
    return;
  }

  worker = new Worker("./worker.js", { type: "classic" });
  inFlight = false;

  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "inited") {
      setStatus(`Ready. Grid ${msg.w}x${msg.h}.`);
      return;
    }

    if (msg.type === "preset") {
      setStatus(`Preset: ${msg.name}.`);
      return;
    }

    if (msg.type === "reset") {
      setStatus("Reset.");
      return;
    }

    if (msg.type === "frame") {
      inFlight = false;
      const buf = msg.buffer;
      if (!(buf instanceof ArrayBuffer)) return;
      const pixels = new Uint8ClampedArray(buf);
      const img = new ImageData(pixels, msg.w, msg.h);
      simCtx.putImageData(img, 0, 0);
      drawToScreen();
      return;
    }
  };

  worker.onerror = () => {
    setStatus("Worker error. Try lowering quality.");
  };

  worker.postMessage({ type: "init", w: simW, h: simH, preset: presetSel.value });
}

function drawToScreen() {
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(simCanvas, 0, 0, cw, ch);

  // subtle vignette
  const g = ctx.createRadialGradient(
    cw * 0.5,
    ch * 0.45,
    Math.min(cw, ch) * 0.08,
    cw * 0.5,
    ch * 0.5,
    Math.max(cw, ch) * 0.65
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
}

function canvasToSim(pt) {
  const rect = canvas.getBoundingClientRect();
  const x = (pt.clientX - rect.left) / Math.max(1, rect.width);
  const y = (pt.clientY - rect.top) / Math.max(1, rect.height);
  return {
    x: clamp(x, 0, 1) * (simW - 1),
    y: clamp(y, 0, 1) * (simH - 1),
  };
}

function paintFromPointer(ev) {
  if (!worker) return;
  if (!simW || !simH) return;
  const p = canvasToSim(ev);

  const radius = Number(brushRange.value);
  const strength = 0.9;
  const mode = ev.shiftKey ? "erase" : "paint";
  worker.postMessage({
    type: "paint",
    x: p.x,
    y: p.y,
    radius,
    strength,
    mode,
  });
}

function tick() {
  if (worker && !inFlight) {
    inFlight = true;
    worker.postMessage({ type: "step", steps: 10 });
  }
  requestAnimationFrame(tick);
}

function setHelp(open) {
  if (open) {
    help.hidden = false;
    helpBtn.setAttribute("aria-expanded", "true");
    helpBtn.textContent = "Hide";
  } else {
    help.hidden = true;
    helpBtn.setAttribute("aria-expanded", "false");
    helpBtn.textContent = "Help";
  }
}

function initUI() {
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("pointerdown", (ev) => {
    isPainting = true;
    lastPointer = ev;
    canvas.setPointerCapture(ev.pointerId);
    paintFromPointer(ev);
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!isPainting) return;
    lastPointer = ev;
    paintFromPointer(ev);
  });

  canvas.addEventListener("pointerup", () => {
    isPainting = false;
    lastPointer = null;
  });

  canvas.addEventListener("pointercancel", () => {
    isPainting = false;
    lastPointer = null;
  });

  presetSel.addEventListener("change", () => {
    if (!worker) return;
    worker.postMessage({ type: "preset", name: presetSel.value });
  });

  qualitySel.addEventListener("change", () => {
    resize();
  });

  resetBtn.addEventListener("click", () => {
    if (!worker) return;
    worker.postMessage({ type: "reset" });
  });

  helpBtn.addEventListener("click", () => {
    setHelp(help.hidden);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "?" || (ev.key === "/" && ev.shiftKey)) {
      setHelp(help.hidden);
      ev.preventDefault();
      return;
    }
    if (ev.key === "r" || ev.key === "R") {
      if (worker) worker.postMessage({ type: "reset" });
      return;
    }
  });

  window.addEventListener(
    "resize",
    () => {
      resize();
      if (isPainting && lastPointer) paintFromPointer(lastPointer);
    },
    { passive: true }
  );
}

function boot() {
  setHelp(false);
  initUI();
  resize();
  tick();
}

boot();
const $ = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element: ${id}`);
  return el;
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function nowMs() {
  return performance.now();
}

function pickTopSymbols(str, k = 3) {
  const counts = new Map();
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const items = [...counts.entries()];
  items.sort((a, b) => b[1] - a[1]);
  return items.slice(0, k).map(([ch, n]) => ({ ch, n }));
}

function mixEntropy01(str) {
  if (!str.length) return 0;
  const counts = new Map();
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const k = counts.size;
  if (k <= 1) return 0;
  let h = 0;
  for (const n of counts.values()) {
    const p = n / str.length;
    h -= p * Math.log(p);
  }
  return clamp(h / Math.log(k), 0, 1);
}

function hash32(x) {
  x |= 0;
  x = (x + 0x7ed55d16 + (x << 12)) | 0;
  x = (x ^ 0xc761c23c ^ (x >>> 19)) | 0;
  x = (x + 0x165667b1 + (x << 5)) | 0;
  x = (x + 0xd3a2646c ^ (x << 9)) | 0;
  x = (x + 0xfd7046c5 + (x << 3)) | 0;
  x = (x ^ 0xb55a4f09 ^ (x >>> 16)) | 0;
  return x >>> 0;
}

function colorForSymbol(ch, gen, x, mode = "loom") {
  const code = ch.codePointAt(0) ?? 0;
  const base = hash32((code * 2654435761) ^ (gen * 1013904223) ^ (x * 374761393));
  const t = base / 0xffffffff;
  const hue =
    mode === "orbit"
      ? (360 * ((t * 0.65 + (gen % 97) / 97) % 1)) % 360
      : mode === "salt"
        ? (360 * ((t * 0.92 + (x % 41) / 41) % 1)) % 360
        : (360 * ((t * 0.78 + (x % 67) / 67) % 1)) % 360;

  const sat = mode === "salt" ? 62 : 70;
  const lum = mode === "orbit" ? 54 : 50;
  return `hsl(${hue.toFixed(1)}deg ${sat}% ${lum}%)`;
}

function parseRules(text) {
  const rules = [];
  const errors = [];
  const lines = text.replaceAll("\r\n", "\n").split("\n");

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) continue;

    const m =
      line.match(/^(.?)\s*(?:=|->)\s*(.*)$/) ||
      line.match(/^(.?)\s*:\s*(.*)$/);

    if (!m) {
      errors.push(`Line ${i + 1}: Could not parse "${raw}"`);
      continue;
    }

    const from = (m[1] ?? "").trim();
    const to = (m[2] ?? "").replaceAll(" ", "");
    if (from.length !== 1) {
      errors.push(`Line ${i + 1}: Left side must be one character`);
      continue;
    }
    rules.push([from, to]);
  }

  return { rules, errors };
}

function toast(msg, kind = "info") {
  const el = $("toast");
  el.textContent = msg;
  el.dataset.kind = kind;
  el.classList.add("on");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("on"), 1600);
}

function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  const scale = [0, 3, 5, 7, 10]; // minor pentatonic
  const baseHz = 110;

  function rampTo(param, value, t, tau = 0.02) {
    param.cancelScheduledValues(t);
    param.setTargetAtTime(value, t, tau);
  }

  function play(str, mix) {
    if (ctx.state !== "running") return;
    const t0 = ctx.currentTime;
    const top = pickTopSymbols(str, 3);
    const nVoices = Math.max(1, Math.min(3, top.length));

    const target = 0.11 + 0.14 * mix;
    rampTo(master.gain, target, t0, 0.02);
    rampTo(master.gain, 0.0, t0 + 0.18, 0.05);

    for (let i = 0; i < nVoices; i++) {
      const ch = top[i].ch;
      const code = ch.codePointAt(0) ?? 65;
      const degree = scale[code % scale.length];
      const octave = ((code >>> 2) % 3) - 1;
      const hz = baseHz * 2 ** (octave + degree / 12);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = ["sine", "triangle", "sawtooth"][code % 3];
      osc.frequency.value = hz;

      filter.type = "lowpass";
      filter.frequency.value = 900 + 1600 * mix;
      filter.Q.value = 0.6;

      gain.gain.value = 0.0;
      rampTo(gain.gain, 0.18 / nVoices, t0, 0.01);
      rampTo(gain.gain, 0.0, t0 + 0.15, 0.03);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);

      osc.start(t0);
      osc.stop(t0 + 0.25);
    }
  }

  return {
    ctx,
    play,
    async enable() {
      if (ctx.state === "suspended") await ctx.resume();
    },
    disable() {
      master.gain.value = 0.0;
    },
  };
}

const PRESETS = {
  loom: {
    seed: "A",
    rules: `A = AB\nB = AC\nC = BA`,
    mode: "loom",
  },
  orbit: {
    seed: "A",
    rules: `A = A+B\nB = B-C\nC = C+A\n+ = -+\n- = +-`,
    mode: "orbit",
  },
  salt: {
    seed: "....*....",
    rules: `. = ..*\n* = .#.\n# = *..`,
    mode: "salt",
  },
};

function randomRules() {
  const symbols = ["A", "B", "C", "D", "E"];
  const out = [];
  for (const s of symbols) {
    let rep = "";
    const len = 2 + (hash32(s.charCodeAt(0) * 919) % 4);
    for (let i = 0; i < len; i++) rep += symbols[hash32((s.charCodeAt(0) << 16) ^ i * 1337) % symbols.length];
    out.push(`${s} = ${rep}`);
  }
  return { seed: "A", rules: out.join("\n"), mode: "loom" };
}

const canvas = $("loom");
const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
if (!ctx) throw new Error("Canvas 2D not available");

const panel = $("panel");
const togglePanel = $("togglePanel");
const toggleRun = $("toggleRun");
const stepOnce = $("stepOnce");
const reset = $("reset");
const randomize = $("randomize");
const snapshot = $("snapshot");
const soundToggle = $("sound");
const presetSel = $("preset");
const seedInput = $("seed");
const rulesText = $("rules");

const speed = $("speed");
const speedValue = $("speedValue");
const rowHeight = $("rowHeight");
const rowHeightValue = $("rowHeightValue");
const cols = $("cols");
const colsValue = $("colsValue");

const statGen = $("statGen");
const statLen = $("statLen");
const statMix = $("statMix");

let dpr = 1;
let buffer = document.createElement("canvas");
let bctx = buffer.getContext("2d", { alpha: true });
if (!bctx) throw new Error("Offscreen buffer not available");

let running = false;
let pending = false;
let mode = "loom";
let gen = 0;
let current = "A";
let clipped = false;

let lastT = nowMs();
let acc = 0;

let maxLen = 6500;

let audio = null;

function setStats() {
  statGen.textContent = String(gen);
  statLen.textContent = clipped ? `${current.length}+` : String(current.length);
  statMix.textContent = mixEntropy01(current).toFixed(2);
}

function resize() {
  dpr = clamp(Math.floor(window.devicePixelRatio || 1), 1, 3);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(2, Math.floor(rect.width * dpr));
  const h = Math.max(2, Math.floor(rect.height * dpr));

  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;

  buffer.width = w;
  buffer.height = h;
  bctx.clearRect(0, 0, w, h);

  ctx.imageSmoothingEnabled = false;
  bctx.imageSmoothingEnabled = false;
}

function setPanelCollapsed(collapsed) {
  panel.classList.toggle("collapsed", collapsed);
  for (const sec of panel.querySelectorAll(".section")) {
    sec.style.display = collapsed ? "none" : "";
  }
  togglePanel.title = collapsed ? "Expand panel" : "Collapse panel";
  togglePanel.setAttribute("aria-label", collapsed ? "Expand panel" : "Collapse panel");
  togglePanel.textContent = collapsed ? "⟩" : "⟨";
}

function drawRow(str) {
  const rh = Math.max(1, Number(rowHeight.value) | 0);
  const colCount = clamp(Number(cols.value) | 0, 20, 2000);
  const w = buffer.width;
  const h = buffer.height;
  const y = h - rh;

  bctx.drawImage(buffer, 0, -rh);
  bctx.clearRect(0, y, w, rh);

  const len = str.length || 1;
  const cw = w / colCount;

  for (let i = 0; i < colCount; i++) {
    const idx = Math.floor((i / colCount) * len);
    const ch = str[idx] ?? " ";
    bctx.fillStyle = colorForSymbol(ch, gen, i, mode);
    const x = Math.floor(i * cw);
    const x2 = Math.floor((i + 1) * cw);
    bctx.fillRect(x, y, Math.max(1, x2 - x), rh);
  }

  const fade = 0.08 + 0.12 * (1 - mixEntropy01(str));
  bctx.fillStyle = `rgba(0,0,0,${fade.toFixed(3)})`;
  bctx.fillRect(0, y, w, rh);
}

function drawOverlay() {
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(buffer, 0, 0);

  const g = ctx.createRadialGradient(w * 0.2, h * 0.2, Math.min(w, h) * 0.2, w * 0.5, h * 0.55, Math.min(w, h) * 0.9);
  g.addColorStop(0, "rgba(255,255,255,0.035)");
  g.addColorStop(1, "rgba(0,0,0,0.20)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let y = 0; y < h; y += 3 * dpr) ctx.fillRect(0, y, w, 1);
}

function setRunning(on) {
  running = on;
  toggleRun.textContent = running ? "Pause" : "Run";
}

function makeWorker() {
  try {
    return new Worker("./rewrite-worker.js", { type: "module" });
  } catch {
    return null;
  }
}

let worker = makeWorker();
let workerOk = !!worker;

function postWorker(msg) {
  if (!worker) return false;
  worker.postMessage(msg);
  return true;
}

function configureEngine() {
  const seed = seedInput.value || "A";
  const parsed = parseRules(rulesText.value);
  if (parsed.errors.length) toast(parsed.errors[0], "error");

  current = seed;
  gen = 0;
  clipped = false;
  setStats();
  bctx.clearRect(0, 0, buffer.width, buffer.height);
  drawRow(current);

  if (worker) {
    postWorker({
      type: "configure",
      seed,
      rules: parsed.rules,
      maxLen,
    });
  }
}

function localStep() {
  const { rules } = parseRules(rulesText.value);
  const map = new Map(rules);
  const s = current;
  let out = "";
  for (let i = 0; i < s.length; i++) {
    out += map.get(s[i]) ?? s[i];
    if (out.length >= maxLen) break;
  }
  clipped = out.length >= maxLen;
  current = out.slice(0, maxLen);
  gen++;
  setStats();
  drawRow(current);

  if (soundToggle.checked) {
    audio?.play(current, mixEntropy01(current));
  }
}

function stepEngine() {
  if (!worker) return localStep();
  if (pending) return;
  pending = true;
  postWorker({ type: "step" });
}

function setPreset(name) {
  const p = PRESETS[name] ?? PRESETS.loom;
  mode = p.mode;
  seedInput.value = p.seed;
  rulesText.value = p.rules;
  configureEngine();
}

function applyRandom() {
  const p = randomRules();
  mode = p.mode;
  seedInput.value = p.seed;
  rulesText.value = p.rules;
  presetSel.value = "loom";
  configureEngine();
  toast("New rules", "info");
}

function saveSnapshot() {
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "").replaceAll("-", "");
  a.download = `rewrite-loom_${stamp}.png`;
  a.href = canvas.toDataURL("image/png");
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast("Saved snapshot", "info");
}

function setUiNumbers() {
  speedValue.textContent = speed.value;
  rowHeightValue.textContent = rowHeight.value;
  colsValue.textContent = cols.value;
}

function ensureWorker() {
  if (worker) return;
  worker = makeWorker();
  workerOk = !!worker;
  if (!worker) return;

  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type !== "state") return;
    pending = false;
    current = msg.str;
    gen = msg.gen;
    clipped = !!msg.clipped;
    setStats();
    drawRow(current);
    if (soundToggle.checked) audio?.play(current, mixEntropy01(current));
  };

  worker.onerror = () => {
    workerOk = false;
    worker?.terminate?.();
    worker = null;
    pending = false;
    toast("Worker disabled. Running locally.", "error");
  };

  configureEngine();
}

function bind() {
  window.addEventListener("resize", () => {
    resize();
    toast("Resized", "info");
  });

  togglePanel.addEventListener("click", () => {
    const collapsed = !panel.classList.contains("collapsed");
    setPanelCollapsed(collapsed);
  });

  toggleRun.addEventListener("click", () => setRunning(!running));
  stepOnce.addEventListener("click", () => stepEngine());
  reset.addEventListener("click", () => {
    configureEngine();
    toast("Reset", "info");
  });
  randomize.addEventListener("click", () => applyRandom());
  snapshot.addEventListener("click", () => saveSnapshot());

  presetSel.addEventListener("change", () => setPreset(presetSel.value));

  seedInput.addEventListener("change", () => configureEngine());
  rulesText.addEventListener("change", () => configureEngine());

  speed.addEventListener("input", () => setUiNumbers());
  rowHeight.addEventListener("input", () => setUiNumbers());
  cols.addEventListener("input", () => setUiNumbers());

  rowHeight.addEventListener("change", () => {
    configureEngine();
    toast("Row height set", "info");
  });

  cols.addEventListener("change", () => {
    configureEngine();
    toast("Columns set", "info");
  });

  soundToggle.addEventListener("change", async () => {
    if (soundToggle.checked) {
      audio = audio ?? createAudio();
      if (!audio) {
        toast("Audio not available", "error");
        soundToggle.checked = false;
        return;
      }
      await audio.enable();
      toast("Sound on", "info");
    } else {
      audio?.disable();
      toast("Sound off", "info");
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === " " && !(ev.ctrlKey || ev.metaKey || ev.altKey)) {
      ev.preventDefault();
      setRunning(!running);
      return;
    }
    if (ev.key === "Enter" && !(ev.ctrlKey || ev.metaKey || ev.altKey)) {
      ev.preventDefault();
      stepEngine();
      return;
    }
    if (ev.key.toLowerCase() === "r") {
      applyRandom();
      return;
    }
    if (ev.key === "0") {
      configureEngine();
      toast("Reset", "info");
      return;
    }
  });
}

function tick() {
  const t = nowMs();
  const dt = t - lastT;
  lastT = t;

  resize();
  drawOverlay();

  if (running) {
    const sps = Number(speed.value) || 0;
    if (sps > 0) {
      acc += dt;
      const interval = 1000 / sps;
      if (acc >= interval && !pending) {
        acc = acc % interval;
        stepEngine();
      }
    }
  }

  requestAnimationFrame(tick);
}

function init() {
  setUiNumbers();
  setPanelCollapsed(false);
  bind();
  ensureWorker();
  setPreset("loom");
  setRunning(false);

  if (!workerOk) toast("Worker unavailable. Running locally.", "info");
  toast("Ready. Press Space.", "info");
  tick();
}

init();
