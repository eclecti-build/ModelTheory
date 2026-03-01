(() => {
  const $ = (id) => document.getElementById(id);

  const sizeEl = $("size");
  const sizeVal = $("sizeVal");
  const seedEl = $("seed");
  const runBtn = $("run");
  const stopBtn = $("stop");
  const shuffleBtn = $("shuffle");
  const shareBtn = $("share");
  const axiomsEl = $("axioms");
  const scoreEl = $("score");
  const statusEl = $("status");
  const itersEl = $("iters");
  const elapsedEl = $("elapsed");
  const canvas = $("viz");
  const hoverEl = $("hover");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });
  const DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  let W = 1;
  let H = 1;
  let n = Number(sizeEl.value) || 6;
  let matrix = new Uint8Array(n * n);
  let hover = null; // {i,j}

  function utf8ToB64(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function b64ToUtf8(b64) {
    const fixed = b64.replace(/-/g, "+").replace(/_/g, "/");
    const pad = fixed + "===".slice((fixed.length + 3) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function packState() {
    const obj = {
      n: Number(sizeEl.value) || 6,
      seed: String(seedEl.value || "0").slice(0, 32),
      axioms: String(axiomsEl.value || ""),
    };
    return utf8ToB64(JSON.stringify(obj));
  }

  function unpackState(hash) {
    try {
      const json = b64ToUtf8(hash);
      const obj = JSON.parse(json);
      if (obj && typeof obj === "object") return obj;
    } catch {}
    return null;
  }

  function setStatus(s) {
    statusEl.textContent = s;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width * DPR));
    H = Math.max(1, Math.floor(rect.height * DPR));
    canvas.width = W;
    canvas.height = H;
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize, { passive: true });

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function draw() {
    ctx.fillStyle = "#050611";
    ctx.fillRect(0, 0, W, H);

    const pad = 18 * DPR;
    const box = Math.min(W, H) - pad * 2;
    const cell = Math.max(1, Math.floor(box / Math.max(2, n)));
    const grid = cell * n;
    const ox = Math.floor((W - grid) / 2);
    const oy = Math.floor((H - grid) / 2);

    // Back plate
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(ox - 6 * DPR, oy - 6 * DPR, grid + 12 * DPR, grid + 12 * DPR);

    // Cells
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const v = matrix[j * n + i];
        const x = ox + i * cell;
        const y = oy + j * cell;
        if (v) {
          const hue = 190 + 120 * (i / Math.max(1, n - 1));
          ctx.fillStyle = `hsla(${hue}, 90%, 65%, 0.92)`;
        } else {
          ctx.fillStyle = "rgba(255,255,255,0.03)";
        }
        ctx.fillRect(x, y, cell - 1, cell - 1);
      }
    }

    // Grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1 * DPR;
    ctx.beginPath();
    for (let k = 0; k <= n; k++) {
      const x = ox + k * cell;
      const y = oy + k * cell;
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + grid);
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + grid, y);
    }
    ctx.stroke();

    // Hover
    if (hover) {
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 2 * DPR;
      ctx.strokeRect(ox + hover.i * cell + 0.5 * DPR, oy + hover.j * cell + 0.5 * DPR, cell, cell);
    }

    // Axis hints
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = `${12 * DPR}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textBaseline = "middle";
    for (let i = 0; i < n; i++) {
      const x = ox + i * cell + cell * 0.5;
      ctx.textAlign = "center";
      ctx.fillText(String(i), x, oy - 10 * DPR);
      const y = oy + i * cell + cell * 0.5;
      ctx.textAlign = "right";
      ctx.fillText(String(i), ox - 10 * DPR, y);
    }
  }

  function seedDefaultAxioms() {
    axiomsEl.value = [
      "# Try editing. Smaller sizes work better.",
      "# A graph with no loops, and every node has an outgoing edge.",
      "forall x. !E(x,x)",
      "forall x. exists y. E(x,y)",
      "",
      "# A little asymmetry.",
      "forall x,y. E(x,y) -> !E(y,x)",
    ].join("\n");
  }

  function sanitizeSeed(s) {
    const trimmed = String(s || "").trim();
    if (!trimmed) return "0";
    if (/^-?\d+$/.test(trimmed)) return trimmed.slice(0, 16);
    // Hash-ish fallback for any text
    let h = 2166136261;
    for (let i = 0; i < trimmed.length; i++) {
      h ^= trimmed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return String(h >>> 0);
  }

  function setRunState(running) {
    runBtn.disabled = running;
    stopBtn.disabled = !running;
    sizeEl.disabled = running;
    seedEl.disabled = running;
    axiomsEl.readOnly = running;
    shuffleBtn.disabled = running;
  }

  // Worker management
  let worker = null;
  let running = false;
  let tStart = 0;

  function ensureWorker() {
    if (worker) return worker;
    try {
      worker = new Worker("./worker.js");
      worker.onmessage = onWorkerMessage;
      worker.onerror = () => {
        setStatus("Worker error. Try reloading.");
        setRunState(false);
        running = false;
      };
      return worker;
    } catch {
      worker = null;
      return null;
    }
  }

  function start() {
    if (running) return;
    const w = ensureWorker();
    if (!w) {
      setStatus("No Worker support.");
      return;
    }
    running = true;
    setRunState(true);
    tStart = performance.now();
    itersEl.textContent = "0";
    elapsedEl.textContent = "0.0s";
    scoreEl.textContent = "Parsing axioms...";
    setStatus("Searching");

    const payload = {
      type: "start",
      n: Number(sizeEl.value) || 6,
      seed: sanitizeSeed(seedEl.value),
      axiomsText: String(axiomsEl.value || ""),
      timeBudgetMs: 12000,
    };
    w.postMessage(payload);
  }

  function stop() {
    if (!running) return;
    running = false;
    setRunState(false);
    const w = ensureWorker();
    if (w) w.postMessage({ type: "stop" });
    setStatus("Stopped");
  }

  function onWorkerMessage(ev) {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "error") {
      scoreEl.textContent = "Error";
      setStatus(msg.message || "Error");
      running = false;
      setRunState(false);
      return;
    }

    if (msg.type === "progress") {
      const now = performance.now();
      const elapsed = (now - tStart) / 1000;
      elapsedEl.textContent = `${elapsed.toFixed(1)}s`;
      itersEl.textContent = String(msg.iters || 0);

      const k = msg.totalAxioms || 0;
      const s = msg.bestScore || 0;
      const found = Boolean(msg.found);
      scoreEl.textContent = k
        ? `${s}/${k} axioms satisfied${found ? ", model found" : ""}`
        : "No axioms";
      setStatus(found ? "Model found" : "Searching");

      if (msg.matrix && msg.n) {
        n = msg.n;
        matrix = new Uint8Array(msg.matrix);
        sizeVal.textContent = String(n);
        draw();
      }

      if (found) {
        running = false;
        setRunState(false);
      }
      return;
    }

    if (msg.type === "done") {
      running = false;
      setRunState(false);
      setStatus(msg.found ? "Model found" : "Done");
    }
  }

  // Hover interaction
  function pointerToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * DPR;
    const y = (clientY - rect.top) * DPR;

    const pad = 18 * DPR;
    const box = Math.min(W, H) - pad * 2;
    const cell = Math.max(1, Math.floor(box / Math.max(2, n)));
    const grid = cell * n;
    const ox = Math.floor((W - grid) / 2);
    const oy = Math.floor((H - grid) / 2);

    const i = Math.floor((x - ox) / cell);
    const j = Math.floor((y - oy) / cell);
    if (i < 0 || j < 0 || i >= n || j >= n) return null;
    return { i, j };
  }

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const cell = pointerToCell(e.clientX, e.clientY);
      hover = cell;
      if (!cell) {
        hoverEl.classList.remove("show");
        draw();
        return;
      }
      const v = matrix[cell.j * n + cell.i] ? "true" : "false";
      hoverEl.textContent = `E(${cell.j},${cell.i}) = ${v}`;
      hoverEl.classList.add("show");
      draw();
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerleave",
    () => {
      hover = null;
      hoverEl.classList.remove("show");
      draw();
    },
    { passive: true }
  );

  // Control bindings
  sizeEl.addEventListener("input", () => {
    sizeVal.textContent = String(sizeEl.value);
    n = Number(sizeEl.value) || 6;
    matrix = new Uint8Array(n * n);
    draw();
  });

  shuffleBtn.addEventListener("click", () => {
    const next = (Math.random() * 1e9) | 0;
    seedEl.value = String(next);
  });
  runBtn.addEventListener("click", start);
  stopBtn.addEventListener("click", stop);

  shareBtn.addEventListener("click", async () => {
    const hash = packState();
    const url = `${location.origin}${location.pathname}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      shareBtn.textContent = "Copied";
      setTimeout(() => (shareBtn.textContent = "Copy link"), 900);
    } catch {
      shareBtn.textContent = "Copy failed";
      setTimeout(() => (shareBtn.textContent = "Copy link"), 900);
    }
  });

  // Init from hash, else defaults
  const h = location.hash && location.hash.length > 1 ? location.hash.slice(1) : "";
  const loaded = h ? unpackState(h) : null;
  if (loaded) {
    if (loaded.n) sizeEl.value = String(Math.max(2, Math.min(9, loaded.n)));
    sizeVal.textContent = String(sizeEl.value);
    if (loaded.seed != null) seedEl.value = String(loaded.seed);
    if (loaded.axioms != null) axiomsEl.value = String(loaded.axioms);
  } else {
    seedDefaultAxioms();
    sizeVal.textContent = String(sizeEl.value);
  }

  seedEl.value = sanitizeSeed(seedEl.value);
  n = Number(sizeEl.value) || 6;
  matrix = new Uint8Array(n * n);

  resize();
  setRunState(false);
  setStatus("Ready");
  scoreEl.textContent = "Idle";
})();

