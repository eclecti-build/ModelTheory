(() => {
  const $ = (id) => document.getElementById(id);

  const nEl = $("n");
  const effortEl = $("effort");
  const nOut = $("nOut");
  const effortOut = $("effortOut");
  const presetEl = $("preset");
  const searchBtn = $("searchBtn");
  const stopBtn = $("stopBtn");
  const shuffleBtn = $("shuffleBtn");
  const sentenceList = $("sentenceList");
  const sentMeta = $("sentMeta");

  const statusDot = $("statusDot");
  const statusText = $("statusText");
  const barFill = $("barFill");
  const progressText = $("progressText");
  const metaText = $("metaText");

  const witnessMeta = $("witnessMeta");
  const showMatrix = $("showMatrix");
  const showGraph = $("showGraph");
  const showProof = $("showProof");
  const graphCard = $("graphCard");
  const matrixCard = $("matrixCard");
  const proofCard = $("proofCard");

  const graphCanvas = $("graph");
  const matrixCanvas = $("matrix");
  const proofEl = $("proof");

  const SENTENCES = [
    {
      id: "triangleFree",
      name: "No triangles",
      fo: "∀x∀y∀z ((Rxy ∧ Ryz ∧ Rzx) → false)",
      desc: "There is no 3 cycle. This is first order.",
    },
    {
      id: "noIsolated",
      name: "No isolated points",
      fo: "∀x ∃y Rxy",
      desc: "Every point touches the relation at least once. This is first order.",
    },
    {
      id: "hasIsolated",
      name: "There exists an isolated point",
      fo: "∃x ∀y ¬Rxy",
      desc: "At least one point has no neighbors. This is first order.",
    },
    {
      id: "dominating",
      name: "A dominating point exists",
      fo: "∃x ∀y (y ≠ x → Rxy)",
      desc: "One point is connected to every other point. This is first order.",
    },
    {
      id: "exactlyOneDominating",
      name: "Exactly one dominating point",
      fo: "∃!x ∀y (y ≠ x → Rxy)",
      desc: "Uniqueness uses counting notation. In pure first order it takes more work.",
      tag: "counting",
    },
    {
      id: "k4Free",
      name: "No 4 clique",
      fo: "¬∃a∃b∃c∃d (all distinct and all pairs related)",
      desc: "Forbids a 4 clique. This is first order.",
    },
    {
      id: "has4Cycle",
      name: "A 4 cycle exists",
      fo: "∃a∃b∃c∃d (R(a,b) ∧ R(b,c) ∧ R(c,d) ∧ R(d,a) ∧ all distinct)",
      desc: "Looks for a length 4 cycle. Chords are allowed.",
    },
    {
      id: "matching",
      name: "Perfect matching",
      fo: "∀x ∃!y Rxy",
      desc: "Every point has exactly one neighbor. Needs even size.",
      tag: "counting",
    },
    {
      id: "everyEdgeInTriangle",
      name: "Every edge sits in a triangle",
      fo: "∀x∀y (Rxy → ∃z (Rxz ∧ Rzy))",
      desc: "Edges are not lonely. This is first order.",
    },
    {
      id: "twoStep",
      name: "Two step cover",
      fo: "∀x∀z ∃y (Rxy ∧ Ryz)",
      desc: "Any two points share a neighbor. This is first order.",
    },
  ];

  const STATE = {
    token: 1,
    worker: null,
    lastModel: null,
    layoutSeed: 1,
  };

  function setStatus(kind, text) {
    statusText.textContent = text;
    statusDot.className = `dot ${kind || ""}`.trim();
  }

  function setProgress(checked, total) {
    const pct = total ? Math.min(100, Math.floor((checked / total) * 100)) : 0;
    progressText.textContent = `${pct}%`;
    barFill.style.width = `${pct}%`;
    metaText.textContent = total ? `${checked.toLocaleString()} / ${total.toLocaleString()}` : "";
  }

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function rand32(seed) {
    let x = seed | 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return x >>> 0;
    };
  }

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rnd() % (i + 1);
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function currentConstraints() {
    const ids = [];
    const boxes = sentenceList.querySelectorAll("input[type=checkbox][data-id]");
    boxes.forEach((b) => {
      if (b.checked) ids.push(b.dataset.id);
    });
    return ids;
  }

  function applyPreset(name) {
    const set = new Set();
    if (name === "triangleFree") {
      set.add("triangleFree");
      set.add("noIsolated");
    } else if (name === "everyEdgeInTriangle") {
      set.add("everyEdgeInTriangle");
      set.add("noIsolated");
    } else if (name === "oneKing") {
      set.add("exactlyOneDominating");
      set.add("noIsolated");
      set.add("k4Free");
    } else if (name === "matching") {
      set.add("matching");
    } else if (name === "twoStep") {
      set.add("twoStep");
      set.add("noIsolated");
    }

    const boxes = sentenceList.querySelectorAll("input[type=checkbox][data-id]");
    boxes.forEach((b) => (b.checked = set.has(b.dataset.id)));
    updateSentenceMeta();
  }

  function updateSentenceMeta() {
    const ids = currentConstraints();
    sentMeta.textContent = `${ids.length} selected`;
  }

  function buildSentenceUI() {
    sentenceList.innerHTML = "";
    for (const s of SENTENCES) {
      const row = document.createElement("div");
      row.className = "sent";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.dataset.id = s.id;
      box.addEventListener("change", updateSentenceMeta);

      const body = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = s.name;

      if (s.tag) {
        const tag = document.createElement("span");
        tag.className = "tag mono";
        tag.textContent = s.tag;
        name.appendChild(tag);
      }

      const fo = document.createElement("div");
      fo.className = "fo mono";
      fo.textContent = s.fo;

      const desc = document.createElement("div");
      desc.className = "desc";
      desc.textContent = s.desc;

      body.appendChild(name);
      body.appendChild(fo);
      body.appendChild(desc);

      row.appendChild(box);
      row.appendChild(body);
      sentenceList.appendChild(row);
    }
    updateSentenceMeta();
  }

  function resizeCanvasToCSS(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  }

  function renderGraph(model) {
    const { w, h, dpr } = resizeCanvasToCSS(graphCanvas);
    const ctx = graphCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "rgba(255,255,255,0.02)";
    ctx.fillRect(0, 0, w, h);

    if (!model) return;
    const n = model.n;
    const adj = model.adj;

    const rnd = rand32(STATE.layoutSeed);
    const order = shuffle(Array.from({ length: n }, (_, i) => i), rnd);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.34;
    const pts = new Array(n);
    for (let t = 0; t < n; t++) {
      const i = order[t];
      const a = (t / n) * Math.PI * 2;
      const jx = (((rnd() >>> 0) / 4294967296) * 2 - 1) * r * 0.06;
      const jy = (((rnd() >>> 0) / 4294967296) * 2 - 1) * r * 0.06;
      pts[i] = { x: cx + Math.cos(a) * r + jx, y: cy + Math.sin(a) * r + jy };
    }

    ctx.lineWidth = Math.max(1, Math.floor(dpr));
    ctx.strokeStyle = "rgba(125,211,252,0.18)";

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (((adj[i] >>> j) & 1) === 0) continue;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < n; i++) {
      const deg = popcount32(adj[i]);
      const rr = Math.max(10 * dpr, Math.min(w, h) * 0.018);
      const glow = Math.min(0.65, 0.22 + deg * 0.06);
      ctx.fillStyle = `rgba(125,211,252,${glow})`;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.24)";
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.font = `${Math.max(12 * dpr, Math.min(w, h) * 0.02)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), pts[i].x, pts[i].y);
    }
  }

  function renderMatrix(model) {
    const { w, h, dpr } = resizeCanvasToCSS(matrixCanvas);
    const ctx = matrixCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "rgba(255,255,255,0.02)";
    ctx.fillRect(0, 0, w, h);

    if (!model) return;
    const n = model.n;
    const adj = model.adj;

    const pad = 18 * dpr;
    const size = Math.min(w - pad * 2, h - pad * 2);
    const cell = size / n;
    const x0 = (w - size) / 2;
    const y0 = (h - size) / 2;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const on = i !== j && ((adj[i] >>> j) & 1) === 1;
        ctx.fillStyle = on ? "rgba(134,239,172,0.62)" : "rgba(255,255,255,0.06)";
        ctx.fillRect(x0 + j * cell, y0 + i * cell, cell - 1 * dpr, cell - 1 * dpr);
      }
    }

    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = Math.max(1, Math.floor(dpr));
    ctx.strokeRect(x0, y0, size, size);

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `${Math.max(11 * dpr, cell * 0.35)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let k = 0; k < n; k++) {
      const tx = x0 + k * cell + cell * 0.5;
      const ty = y0 - cell * 0.55;
      const lx = x0 - cell * 0.55;
      const ly = y0 + k * cell + cell * 0.5;
      ctx.fillText(String(k + 1), tx, ty);
      ctx.fillText(String(k + 1), lx, ly);
    }
  }

  function renderProof(model) {
    proofEl.innerHTML = "";
    if (!model) return;
    const selected = currentConstraints();
    const byId = new Map(SENTENCES.map((s) => [s.id, s]));
    for (const id of selected) {
      const s = byId.get(id);
      if (!s) continue;
      const line = document.createElement("div");
      line.className = "line";
      const mark = document.createElement("span");
      mark.className = "mark good";
      const text = document.createElement("div");
      text.className = "text";
      const t1 = document.createElement("div");
      t1.textContent = s.name;
      const t2 = document.createElement("div");
      t2.className = "sub mono";
      t2.textContent = s.fo;
      text.appendChild(t1);
      text.appendChild(t2);
      line.appendChild(mark);
      line.appendChild(text);
      proofEl.appendChild(line);
    }
  }

  function setCards() {
    graphCard.style.display = showGraph.checked ? "grid" : "none";
    matrixCard.style.display = showMatrix.checked ? "grid" : "none";
    proofCard.style.display = showProof.checked ? "grid" : "none";
    renderAll();
  }

  function renderAll() {
    renderGraph(STATE.lastModel);
    renderMatrix(STATE.lastModel);
    renderProof(STATE.lastModel);
  }

  function saveLast(model) {
    try {
      localStorage.setItem(
        "qxw-t1u:last",
        JSON.stringify({
          n: model?.n ?? null,
          adj: model?.adj ?? null,
          constraints: currentConstraints(),
        }),
      );
    } catch {}
  }

  function restoreLast() {
    try {
      const raw = localStorage.getItem("qxw-t1u:last");
      if (!raw) return;
      const v = JSON.parse(raw);
      if (!v || typeof v !== "object") return;
      if (typeof v.n === "number") nEl.value = String(v.n);
      if (Array.isArray(v.constraints)) {
        const set = new Set(v.constraints);
        const boxes = sentenceList.querySelectorAll("input[type=checkbox][data-id]");
        boxes.forEach((b) => (b.checked = set.has(b.dataset.id)));
      }
      if (v.adj && Array.isArray(v.adj)) {
        STATE.lastModel = { n: v.n, adj: v.adj, edges: [] };
        witnessMeta.textContent = `Restored a saved model of size ${v.n}`;
        shuffleBtn.disabled = false;
      }
    } catch {}
  }

  function ensureWorker() {
    if (STATE.worker) return STATE.worker;
    if (typeof Worker === "undefined") return null;
    const w = new Worker("./worker.js");
    w.onmessage = (ev) => onWorker(ev.data);
    STATE.worker = w;
    return w;
  }

  function onWorker(msg) {
    if (!msg || typeof msg !== "object") return;
    const token = msg.token >>> 0;
    if (token !== STATE.token) return;

    if (msg.type === "progress") {
      setStatus("accent", "Searching");
      setProgress(msg.checked, msg.total);
      return;
    }

    if (msg.type === "found") {
      stopBtn.disabled = true;
      searchBtn.disabled = false;
      setStatus("good", "Found");
      setProgress(msg.checked, msg.total);
      const edges = Array.isArray(msg.edges) ? msg.edges : [];
      const adj = Array.isArray(msg.adj) ? msg.adj : [];
      STATE.lastModel = { n: msg.n, edges, adj };
      witnessMeta.textContent = `Size ${msg.n}. Edges ${edges.length}.`;
      shuffleBtn.disabled = false;
      saveLast(STATE.lastModel);
      renderAll();
      return;
    }

    if (msg.type === "timeout") {
      stopBtn.disabled = true;
      searchBtn.disabled = false;
      setStatus("warn", "Time limit reached");
      setProgress(msg.checked, msg.total);
      witnessMeta.textContent = "No model found within the time limit.";
      return;
    }

    if (msg.type === "exhausted") {
      stopBtn.disabled = true;
      searchBtn.disabled = false;
      setStatus("bad", "No model");
      setProgress(msg.checked, msg.total);
      witnessMeta.textContent = "No model exists at this size for the selected sentences.";
      return;
    }

    if (msg.type === "cancelled") {
      stopBtn.disabled = true;
      searchBtn.disabled = false;
      setStatus("warn", "Stopped");
      setProgress(msg.checked, msg.total);
      return;
    }
  }

  function startSearch() {
    const n = Number(nEl.value);
    const effortMs = Number(effortEl.value);
    const constraints = currentConstraints();

    STATE.token = (STATE.token + 1) >>> 0;
    const token = STATE.token;

    setStatus("accent", "Searching");
    setProgress(0, 1);
    witnessMeta.textContent = "Searching...";
    searchBtn.disabled = true;
    stopBtn.disabled = false;

    const w = ensureWorker();
    if (!w) {
      setStatus("bad", "No Worker support");
      witnessMeta.textContent = "This needs Web Workers.";
      searchBtn.disabled = false;
      stopBtn.disabled = true;
      return;
    }

    w.postMessage({ type: "search", token, n, effortMs, constraints });
  }

  function stopSearch() {
    const w = ensureWorker();
    if (!w) return;
    w.postMessage({ type: "cancel", token: STATE.token });
    stopBtn.disabled = true;
    searchBtn.disabled = false;
  }

  function syncLabels() {
    nOut.textContent = String(nEl.value);
    effortOut.textContent = `${Number(effortEl.value)}ms`;
  }

  buildSentenceUI();
  syncLabels();

  restoreLast();
  updateSentenceMeta();
  setCards();
  setStatus("", "Idle");
  setProgress(0, 1);

  presetEl.addEventListener("change", () => applyPreset(presetEl.value));
  nEl.addEventListener("input", () => {
    syncLabels();
    const n = Number(nEl.value);
    if (n % 2 === 1 && presetEl.value === "matching") presetEl.value = "blank";
  });
  effortEl.addEventListener("input", syncLabels);

  searchBtn.addEventListener("click", startSearch);
  stopBtn.addEventListener("click", stopSearch);

  shuffleBtn.addEventListener("click", () => {
    STATE.layoutSeed = (STATE.layoutSeed + 1) >>> 0;
    renderAll();
  });

  showMatrix.addEventListener("change", setCards);
  showGraph.addEventListener("change", setCards);
  showProof.addEventListener("change", setCards);

  window.addEventListener(
    "resize",
    () => {
      renderAll();
    },
    { passive: true },
  );
})();

