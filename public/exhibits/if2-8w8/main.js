(() => {
  "use strict";

  const paper = /** @type {HTMLCanvasElement} */ (document.getElementById("paper"));
  const ctx = paper.getContext("2d", { alpha: false });
  if (!ctx) return;

  const phraseEl = /** @type {HTMLInputElement} */ (document.getElementById("phrase"));
  const signalEl = /** @type {HTMLInputElement} */ (document.getElementById("signal"));
  const offsetEl = /** @type {HTMLInputElement} */ (document.getElementById("offset"));
  const signalVal = /** @type {HTMLDivElement} */ (document.getElementById("signalVal"));
  const offsetVal = /** @type {HTMLDivElement} */ (document.getElementById("offsetVal"));
  const printBtn = /** @type {HTMLButtonElement} */ (document.getElementById("print"));
  const soundBtn = /** @type {HTMLButtonElement} */ (document.getElementById("sound"));
  const clearBtn = /** @type {HTMLButtonElement} */ (document.getElementById("clear"));
  const chipsEl = /** @type {HTMLDivElement} */ (document.getElementById("chips"));

  function fmtOffset(v) {
    const n = Number(v) | 0;
    return (n >= 0 ? "+" : "") + n + "h";
  }

  function updateLabels() {
    signalVal.textContent = String(signalEl.value);
    offsetVal.textContent = fmtOffset(offsetEl.value);
  }

  signalEl.addEventListener("input", updateLabels, { passive: true });
  offsetEl.addEventListener("input", updateLabels, { passive: true });
  updateLabels();

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {string} s */
  function sanitizePhrase(s) {
    const trimmed = (s || "").trim();
    if (!trimmed) return "no phrase";
    return trimmed.replace(/\s+/g, " ").slice(0, 44);
  }

  /** @param {string} s @param {number} w */
  function fixedWidth(s, w) {
    const t = s.length > w ? s.slice(0, w) : s;
    return t + " ".repeat(Math.max(0, w - t.length));
  }

  function wrapText(s, w) {
    const words = s.split(/\s+/g).filter(Boolean);
    /** @type {string[]} */
    const out = [];
    let line = "";
    for (const word of words) {
      if (!line) {
        line = word;
        continue;
      }
      if (line.length + 1 + word.length <= w) {
        line += " " + word;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
    return out.length ? out : [""];
  }

  function nowStamp(offsetHours) {
    const ms = Date.now() + offsetHours * 3600_000;
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return (
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      " " +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes()) +
      ":" +
      pad(d.getSeconds())
    );
  }

  const COLS = 42;

  const nouns = [
    "river",
    "stairwell",
    "parking lot",
    "kitchen light",
    "bus stop",
    "empty chair",
    "late email",
    "door chain",
    "overpass",
    "laundry room",
    "quiet hallway",
    "paper cup",
    "cold key",
    "umbrella",
    "street sign",
  ];
  const verbs = [
    "leans",
    "forgets",
    "waits",
    "repeats",
    "misreads",
    "drifts",
    "hesitates",
    "returns",
    "holds",
    "pretends",
    "stutters",
    "listens",
    "folds",
    "stays",
  ];
  const adj = [
    "soft",
    "damp",
    "small",
    "bright",
    "heavy",
    "thin",
    "uneven",
    "warm",
    "blue",
    "dusty",
    "sharp",
    "tired",
    "early",
    "late",
  ];
  const sky = [
    "low cloud",
    "clear sky",
    "thin fog",
    "hard rain",
    "dry heat",
    "light snow",
    "wind",
    "still air",
    "distant thunder",
    "flat grey",
    "sun glare",
  ];

  function pick(rng, arr) {
    return arr[(rng() * arr.length) | 0];
  }

  function makeSlip(phrase, signal, offsetHours, forcedStamp) {
    const header = "IF2-8W8  LOST PRINTER";
    const stamp = forcedStamp || nowStamp(offsetHours);
    const seed = hash32(`${phrase}|${signal}|${offsetHours}|${stamp}`);
    const rng = makeRng(seed);
    const sigBar = Math.max(0, Math.min(10, Math.round((signal / 100) * 10)));
    const sig = "[" + "#".repeat(sigBar) + "-".repeat(10 - sigBar) + "]";

    const a = pick(rng, adj);
    const n = pick(rng, nouns);
    const v = pick(rng, verbs);
    const s = pick(rng, sky);

    const lines = [];
    lines.push(fixedWidth(header, COLS));
    lines.push(fixedWidth(stamp, COLS));
    lines.push(fixedWidth("SIGNAL " + sig + " " + String(signal).padStart(3, " "), COLS));
    lines.push(fixedWidth("PHRASE " + phrase, COLS));
    lines.push(fixedWidth(" ", COLS));
    lines.push(fixedWidth("FORECAST (UNSENT)", COLS));
    lines.push(fixedWidth(" ", COLS));

    const body = [
      `At ${stamp.slice(11, 16)}, ${s} arrives and then changes its mind.`,
      `A ${a} ${n} ${v} as if it heard your phrase through a wall.`,
      `If you go outside, bring nothing. If you stay in, open one window.`,
      `This is not advice. It is a record of a day that missed you.`,
    ];

    for (const para of body) {
      const wrapped = wrapText(para, COLS);
      for (const w of wrapped) lines.push(fixedWidth(w, COLS));
      lines.push(fixedWidth(" ", COLS));
    }

    lines.push(fixedWidth("CUT HERE", COLS));
    lines.push(fixedWidth("------------------------------------------".slice(0, COLS), COLS));

    return { seed, stamp, phrase, signal, offsetHours, lines };
  }

  // Storage for recent slips (metadata only)
  const storeKey = "if2-8w8:slips";
  /** @type {{stamp:string, phrase:string, signal:number, offsetHours:number}[]} */
  let slips = [];

  function loadSlips() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) slips = parsed.slice(0, 10);
    } catch {
      slips = [];
    }
  }

  function saveSlips() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(slips.slice(0, 10)));
    } catch {
      // ignore
    }
  }

  function renderChips() {
    chipsEl.innerHTML = "";
    for (let i = 0; i < slips.length; i++) {
      const s = slips[i];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.title = "Reprint";
      const t = document.createElement("span");
      t.className = "t";
      t.textContent = `${s.stamp.slice(5, 16)}  ${s.phrase}`;
      b.appendChild(t);
      b.addEventListener("click", () => {
        phraseEl.value = s.phrase === "no phrase" ? "" : s.phrase;
        signalEl.value = String(s.signal);
        offsetEl.value = String(s.offsetHours);
        updateLabels();
        printSlip(true, s.stamp);
      });
      chipsEl.appendChild(b);
    }
  }

  loadSlips();
  renderChips();

  // Audio (optional)
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  let soundOn = false;

  function ensureAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (ac) return true;
    ac = new AudioCtx();
    master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);
    return true;
  }

  function setSound(on) {
    soundOn = on;
    soundBtn.textContent = on ? "Sound: on" : "Sound: off";
    if (!ensureAudio() || !ac || !master) return;
    ac.resume?.();
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(on ? 0.33 : 0.0, now, 0.05);
  }

  soundBtn.addEventListener("click", () => setSound(!soundOn));

  function clickSound(strength) {
    if (!soundOn) return;
    if (!ensureAudio() || !ac || !master) return;
    const sr = ac.sampleRate;
    const len = Math.max(1, Math.floor(sr * 0.02));
    const buf = ac.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 3);
      data[i] = (Math.random() * 2 - 1) * env * strength;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 1800 + Math.random() * 800;
    filt.Q.value = 0.9;
    src.connect(filt);
    filt.connect(master);
    src.start();
  }

  // Paper buffer as lines
  /** @type {string[]} */
  let logLines = [];
  let scroll = 0;
  let targetScroll = 0;
  let isPrinting = false;
  let lastSlip = null;

  function clearPaper() {
    logLines = [];
    scroll = 0;
    targetScroll = 0;
    isPrinting = false;
    lastSlip = null;
  }

  clearBtn.addEventListener("click", () => {
    clearPaper();
    slips = [];
    saveSlips();
    renderChips();
    clickSound(0.55);
  });

  function fitCanvas() {
    const r = paper.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    paper.width = Math.max(1, Math.floor(r.width * dpr));
    paper.height = Math.max(1, Math.floor(r.height * dpr));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  window.addEventListener("resize", fitCanvas, { passive: true });
  fitCanvas();

  function drawNoise(w, h, alpha) {
    const step = 2;
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (Math.random() < 0.05) ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function drawPaper(t) {
    const w = paper.width;
    const h = paper.height;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

    ctx.fillStyle = "#f6f1e3";
    ctx.fillRect(0, 0, w, h);

    // curl shading
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "rgba(0,0,0,0.06)");
    grad.addColorStop(0.12, "rgba(0,0,0,0.0)");
    grad.addColorStop(0.88, "rgba(0,0,0,0.0)");
    grad.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const fontSize = Math.max(12, Math.floor(14 * dpr));
    const lineH = Math.floor(fontSize * 1.34);
    ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(18,18,18,0.92)";

    // scrolling content
    const xPad = Math.floor(18 * dpr);
    const yPad = Math.floor(18 * dpr);
    const maxLines = Math.floor((h - yPad * 2) / lineH);

    const start = Math.max(0, logLines.length - maxLines - Math.floor(scroll / lineH) - 2);
    const end = Math.min(logLines.length, start + maxLines + 4);

    for (let i = start; i < end; i++) {
      const y = yPad + (i - start) * lineH - (scroll % lineH);
      const jitter = (Math.sin((t * 0.001 + i) * 1.7) * 0.35 + (Math.random() - 0.5) * 0.2) * dpr;
      ctx.fillText(logLines[i], xPad + jitter, y);
    }

    // faint feed marks
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    for (let y = ((t * 0.02) | 0) % 16; y < h; y += 16) {
      ctx.fillRect(0, y, w, 1);
    }

    drawNoise(w, h, 0.08);
  }

  function pushLines(lines) {
    const maxKeep = 650;
    for (const ln of lines) logLines.push(ln);
    if (logLines.length > maxKeep) logLines = logLines.slice(logLines.length - maxKeep);
  }

  async function printSlip(fromChip, forcedStamp) {
    const phrase = sanitizePhrase(phraseEl.value);
    const signal = Number(signalEl.value) | 0;
    const offsetHours = Number(offsetEl.value) | 0;

    const slip = makeSlip(phrase, signal, offsetHours, forcedStamp);
    lastSlip = slip;

    if (!fromChip) {
      slips.unshift({ stamp: slip.stamp, phrase, signal, offsetHours });
      slips = slips.slice(0, 10);
      saveSlips();
      renderChips();
    }

    clickSound(0.7);
    isPrinting = true;

    // print line by line for pacing
    pushLines([fixedWidth(" ", COLS)]);
    for (let i = 0; i < slip.lines.length; i++) {
      pushLines([slip.lines[i]]);
      targetScroll += 18;
      clickSound(0.16 + (i % 6 === 0 ? 0.1 : 0.0));
      // let the renderer breathe
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 14));
    }

    pushLines([fixedWidth(" ", COLS), fixedWidth(" ", COLS)]);
    targetScroll += 32;
    isPrinting = false;
  }

  printBtn.addEventListener("click", () => {
    ensureAudio();
    if (!soundOn) ac?.resume?.();
    printSlip(false);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "p" || e.key === "P") {
      e.preventDefault();
      printSlip(false);
    }
    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      setSound(!soundOn);
    }
  });

  phraseEl.addEventListener("focus", () => {
    if (!soundOn) return;
    clickSound(0.18);
  });

  // seed the page with one quiet slip (no sound)
  if (slips.length === 0) {
    phraseEl.value = "";
    updateLabels();
    const slip = makeSlip("no phrase", Number(signalEl.value) | 0, Number(offsetEl.value) | 0);
    lastSlip = slip;
    pushLines(slip.lines.slice(0, 10));
  }

  function tick(t) {
    // smooth scroll toward target
    const speed = isPrinting ? 0.2 : 0.12;
    scroll = scroll + (targetScroll - scroll) * speed;
    if (Math.abs(targetScroll - scroll) < 0.2) scroll = targetScroll;
    drawPaper(t);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
