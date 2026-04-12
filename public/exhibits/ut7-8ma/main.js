(() => {
  const $ = (sel) => document.querySelector(sel);
  const textEl = $("#text");
  const statsEl = $("#stats");
  const seedEl = $("#seed");
  const historyEl = $("#history");
  const randomBtn = $("#random");
  const saveBtn = $("#save");
  const clearBtn = $("#clearHistory");
  const soundEl = $("#sound");
  const drawG = $("#draw");
  const marksG = $("#marks");

  const STORAGE_KEY = "ut7-8ma-sigilpad-history";
  const MAX_HISTORY = 14;

  const state = {
    history: [],
    audio: { enabled: false, ctx: null, master: null },
    lastSeed: 0,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(arr, r) {
    return arr[Math.floor(r() * arr.length)];
  }

  function ensureAudio() {
    if (state.audio.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ac = new AudioCtx();
    const master = ac.createGain();
    master.gain.value = 0.10;
    master.connect(ac.destination);
    state.audio.ctx = ac;
    state.audio.master = master;
  }

  function clickSound(seed, intensity = 1) {
    if (!state.audio.enabled) return;
    ensureAudio();
    const ac = state.audio.ctx;
    const master = state.audio.master;
    if (!ac || !master) return;

    const now = ac.currentTime;
    const r = mulberry32(seed ^ 0xa5a5a5a5);
    const base = 210 + r() * 680;
    const o1 = ac.createOscillator();
    const o2 = ac.createOscillator();
    const g = ac.createGain();
    o1.type = "triangle";
    o2.type = "sine";
    o1.frequency.setValueAtTime(base, now);
    o2.frequency.setValueAtTime(base * (1.5 + r() * 0.8), now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06 * intensity, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(1900, now);
    f.Q.setValueAtTime(0.7, now);
    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(master);
    o1.start(now);
    o2.start(now);
    o1.stop(now + 0.11);
    o2.stop(now + 0.11);
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function toSmoothPath(points, closed = false) {
    if (points.length < 2) return "";
    const p = points;
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    let d = `M ${p[0].x.toFixed(2)} ${p[0].y.toFixed(2)}`;
    if (points.length === 2) {
      d += ` L ${p[1].x.toFixed(2)} ${p[1].y.toFixed(2)}`;
      return d;
    }
    for (let i = 1; i < p.length - 1; i++) {
      const m = mid(p[i], p[i + 1]);
      d += ` Q ${p[i].x.toFixed(2)} ${p[i].y.toFixed(2)} ${m.x.toFixed(2)} ${m.y.toFixed(2)}`;
    }
    d += ` L ${p[p.length - 1].x.toFixed(2)} ${p[p.length - 1].y.toFixed(2)}`;
    if (closed) d += " Z";
    return d;
  }

  function buildSigil(input) {
    const clean = (input || "").replace(/\s+/g, " ").trim();
    const seed = clean.length ? hash32(clean) : 0;
    state.lastSeed = seed;
    const r = mulberry32(seed ^ 0x51ed270b);

    const center = { x: 500, y: 350 };
    let x = center.x + (r() - 0.5) * 30;
    let y = center.y + (r() - 0.5) * 30;
    let ang = (r() * Math.PI * 2);
    let step = 10 + r() * 16;
    let curl = 0.22 + r() * 0.55;
    let jitter = 0.8 + r() * 2.2;
    let penDown = true;

    const strokes = [];
    let current = [{ x, y }];
    const knots = [];

    const vowels = new Set(["a", "e", "i", "o", "u", "y"]);
    const punctuation = new Set([",", ".", "!", "?", ":", ";"]);

    function pushStroke() {
      if (current.length > 1) strokes.push(current);
      current = [{ x, y }];
    }

    function knotAt(px, py, w) {
      knots.push({ x: px, y: py, w });
    }

    const chars = clean.length ? clean.split("") : [" "];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const code = ch.charCodeAt(0) || 0;
      const lower = ch.toLowerCase();

      if (ch === " ") {
        penDown = false;
        pushStroke();
        ang += (r() - 0.5) * 0.8;
        step = clamp(step + (r() - 0.5) * 6, 6, 28);
        continue;
      }

      if (punctuation.has(ch)) {
        knotAt(x, y, 3.5 + (code % 5));
        ang += (r() - 0.5) * 1.6;
        step = clamp(step + 2.5, 6, 30);
      }

      const isLetter = /[a-z]/i.test(ch);
      const isDigit = /[0-9]/.test(ch);
      const turnBias =
        vowels.has(lower) ? 0.9 : isDigit ? -0.75 : isLetter ? 0.35 : 0.1;
      const chaos = (code % 13) / 13;

      const turn = (turnBias * (0.35 + chaos * 0.9) + (r() - 0.5) * 0.4) * curl;
      ang += turn;

      const localStep =
        step *
        (0.75 + chaos * 0.8) *
        (isDigit ? 0.9 : vowels.has(lower) ? 1.05 : 1.0);

      const jx = (r() - 0.5) * jitter;
      const jy = (r() - 0.5) * jitter;

      x += Math.cos(ang) * localStep + jx;
      y += Math.sin(ang) * localStep + jy;

      const dx = x - center.x;
      const dy = y - center.y;
      const pull = 0.0007 + (r() * 0.0008);
      x -= dx * pull * (18 + (code % 21));
      y -= dy * pull * (18 + (code % 21));

      x = clamp(x, 70, 930);
      y = clamp(y, 55, 645);

      if (!penDown) {
        penDown = true;
        pushStroke();
      }

      current.push({ x, y });

      if ((i + 1) % 7 === 0) {
        curl = clamp(curl + (r() - 0.5) * 0.06, 0.12, 0.92);
        jitter = clamp(jitter + (r() - 0.5) * 0.28, 0.2, 4.0);
      }
    }
    pushStroke();

    const layers = [];
    const baseW = 2.2 + r() * 2.0;
    for (let i = 0; i < strokes.length; i++) {
      const pts = strokes[i];
      layers.push({
        d: toSmoothPath(pts),
        w: baseW * (0.9 + r() * 0.7),
        o: 0.55 + r() * 0.35,
      });
    }

    return { seed, layers, knots, strokeCount: strokes.length, text: clean };
  }

  function render(input) {
    const sig = buildSigil(input);
    clearNode(drawG);
    clearNode(marksG);

    const r = mulberry32(sig.seed ^ 0x7f4a7c15);
    for (let i = 0; i < sig.layers.length; i++) {
      const L = sig.layers[i];
      const glow = svgEl("path", {
        d: L.d,
        fill: "none",
        stroke: "url(#g)",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": (L.w * 2.2).toFixed(2),
        opacity: (L.o * 0.18).toFixed(3),
      });
      drawG.appendChild(glow);

      const path = svgEl("path", {
        d: L.d,
        fill: "none",
        stroke: "url(#g)",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": L.w.toFixed(2),
        opacity: L.o.toFixed(3),
      });
      drawG.appendChild(path);
    }

    for (let i = 0; i < sig.knots.length; i++) {
      const k = sig.knots[i];
      const ring = svgEl("circle", {
        cx: k.x.toFixed(2),
        cy: k.y.toFixed(2),
        r: (k.w + 1.6 + r() * 1.8).toFixed(2),
        fill: "none",
        stroke: "rgba(255,255,255,0.18)",
        "stroke-width": (0.9 + r() * 0.9).toFixed(2),
      });
      marksG.appendChild(ring);
    }

    statsEl.textContent = `${sig.strokeCount} strokes`;
    seedEl.textContent = `seed ${sig.seed}`;
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) state.history = parsed.slice(0, MAX_HISTORY);
      else state.history = [];
    } catch {
      state.history = [];
    }
  }

  function saveHistory() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history.slice(0, MAX_HISTORY)));
  }

  function miniSvgFor(text) {
    const sig = buildSigil(text);
    const g = mulberry32(sig.seed ^ 0x11111111);
    const hue = Math.floor(180 + g() * 160);
    const a = 0.70;
    let d = "";
    for (let i = 0; i < Math.min(3, sig.layers.length); i++) d += sig.layers[i].d + " ";
    return `
      <svg viewBox="0 0 1000 700" width="34" height="24" xmlns="http://www.w3.org/2000/svg">
        <rect width="1000" height="700" fill="#070812"/>
        <path d="${d.replace(/"/g, "")}" fill="none" stroke="hsla(${hue},95%,70%,${a})" stroke-width="18" opacity="0.10" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d.replace(/"/g, "")}" fill="none" stroke="hsla(${hue},95%,70%,${a})" stroke-width="7" opacity="0.70" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `.trim();
  }

  function renderHistory() {
    clearNode(historyEl);
    if (!state.history.length) {
      const empty = document.createElement("div");
      empty.className = "help";
      empty.textContent = "Nothing saved yet.";
      historyEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < state.history.length; i++) {
      const item = state.history[i];
      const wrap = document.createElement("div");
      wrap.className = "item";

      const row = document.createElement("div");
      row.className = "itemRow";

      const mini = document.createElement("div");
      mini.className = "mini";
      mini.innerHTML = miniSvgFor(item.text);

      const txt = document.createElement("div");
      txt.className = "itemText";
      txt.textContent = item.text;

      row.appendChild(mini);
      row.appendChild(txt);

      const actions = document.createElement("div");
      actions.className = "itemActions";

      const loadBtn = document.createElement("button");
      loadBtn.className = "linkBtn";
      loadBtn.type = "button";
      loadBtn.textContent = "Load";
      loadBtn.addEventListener("click", async () => {
        textEl.value = item.text;
        render(textEl.value);
        clickSound(hash32(item.text) ^ 0x2222, 1);
        textEl.focus();
      });

      const delBtn = document.createElement("button");
      delBtn.className = "linkBtn danger";
      delBtn.type = "button";
      delBtn.textContent = "Drop";
      delBtn.addEventListener("click", () => {
        state.history.splice(i, 1);
        saveHistory();
        renderHistory();
        clickSound(state.lastSeed ^ 0x3333, 0.8);
      });

      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);

      wrap.appendChild(row);
      wrap.appendChild(actions);
      historyEl.appendChild(wrap);
    }
  }

  function randomLine() {
    const r = mulberry32((Date.now() >>> 0) ^ 0x9e3779b9);
    const a = [
      "hold a small storm, then let it go",
      "count the quiet parts",
      "leave a mark that forgives you",
      "make a knot out of doubt",
      "listen, then draw the aftersound",
      "do not rush the shape",
      "keep the edge soft",
      "borrow a little light",
    ];
    const b = [
      "in the cup",
      "behind the door",
      "under the last sentence",
      "inside the warm wire",
      "near the slow window",
      "where the ink cools",
      "at the hinge",
      "past the first turn",
    ];
    const c = [".", "?", "!", ", then again.", "; now stop.", ": once more."];
    return `${pick(a, r)} ${pick(b, r)}${pick(c, r)}`;
  }

  function boot() {
    loadHistory();
    renderHistory();

    const saved = localStorage.getItem("ut7-8ma-sigilpad-last");
    textEl.value = saved && saved.trim().length ? saved : randomLine();
    render(textEl.value);

    let t = 0;
    textEl.addEventListener("input", () => {
      t++;
      localStorage.setItem("ut7-8ma-sigilpad-last", textEl.value);
      render(textEl.value);
      if (t % 5 === 0) clickSound(state.lastSeed ^ 0x4444, 0.35);
    });

    randomBtn.addEventListener("click", () => {
      textEl.value = randomLine();
      localStorage.setItem("ut7-8ma-sigilpad-last", textEl.value);
      render(textEl.value);
      clickSound(state.lastSeed ^ 0x5555, 1.1);
      textEl.focus();
    });

    saveBtn.addEventListener("click", () => {
      const clean = (textEl.value || "").replace(/\s+/g, " ").trim();
      if (!clean) return;
      state.history = state.history.filter((x) => x.text !== clean);
      state.history.unshift({ text: clean, at: Date.now() });
      state.history = state.history.slice(0, MAX_HISTORY);
      saveHistory();
      renderHistory();
      clickSound(hash32(clean) ^ 0x6666, 1.1);
    });

    clearBtn.addEventListener("click", () => {
      state.history = [];
      saveHistory();
      renderHistory();
      clickSound(state.lastSeed ^ 0x7777, 0.9);
    });

    soundEl.addEventListener("change", async () => {
      state.audio.enabled = !!soundEl.checked;
      if (state.audio.enabled) {
        ensureAudio();
        if (state.audio.ctx && state.audio.ctx.state === "suspended") {
          try {
            await state.audio.ctx.resume();
          } catch {
            // ignore
          }
        }
        clickSound(state.lastSeed ^ 0x8888, 0.8);
      }
      localStorage.setItem("ut7-8ma-sigilpad-sound", state.audio.enabled ? "1" : "0");
    });

    const soundSaved = localStorage.getItem("ut7-8ma-sigilpad-sound") === "1";
    soundEl.checked = soundSaved;
    state.audio.enabled = soundSaved;

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        saveBtn.click();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        textEl.blur();
      }
    });
  }

  boot();
})();
