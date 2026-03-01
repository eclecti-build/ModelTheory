(() => {
  const $ = (id) => document.getElementById(id);

  const elFormula = $("formula");
  const elBtnSearch = $("btnSearch");
  const elBtnStop = $("btnStop");
  const elMaxN = $("maxN");
  const elMaxNValue = $("maxNValue");
  const elLimit = $("limit");
  const elSeed = $("seed");
  const elMode = $("mode");
  const elStatusLine = $("statusLine");
  const elStatusSub = $("statusSub");
  const elResultsMeta = $("resultsMeta");
  const elResultsList = $("resultsList");
  const elVizSub = $("vizSub");
  const elVizOverlay = $("vizOverlay");
  const elChipP = $("chipP");
  const elChipR = $("chipR");
  const elBtnShuffleLayout = $("btnShuffleLayout");

  const elBtnExamples = $("btnExamples");
  const elDlgExamples = $("dlgExamples");
  const elBtnHelp = $("btnHelp");
  const elDlgHelp = $("dlgHelp");

  const canvas = $("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  let worker = null;
  let searching = false;
  let results = [];
  let selectedIdx = -1;
  let layout = null;
  let layoutSeed = 0;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0);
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

  function setStatus(line, sub = "", tone = "") {
    elStatusLine.textContent = line;
    elStatusSub.textContent = sub;
    elStatusSub.classList.remove("bad", "warn");
    if (tone) elStatusSub.classList.add(tone);
  }

  function setSearching(on) {
    searching = on;
    elBtnSearch.disabled = on;
    elBtnStop.disabled = !on;
    elFormula.disabled = on;
    elMaxN.disabled = on;
    elLimit.disabled = on;
    elSeed.disabled = on;
    elMode.disabled = on;
  }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => onWorkerMessage(ev.data);
    worker.onerror = (err) => {
      setStatus("Worker error.", String(err?.message || err), "bad");
      setSearching(false);
    };
    return worker;
  }

  function stopSearch() {
    if (!worker) return;
    worker.postMessage({ type: "stop" });
    setStatus("Stopping…", "Finishing current batch.");
  }

  function clearResults() {
    results = [];
    selectedIdx = -1;
    elResultsList.textContent = "";
    elResultsMeta.textContent = "0";
    elVizOverlay.classList.remove("hidden");
    elVizSub.textContent = "n = 0";
    elChipP.textContent = "P: \u2205";
    elChipR.textContent = "R: \u2205";
    elBtnShuffleLayout.disabled = true;
    layout = null;
    draw();
  }

  function formatBits(n, mask) {
    const bits = [];
    for (let i = 0; i < n; i++) {
      if ((mask >>> i) & 1) bits.push(i);
    }
    return bits.length ? `{${bits.join(",")}}` : "\u2205";
  }

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function popcountBigInt(bi) {
    let x = bi;
    let c = 0;
    while (x) {
      x &= (x - 1n);
      c++;
    }
    return c;
  }

  function buildLayout(n, seed) {
    const rand = mulberry32(seed);
    const cx = 0.5;
    const cy = 0.5;
    const baseR = 0.34 + rand() * 0.04;
    const jitter = 0.025 + rand() * 0.02;
    const rot = rand() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const r = baseR + (rand() - 0.5) * jitter;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      pts.push({ x, y });
    }
    return { n, seed, pts };
  }

  function rBit(rMask, idx) {
    return ((rMask >> BigInt(idx)) & 1n) === 1n;
  }

  function drawModelToContext(g, w, h, model, lay, t, opts = {}) {
    const n = model.n;
    const pMask = model.pMask >>> 0;
    const rMask = BigInt(model.rMask);

    g.clearRect(0, 0, w, h);
    g.fillStyle = "#080b12";
    g.fillRect(0, 0, w, h);

    const pad = Math.min(w, h) * 0.08;
    const sx = (x) => pad + x * (w - pad * 2);
    const sy = (y) => pad + y * (h - pad * 2);

    const pulse = 0.5 + 0.5 * Math.sin(t * 0.001);
    const edgeAlpha = opts.edgeAlpha ?? (0.30 + 0.10 * pulse);
    const edgeGlow = opts.edgeGlow ?? (0.18 + 0.08 * pulse);

    function nodeColor(i) {
      const inP = ((pMask >>> i) & 1) === 1;
      return inP ? "rgba(130,243,208,0.98)" : "rgba(139,183,255,0.92)";
    }

    const edges = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const idx = i * n + j;
        if (rBit(rMask, idx)) edges.push([i, j]);
      }
    }

    g.lineCap = "round";
    g.lineJoin = "round";

    if (edges.length) {
      g.save();
      g.strokeStyle = `rgba(255,255,255,${edgeAlpha})`;
      g.lineWidth = Math.max(1, Math.min(2.2, Math.min(w, h) * 0.0026));
      for (const [i, j] of edges) {
        const a = lay.pts[i];
        const b = lay.pts[j];
        const x1 = sx(a.x), y1 = sy(a.y);
        const x2 = sx(b.x), y2 = sy(b.y);

        if (i === j) {
          const rr = Math.min(w, h) * 0.03;
          g.beginPath();
          g.arc(x1 + rr * 0.35, y1 - rr * 0.35, rr, 0, Math.PI * 2);
          g.stroke();
          continue;
        }

        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const bend = Math.min(w, h) * 0.06;
        const k = (i * 92821 + j * 68917 + lay.seed) % 1000;
        const s = ((k / 999) - 0.5) * 2;
        const cxp = mx + nx * bend * 0.35 * s;
        const cyp = my + ny * bend * 0.35 * s;

        g.beginPath();
        g.moveTo(x1, y1);
        g.quadraticCurveTo(cxp, cyp, x2, y2);
        g.stroke();

        const tt = 0.86;
        const ax = (1 - tt) * (1 - tt) * x1 + 2 * (1 - tt) * tt * cxp + tt * tt * x2;
        const ay = (1 - tt) * (1 - tt) * y1 + 2 * (1 - tt) * tt * cyp + tt * tt * y2;
        const vx = x2 - cxp;
        const vy = y2 - cyp;
        const vlen = Math.hypot(vx, vy) || 1;
        const ux = vx / vlen;
        const uy = vy / vlen;
        const ah = Math.min(w, h) * 0.012;
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(ax - ux * ah - uy * ah * 0.65, ay - uy * ah + ux * ah * 0.65);
        g.lineTo(ax - ux * ah + uy * ah * 0.65, ay - uy * ah - ux * ah * 0.65);
        g.closePath();
        g.fillStyle = `rgba(255,255,255,${edgeGlow})`;
        g.fill();
      }
      g.restore();
    }

    const nodeR = Math.min(w, h) * 0.035;
    for (let i = 0; i < n; i++) {
      const p = lay.pts[i];
      const x = sx(p.x), y = sy(p.y);
      const inP = ((pMask >>> i) & 1) === 1;
      const halo = inP ? `rgba(130,243,208,0.18)` : `rgba(139,183,255,0.14)`;
      g.beginPath();
      g.arc(x, y, nodeR * 1.35, 0, Math.PI * 2);
      g.fillStyle = halo;
      g.fill();

      g.beginPath();
      g.arc(x, y, nodeR, 0, Math.PI * 2);
      g.fillStyle = nodeColor(i);
      g.fill();

      g.beginPath();
      g.arc(x, y, nodeR, 0, Math.PI * 2);
      g.strokeStyle = "rgba(0,0,0,0.55)";
      g.lineWidth = Math.max(1, Math.min(2, nodeR * 0.16));
      g.stroke();

      g.fillStyle = "rgba(0,0,0,0.72)";
      g.font = `${Math.max(12, Math.round(nodeR * 0.75))}px ${getComputedStyle(document.body).fontFamily}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(i), x, y + 0.5);
    }

    if (opts.label) {
      g.fillStyle = "rgba(255,255,255,0.70)";
      g.font = `12px ${getComputedStyle(document.body).fontFamily}`;
      g.textAlign = "left";
      g.textBaseline = "top";
      g.fillText(opts.label, 10, 10);
    }
  }

  function makeCard(model, idx) {
    const card = document.createElement("div");
    card.className = "card";
    card.setAttribute("role", "listitem");
    card.tabIndex = 0;
    card.setAttribute("aria-selected", "false");

    const thumb = document.createElement("canvas");
    thumb.className = "thumb";
    thumb.width = 124;
    thumb.height = 92;

    const txt = document.createElement("div");
    txt.className = "card-text";

    const title = document.createElement("div");
    title.className = "card-title mono";
    title.textContent = `n=${model.n}  P=${model.pCount}  R=${model.rCount}`;

    const sub = document.createElement("div");
    sub.className = "card-sub mono";
    sub.textContent = `P=${formatBits(model.n, model.pMask)}  R=${model.rCount} edges`;

    txt.appendChild(title);
    txt.appendChild(sub);
    card.appendChild(thumb);
    card.appendChild(txt);

    const lay = buildLayout(model.n, (fnv1a32(String(model.rMask)) ^ model.pMask ^ model.n) >>> 0);
    drawModelToContext(thumb.getContext("2d", { alpha: false }), thumb.width, thumb.height, model, lay, 0, {
      edgeAlpha: 0.22,
      edgeGlow: 0.12,
    });

    const choose = () => selectResult(idx);
    card.addEventListener("click", choose);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choose();
      }
    });
    return card;
  }

  function selectResult(idx) {
    selectedIdx = idx;
    for (let i = 0; i < elResultsList.children.length; i++) {
      const c = elResultsList.children[i];
      c.setAttribute("aria-selected", i === idx ? "true" : "false");
    }
    const model = results[idx];
    elVizOverlay.classList.add("hidden");
    elVizSub.textContent = `n = ${model.n}`;
    elChipP.textContent = `P: ${formatBits(model.n, model.pMask)} (${model.pCount})`;
    elChipR.textContent = `R: ${model.rCount} edges`;
    layoutSeed = fnv1a32(`${model.n}|${model.pMask}|${model.rMask}`);
    layout = buildLayout(model.n, layoutSeed);
    elBtnShuffleLayout.disabled = false;
    draw();
  }

  function onWorkerMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "progress") {
      const { phase, n, checked, total, found } = msg;
      const pct = total ? Math.floor((checked / total) * 100) : 0;
      setStatus(
        "Searching…",
        `${phase}  n=${n}  checked=${checked.toLocaleString()}  found=${found}  ${total ? pct + "%" : ""}`
      );
      return;
    }
    if (msg.type === "result") {
      const model = msg.model;
      results.push(model);
      elResultsMeta.textContent = String(results.length);
      elResultsList.appendChild(makeCard(model, results.length - 1));
      if (selectedIdx === -1) selectResult(0);
      return;
    }
    if (msg.type === "done") {
      setSearching(false);
      setStatus("Done.", msg.summary || "");
      return;
    }
    if (msg.type === "stopped") {
      setSearching(false);
      setStatus("Stopped.", msg.summary || "");
      return;
    }
    if (msg.type === "error") {
      setSearching(false);
      setStatus("Could not start.", msg.message || "Error.", "bad");
      return;
    }
  }

  function startSearch() {
    clearResults();

    const sentence = String(elFormula.value || "").trim();
    const maxN = clamp(parseInt(elMaxN.value, 10) || 4, 1, 4);
    const limit = clamp(parseInt(elLimit.value, 10) || 30, 1, 200);
    const mode = String(elMode.value || "exhaustive");

    const seedText = String(elSeed.value || "").trim();
    const seed = seedText ? fnv1a32(seedText) : fnv1a32(`${Date.now()}|${Math.random()}`);

    if (!sentence) {
      setStatus("Idle.", "Type a sentence first.", "warn");
      return;
    }

    setSearching(true);
    setStatus("Starting…", "Parsing sentence.");
    ensureWorker().postMessage({
      type: "start",
      sentence,
      maxN,
      limit,
      mode,
      seed,
    });
  }

  function resizeCanvasToCSS() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = Math.max(2, Math.floor(r.width * dpr));
    const h = Math.max(2, Math.floor(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  let raf = 0;
  function draw(ts = 0) {
    resizeCanvasToCSS();
    const w = canvas.width;
    const h = canvas.height;
    if (selectedIdx < 0 || !results[selectedIdx] || !layout) {
      ctx.fillStyle = "#080b12";
      ctx.fillRect(0, 0, w, h);
    } else {
      const model = results[selectedIdx];
      drawModelToContext(ctx, w, h, model, layout, ts);
    }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  }

  function wireDialogs() {
    elBtnExamples.addEventListener("click", () => {
      if (typeof elDlgExamples.showModal === "function") elDlgExamples.showModal();
    });
    elBtnHelp.addEventListener("click", () => {
      if (typeof elDlgHelp.showModal === "function") elDlgHelp.showModal();
    });

    elDlgExamples.addEventListener("click", (e) => {
      const ex = e.target.closest(".example");
      if (!ex) return;
      const txt = ex.getAttribute("data-example");
      if (txt) elFormula.value = txt;
      elDlgExamples.close();
      elFormula.focus();
    });
  }

  function wireControls() {
    elBtnSearch.addEventListener("click", startSearch);
    elBtnStop.addEventListener("click", stopSearch);
    elMaxN.addEventListener("input", () => {
      elMaxNValue.textContent = String(elMaxN.value);
    });
    elBtnShuffleLayout.addEventListener("click", () => {
      if (selectedIdx < 0) return;
      layoutSeed = (layoutSeed + 0x9e3779b9) >>> 0;
      const model = results[selectedIdx];
      layout = buildLayout(model.n, layoutSeed);
    });

    elFormula.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "enter") {
        if (!searching) startSearch();
      }
    });
  }

  function init() {
    elMaxNValue.textContent = String(elMaxN.value);
    setStatus("Idle.", "Write a sentence, then search.");
    wireControls();
    wireDialogs();
    draw(0);
  }

  init();
})();
