(() => {
  const NS = "http://www.w3.org/2000/svg";

  const el = {
    layout: document.getElementById("layout"),
    density: document.getElementById("density"),
    shuffle: document.getElementById("shuffle"),
    reset: document.getElementById("reset"),
    preset: document.getElementById("preset"),
    src: document.getElementById("src"),
    metrics: document.getElementById("metrics"),
    stage: document.getElementById("stage"),
    viz: document.getElementById("viz"),
    status: document.getElementById("status"),
  };

  const STORAGE_KEY = "idz-fmt:v1";

  const palettes = [
    ["#f6586e", "#3da6d6", "#9969e2", "#f2a236", "#2aa87e"],
    ["#ff6b6b", "#4d96ff", "#6bcb77", "#ffd93d", "#845ec2"],
    ["#ff8fab", "#6c5ce7", "#00b894", "#fdcb6e", "#0984e3"],
  ];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function nowMs() {
    return performance.now();
  }

  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return null;
      return s;
    } catch {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          text: state.text,
          layout: state.layout,
          density: state.density,
          paletteIndex: state.paletteIndex,
          seed: state.seed,
          camera: state.camera,
        }),
      );
    } catch {
      // ignore
    }
  }

  function defaultText() {
    return [
      "{",
      "  idz: fmt,",
      "  idea: [structure, drift, small sound],",
      "  rules: (wrap | columns | river),",
      "  note: \"move the field, do not chase the line\"",
      "}",
      "",
      "alpha beta gamma delta epsilon zeta eta theta",
      "one(two(three(four)))",
      "x -> y, y -> z, x -> z",
    ].join("\n");
  }

  const state = {
    text: defaultText(),
    layout: "wrap",
    density: 1.0,
    paletteIndex: 0,
    seed: Math.floor(Math.random() * 1e9),
    camera: { x: 0, y: 0, zoom: 1 },
  };

  const loaded = loadState();
  if (loaded) {
    if (typeof loaded.text === "string") state.text = loaded.text;
    if (typeof loaded.layout === "string") state.layout = loaded.layout;
    if (typeof loaded.density === "number") state.density = loaded.density;
    if (typeof loaded.paletteIndex === "number") state.paletteIndex = loaded.paletteIndex;
    if (typeof loaded.seed === "number") state.seed = loaded.seed;
    if (loaded.camera && typeof loaded.camera === "object") {
      const cx = Number(loaded.camera.x);
      const cy = Number(loaded.camera.y);
      const cz = Number(loaded.camera.zoom);
      if (Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(cz)) {
        state.camera = { x: cx, y: cy, zoom: clamp(cz, 0.4, 6) };
      }
    }
  }

  el.layout.value = state.layout;
  el.density.value = String(state.density);
  el.src.value = state.text;

  let audio = null;
  let lastHoverKey = "";
  let lastInputToneAt = 0;

  function ensureAudio() {
    if (audio) return audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.05;
      master.connect(ctx.destination);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1600;
      filter.Q.value = 0.6;
      filter.connect(master);
      audio = { ctx, master, filter };
      return audio;
    } catch {
      return null;
    }
  }

  function blip(freq, dur = 0.06, shape = "sine") {
    const a = ensureAudio();
    if (!a) return;
    if (a.ctx.state === "suspended") a.ctx.resume().catch(() => {});

    const t0 = a.ctx.currentTime;
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(a.filter);

    const o = a.ctx.createOscillator();
    o.type = shape;
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(freq * 1.018, t0 + dur);
    o.connect(g);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function tokenFreq(token, kind) {
    const h = hash32(`${kind}:${token}:${state.seed}`);
    const base = 140 + (h % 520);
    const wob = ((h >>> 8) % 100) / 100;
    return base * (1 + (wob - 0.5) * 0.04);
  }

  function tokenize(text) {
    const t = text.replace(/\r\n/g, "\n");
    const re = /(\s+|[()[\]{}]|[,.;:!?]|->|=>|==|!=|<=|>=|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[^\s()[\]{}.,;:!?]+)/g;
    const out = [];
    const m = t.match(re) || [];
    for (const raw of m) {
      if (/^\s+$/.test(raw)) {
        out.push({ raw, kind: "space" });
        continue;
      }
      if (/^[({[]$/.test(raw)) out.push({ raw, kind: "open" });
      else if (/^[)\]}]$/.test(raw)) out.push({ raw, kind: "close" });
      else if (/^[,.;:!?]$/.test(raw)) out.push({ raw, kind: "punct" });
      else if (/^".*"$|^'.*'$/.test(raw)) out.push({ raw, kind: "quote" });
      else if (/^(->|=>|==|!=|<=|>=)$/.test(raw)) out.push({ raw, kind: "op" });
      else out.push({ raw, kind: "word" });
    }
    return out;
  }

  function pickColor(kind, depth, idx) {
    const p = palettes[state.paletteIndex % palettes.length];
    const base = p[idx % p.length];
    const h = (hash32(`${kind}:${depth}:${idx}:${state.seed}`) % 360 + 360) % 360;
    if (kind === "punct") return hsl(h, 82, 58, 0.34);
    if (kind === "open" || kind === "close") return hsl((h + 40) % 360, 74, 56, 0.40);
    if (kind === "quote") return hsl((h + 320) % 360, 76, 58, 0.36);
    if (kind === "op") return hsl((h + 200) % 360, 72, 55, 0.36);
    if (kind === "boundary") return hsl((h + 120) % 360, 62, 55, 0.18);
    return `${base}88`;
  }

  function svgEl(name, attrs = {}) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  }

  function clearSvg() {
    while (el.viz.firstChild) el.viz.removeChild(el.viz.firstChild);
  }

  function stageSize() {
    const r = el.stage.getBoundingClientRect();
    const w = Math.max(320, Math.floor(r.width));
    const h = Math.max(320, Math.floor(r.height));
    return { w, h };
  }

  function computeLayout(tokens, W, H, density, mode) {
    const pad = 36;
    const gutter = 12;
    const lineH = 28 / density;
    const minW = 12 / density;
    const charW = 7.2 / density;

    let depth = 0;
    const items = [];
    let lines = 1;

    const contentW = W - pad * 2;
    const colCount = mode === "columns" ? 3 : 1;
    const colW = mode === "columns" ? (contentW - gutter * (colCount - 1)) / colCount : contentW;

    let col = 0;
    let x = pad;
    let y = pad;

    function newLine(forceColAdvance = false) {
      x = pad + col * (colW + gutter);
      y += lineH;
      lines += 1;
      if (mode === "columns" && (forceColAdvance || y + lineH > H - pad)) {
        col = (col + 1) % colCount;
        y = pad;
        x = pad + col * (colW + gutter);
      }
    }

    function bumpBoundary(kind, strength = 1) {
      const w = colW - (x - (pad + col * (colW + gutter)));
      if (w < 8) return;
      items.push({
        kind: "boundary",
        label: kind,
        depth,
        x,
        y: y + lineH * 0.22,
        w,
        h: Math.max(6, lineH * 0.52) * strength,
      });
    }

    let riverPhase = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.kind === "space") {
        if (t.raw.includes("\n")) {
          bumpBoundary("linebreak", 1);
          newLine(true);
        }
        continue;
      }

      if (t.kind === "close") depth = Math.max(0, depth - 1);

      const indent = clamp(depth, 0, 12) * (10 / density);
      const tokW = Math.max(minW, 10 / density + t.raw.length * charW);
      const tokH = Math.max(12 / density, lineH * 0.72);
      const wrapLimit = pad + col * (colW + gutter) + colW;

      if (mode !== "river") {
        if (x + tokW + indent > wrapLimit && x > pad + col * (colW + gutter)) {
          bumpBoundary("wrap", 0.7);
          newLine();
        }
      }

      let px = x + indent;
      let py = y;

      if (mode === "river") {
        const cx = (W - pad * 2) * 0.5 + pad;
        const amp = Math.min(110, W * 0.12) * (0.8 + 0.2 / density);
        const drift = Math.sin(riverPhase * 0.92) * amp;
        px = clamp(cx + drift - tokW / 2, pad, W - pad - tokW);
        py = y + Math.sin(riverPhase * 0.36) * (lineH * 0.24);
        riverPhase += 0.35 + clamp(t.raw.length / 24, 0.06, 0.28);
      }

      items.push({
        kind: t.kind,
        label: t.raw,
        depth,
        x: px,
        y: py,
        w: tokW,
        h: tokH,
      });

      if (mode === "river") {
        y += lineH * 0.86;
      } else {
        x += tokW + 8 / density;
      }

      if (t.kind === "open") depth += 1;
    }

    const bounds = items.reduce(
      (b, it) => {
        b.minX = Math.min(b.minX, it.x);
        b.minY = Math.min(b.minY, it.y);
        b.maxX = Math.max(b.maxX, it.x + it.w);
        b.maxY = Math.max(b.maxY, it.y + it.h);
        return b;
      },
      { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    );

    if (!Number.isFinite(bounds.minX)) {
      return { items: [], lines: 0, maxDepth: 0, bounds: { minX: 0, minY: 0, maxX: W, maxY: H } };
    }

    const maxDepth = items.reduce((m, it) => Math.max(m, it.depth), 0);
    return { items, lines, maxDepth, bounds };
  }

  function cameraView(W, H) {
    const z = clamp(state.camera.zoom, 0.4, 6);
    return { x: state.camera.x, y: state.camera.y, w: W / z, h: H / z };
  }

  function setViewBox(v) {
    el.viz.setAttribute("viewBox", `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`);
  }

  function fitTo(bounds, W, H) {
    const pad = 36;
    const bw = Math.max(1, bounds.maxX - bounds.minX + pad * 2);
    const bh = Math.max(1, bounds.maxY - bounds.minY + pad * 2);
    const zx = W / bw;
    const zy = H / bh;
    const z = clamp(Math.min(zx, zy), 0.55, 2.4);
    state.camera.zoom = z;
    const vw = W / z;
    const vh = H / z;
    state.camera.x = bounds.minX - pad + (bw - vw) * 0.5;
    state.camera.y = bounds.minY - pad + (bh - vh) * 0.5;
  }

  function render() {
    const { w: stageW, h: stageH } = stageSize();
    const W = clamp(stageW, 720, 1400);
    const H = clamp(stageH, 440, 980);
    el.viz.setAttribute("preserveAspectRatio", "xMidYMid meet");
    el.viz.setAttribute("width", "100%");
    el.viz.setAttribute("height", "100%");

    const tokens = tokenize(state.text);
    const density = clamp(state.density, 0.6, 1.6);
    const mode = state.layout;
    const { items, lines, maxDepth, bounds } = computeLayout(tokens, W, H, density, mode);

    clearSvg();

    const defs = svgEl("defs");
    const filter = svgEl("filter", { id: "paper", x: "-20%", y: "-20%", width: "140%", height: "140%" });
    const turb = svgEl("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: "0.9",
      numOctaves: "2",
      seed: String((state.seed % 997) + 1),
      result: "n",
    });
    const cm = svgEl("feColorMatrix", {
      type: "matrix",
      values:
        "0.8 0 0 0 0  0 0.78 0 0 0  0 0 0.76 0 0  0 0 0 0.12 0",
      result: "t",
    });
    const blend = svgEl("feBlend", { mode: "multiply", in: "SourceGraphic", in2: "t" });
    filter.appendChild(turb);
    filter.appendChild(cm);
    filter.appendChild(blend);
    defs.appendChild(filter);
    el.viz.appendChild(defs);

    const bg = svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(255,255,255,0.08)" });
    el.viz.appendChild(bg);

    const grain = svgEl("rect", {
      x: 0,
      y: 0,
      width: W,
      height: H,
      fill: "rgba(255,255,255,0.12)",
      filter: "url(#paper)",
      opacity: "0.55",
    });
    el.viz.appendChild(grain);

    const root = svgEl("g");
    el.viz.appendChild(root);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const g = svgEl("g");
      g.classList.add("tok");
      const delay = ((hash32(`${it.label}:${i}:${state.seed}`) % 900) / 900) * -8;
      g.style.setProperty("--d", `${delay.toFixed(2)}s`);

      const r = Math.max(7, 12 - it.depth * 0.4);
      const fill = pickColor(it.kind, it.depth, i);
      const stroke = it.kind === "boundary" ? "rgba(30,29,26,0.10)" : "rgba(30,29,26,0.14)";

      const rect = svgEl("rect", {
        x: it.x.toFixed(2),
        y: it.y.toFixed(2),
        width: Math.max(1, it.w).toFixed(2),
        height: Math.max(1, it.h).toFixed(2),
        rx: String(r),
        ry: String(r),
        fill,
        stroke,
        "stroke-width": it.kind === "boundary" ? "1" : "1.25",
      });
      g.appendChild(rect);

      const showText = it.kind !== "boundary" && it.w > 44;
      if (showText) {
        const label = it.label.length > 18 ? `${it.label.slice(0, 18)}…` : it.label;
        const tx = it.x + 10;
        const ty = it.y + it.h * 0.68;
        const t = svgEl("text", {
          x: tx.toFixed(2),
          y: ty.toFixed(2),
          fill: "rgba(30,29,26,0.74)",
          "font-size": String(clamp(12 / density, 10, 13.5)),
          "font-family":
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        });
        t.textContent = label;
        g.appendChild(t);
      }

      const freq = tokenFreq(it.label, it.kind);
      g.dataset.f = String(freq);
      g.dataset.k = `${it.kind}:${it.label}:${i}`;
      root.appendChild(g);
    }

    const view = cameraView(W, H);
    setViewBox(view);

    el.metrics.textContent = `${items.filter((x) => x.kind !== "boundary").length} blocks, ${lines} lines, depth ${maxDepth}`;
    el.status.textContent = `view ${Math.round(state.camera.zoom * 100)}%`;

    saveState(state);

    return { W, H, bounds, itemsCount: items.length };
  }

  let lastRender = null;
  function rerender() {
    lastRender = render();
  }

  function resetCamera() {
    if (!lastRender) lastRender = render();
    fitTo(lastRender.bounds, lastRender.W, lastRender.H);
    setViewBox(cameraView(lastRender.W, lastRender.H));
    el.status.textContent = `view ${Math.round(state.camera.zoom * 100)}%`;
    saveState(state);
  }

  function shufflePalette() {
    state.paletteIndex = (state.paletteIndex + 1) % palettes.length;
    state.seed = (state.seed + 1 + Math.floor(Math.random() * 9973)) >>> 0;
    rerender();
  }

  el.layout.addEventListener("change", () => {
    state.layout = el.layout.value;
    rerender();
  });

  el.density.addEventListener("input", () => {
    state.density = Number(el.density.value);
    rerender();
  });

  el.shuffle.addEventListener("click", () => {
    ensureAudio();
    blip(240, 0.07, "triangle");
    shufflePalette();
  });

  el.reset.addEventListener("click", () => {
    state.text = defaultText();
    el.src.value = state.text;
    state.layout = "wrap";
    el.layout.value = state.layout;
    state.density = 1.0;
    el.density.value = String(state.density);
    state.paletteIndex = 0;
    state.seed = (Math.floor(Math.random() * 1e9) + 1) >>> 0;
    state.camera = { x: 0, y: 0, zoom: 1 };
    rerender();
    resetCamera();
  });

  el.preset.addEventListener("click", () => {
    const txt = [
      "map(x) {",
      "  let y = fold(x, (a, b) => a + b);",
      "  if (y > 9) { y = y % 9; }",
      "  return [x, y, x -> y];",
      "}",
      "",
      "fmt: keep the pauses, keep the turns",
    ].join("\n");
    state.text = txt;
    el.src.value = state.text;
    ensureAudio();
    blip(196, 0.06, "sine");
    rerender();
    resetCamera();
  });

  el.src.addEventListener("input", () => {
    state.text = el.src.value;
    rerender();

    const t = nowMs();
    if (t - lastInputToneAt > 120) {
      lastInputToneAt = t;
      ensureAudio();
      blip(180 + (hash32(state.text.slice(-12)) % 220), 0.035, "sine");
    }
  });

  function findTokNodeFromEvent(e) {
    const t = e.target;
    if (!(t instanceof Element)) return null;
    const g = t.closest("g.tok");
    return g instanceof SVGGElement ? g : null;
  }

  el.viz.addEventListener("pointermove", (e) => {
    const g = findTokNodeFromEvent(e);
    if (!g) return;
    const k = g.dataset.k || "";
    if (k === lastHoverKey) return;
    lastHoverKey = k;

    const prev = el.viz.querySelector("g.tok.is-hover");
    if (prev) prev.classList.remove("is-hover");
    g.classList.add("is-hover");

    const label = (g.dataset.k || "").split(":").slice(1, -1).join(":");
    el.status.textContent = label ? `${label}` : `view ${Math.round(state.camera.zoom * 100)}%`;

    const f = Number(g.dataset.f);
    if (Number.isFinite(f)) {
      ensureAudio();
      blip(f, 0.045, "sine");
    }
  });

  el.viz.addEventListener("pointerleave", () => {
    lastHoverKey = "";
    const prev = el.viz.querySelector("g.tok.is-hover");
    if (prev) prev.classList.remove("is-hover");
    el.status.textContent = `view ${Math.round(state.camera.zoom * 100)}%`;
  });

  let dragging = false;
  let dragStart = null;

  el.stage.addEventListener("pointerdown", (e) => {
    dragging = true;
    el.stage.setPointerCapture(e.pointerId);
    const { w: stageW, h: stageH } = stageSize();
    const W = clamp(stageW, 720, 1400);
    const H = clamp(stageH, 440, 980);
    const view = cameraView(W, H);
    dragStart = {
      px: e.clientX,
      py: e.clientY,
      x: state.camera.x,
      y: state.camera.y,
      viewW: view.w,
      viewH: view.h,
      stageW,
      stageH,
      W,
      H,
    };
  });

  el.stage.addEventListener("pointermove", (e) => {
    if (!dragging || !dragStart) return;
    const dx = e.clientX - dragStart.px;
    const dy = e.clientY - dragStart.py;
    const sx = dx / Math.max(1, dragStart.stageW);
    const sy = dy / Math.max(1, dragStart.stageH);
    state.camera.x = dragStart.x - sx * dragStart.viewW;
    state.camera.y = dragStart.y - sy * dragStart.viewH;
    setViewBox(cameraView(dragStart.W, dragStart.H));
    el.status.textContent = `view ${Math.round(state.camera.zoom * 100)}%`;
    saveState(state);
  });

  function endDrag() {
    dragging = false;
    dragStart = null;
  }
  el.stage.addEventListener("pointerup", endDrag);
  el.stage.addEventListener("pointercancel", endDrag);

  el.stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const { w: stageW, h: stageH } = stageSize();
      const W = clamp(stageW, 720, 1400);
      const H = clamp(stageH, 440, 980);

      const rect = el.stage.getBoundingClientRect();
      const mx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const my = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

      const view0 = cameraView(W, H);
      const vx = view0.x + mx * view0.w;
      const vy = view0.y + my * view0.h;

      const delta = clamp(e.deltaY, -240, 240);
      const z0 = state.camera.zoom;
      const z1 = clamp(z0 * (delta > 0 ? 0.92 : 1.08), 0.4, 6);
      state.camera.zoom = z1;

      const view1 = cameraView(W, H);
      state.camera.x = vx - mx * view1.w;
      state.camera.y = vy - my * view1.h;

      setViewBox(view1);
      el.status.textContent = `view ${Math.round(state.camera.zoom * 100)}%`;
      saveState(state);
    },
    { passive: false },
  );

  window.addEventListener("resize", () => {
    rerender();
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "0") {
      e.preventDefault();
      resetCamera();
    }
  });

  rerender();
  resetCamera();
})();
