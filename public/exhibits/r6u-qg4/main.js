(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const el = {
    axioms: $("#axioms"),
    status: $("#status"),
    size: $("#size"),
    sizeLabel: $("#sizeLabel"),
    density: $("#density"),
    densityLabel: $("#densityLabel"),
    marked: $("#marked"),
    markedLabel: $("#markedLabel"),
    pause: $("#pause"),
    reshuffle: $("#reshuffle"),
    sound: $("#sound"),
    tries: $("#tries"),
    found: $("#found"),
    time: $("#time"),
    overlay: $("#overlay"),
    canvas: $("#canvas"),
  };

  const fmtP = (v) => (Math.round(v * 100) / 100).toFixed(2);

  const AXIOMS = [
    {
      id: "irreflexive",
      name: "No self-edge",
      text: "∀x ¬E(x,x)",
      desc: "Nothing points to itself.",
      defaultOn: true,
    },
    {
      id: "symmetric",
      name: "Symmetric",
      text: "∀x∀y (E(x,y) → E(y,x))",
      desc: "Edges come in pairs.",
      defaultOn: false,
    },
    {
      id: "antisymmetric",
      name: "Antisymmetric",
      text: "∀x∀y ((E(x,y) ∧ E(y,x)) → x=y)",
      desc: "No two-way edges between distinct nodes.",
      defaultOn: false,
    },
    {
      id: "transitive",
      name: "Transitive",
      text: "∀x∀y∀z ((E(x,y) ∧ E(y,z)) → E(x,z))",
      desc: "Two steps implies one step.",
      defaultOn: false,
    },
    {
      id: "total",
      name: "Total",
      text: "∀x∀y (x≠y → (E(x,y) ∨ E(y,x)))",
      desc: "Every distinct pair is comparable.",
      defaultOn: false,
    },
    {
      id: "hasSink",
      name: "Has a sink",
      text: "∃x ∀y ¬E(x,y)",
      desc: "There is an element with no outgoing edges.",
      defaultOn: false,
    },
    {
      id: "hasSource",
      name: "Has a source",
      text: "∃x ∀y ¬E(y,x)",
      desc: "There is an element with no incoming edges.",
      defaultOn: false,
    },
    {
      id: "markedExists",
      name: "Marked exists",
      text: "∃x M(x)",
      desc: "At least one node is marked.",
      defaultOn: true,
    },
    {
      id: "markedUnique",
      name: "Marked is unique",
      text: "∀x∀y ((M(x) ∧ M(y)) → x=y)",
      desc: "At most one marked node.",
      defaultOn: false,
    },
    {
      id: "markedIsSink",
      name: "Marked is a sink",
      text: "∃x (M(x) ∧ ∀y ¬E(x,y))",
      desc: "A marked node has no outgoing edges.",
      defaultOn: false,
    },
    {
      id: "markedAttracts",
      name: "Marked attracts",
      text: "∀x (x≠m → E(x,m))",
      desc: "Every node points to the marked one (if there is exactly one).",
      defaultOn: false,
      requires: ["markedUnique", "markedExists"],
    },
    {
      id: "no3cycle",
      name: "No 3-cycles",
      text: "∀x∀y∀z ¬(E(x,y) ∧ E(y,z) ∧ E(z,x))",
      desc: "Three-way cycles are forbidden.",
      defaultOn: false,
    },
  ];

  function buildAxiomList() {
    el.axioms.innerHTML = "";
    for (const ax of AXIOMS) {
      const wrap = document.createElement("div");
      wrap.className = "ax";
      wrap.dataset.axiomId = ax.id;

      const top = document.createElement("div");
      top.className = "axTop";

      const label = document.createElement("label");
      label.className = "axLabel";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!ax.defaultOn;
      cb.dataset.axiomId = ax.id;

      const nameBlock = document.createElement("div");
      const name = document.createElement("div");
      name.className = "axName";
      name.textContent = ax.name;
      const text = document.createElement("div");
      text.className = "axText";
      text.textContent = ax.text;
      const desc = document.createElement("div");
      desc.className = "axDesc";
      desc.textContent = ax.desc;

      nameBlock.appendChild(name);
      nameBlock.appendChild(text);
      nameBlock.appendChild(desc);

      label.appendChild(cb);
      label.appendChild(nameBlock);
      top.appendChild(label);
      wrap.appendChild(top);

      el.axioms.appendChild(wrap);
    }
  }

  function selectedAxioms() {
    const ids = [];
    for (const input of el.axioms.querySelectorAll("input[type=checkbox]")) {
      if (input.checked) ids.push(input.dataset.axiomId);
    }
    return ids;
  }

  function enforceDependencies() {
    const idToNode = new Map();
    for (const input of el.axioms.querySelectorAll("input[type=checkbox]")) {
      idToNode.set(input.dataset.axiomId, input);
    }
    let changed = false;

    for (const ax of AXIOMS) {
      if (!ax.requires || ax.requires.length === 0) continue;
      const on = !!idToNode.get(ax.id)?.checked;
      if (!on) continue;
      for (const dep of ax.requires) {
        const node = idToNode.get(dep);
        if (node && !node.checked) {
          node.checked = true;
          changed = true;
        }
      }
    }
    return changed;
  }

  const audio = (() => {
    let ctx = null;
    let allowed = false;
    function ensure() {
      if (!allowed) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      return ctx;
    }
    function ping(kind) {
      const c = ensure();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = kind === "good" ? 880 : 240;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.07, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      o.connect(g).connect(c.destination);
      o.start(now);
      o.stop(now + 0.16);
    }
    return {
      setAllowed(v) {
        allowed = !!v;
        if (allowed) ensure();
      },
      ping,
    };
  })();

  const canvas = el.canvas;
  const ctx = canvas.getContext("2d", { alpha: false });
  let DPR = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.max(2, Math.floor(rect.width * DPR));
    canvas.height = Math.max(2, Math.floor(rect.height * DPR));
  }
  window.addEventListener("resize", resize, { passive: true });

  const state = {
    running: true,
    startMs: performance.now(),
    tries: 0,
    found: 0,
    lastModelAt: 0,
    model: null,
    seed: (Math.random() * 1e9) | 0,
  };

  function setOverlay(show, title, body) {
    if (show) {
      el.overlay.classList.add("show");
      el.overlay.querySelector(".overlayTitle").textContent = title || "No model yet";
      el.overlay.querySelector(".overlayBody").textContent =
        body || "Try fewer axioms, or lower the size.";
    } else {
      el.overlay.classList.remove("show");
    }
  }

  function setStatus(msg) {
    el.status.textContent = msg;
  }

  function updateControls() {
    const n = Number(el.size.value);
    const edgeP = Number(el.density.value) / 100;
    const markP = Number(el.marked.value) / 100;
    el.sizeLabel.textContent = String(n);
    el.densityLabel.textContent = fmtP(edgeP);
    el.markedLabel.textContent = fmtP(markP);
  }

  function gatherConfig(extra = {}) {
    enforceDependencies();
    const n = Number(el.size.value);
    const edgeP = Number(el.density.value) / 100;
    const markP = Number(el.marked.value) / 100;
    const selected = selectedAxioms();
    return {
      n,
      edgeP,
      markP,
      axioms: selected,
      seed: state.seed,
      ...extra,
    };
  }

  let worker = null;
  let workerOk = false;
  function startWorker() {
    stopWorker();
    state.tries = 0;
    state.found = 0;
    state.startMs = performance.now();
    state.lastModelAt = performance.now();
    state.model = null;
    renderImmediately();
    setOverlay(true, "No model yet", "Searching.");

    const config = gatherConfig({ reset: true });
    try {
      worker = new Worker("./worker.js", { type: "classic" });
      workerOk = true;
      worker.onmessage = (ev) => onWorkerMessage(ev.data);
      worker.onerror = () => {
        workerOk = false;
        setStatus("Worker failed. Using main thread.");
        stopWorker();
        startFallbackLoop();
      };
      worker.postMessage({ type: "start", config });
      setStatus("Searching.");
    } catch {
      workerOk = false;
      setStatus("Worker not available. Using main thread.");
      startFallbackLoop();
    }
  }

  function stopWorker() {
    if (worker) {
      try {
        worker.terminate();
      } catch {}
    }
    worker = null;
    workerOk = false;
  }

  function onWorkerMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "progress") {
      state.tries = msg.tries | 0;
      if (typeof msg.seconds === "number") el.time.textContent = `${msg.seconds.toFixed(1)}s`;
      el.tries.textContent = String(state.tries);
      el.found.textContent = String(state.found);
      if (msg.note) setStatus(msg.note);
      return;
    }
    if (msg.type === "model") {
      state.found++;
      state.lastModelAt = performance.now();
      el.found.textContent = String(state.found);
      setOverlay(false);
      setStatus("Model found.");
      if (el.sound.checked) audio.ping("good");

      const m = msg.model;
      const n = m.n | 0;
      const adj = new Uint8Array(m.adj);
      const mark = new Uint8Array(m.mark);
      state.model = { n, adj, mark };
      return;
    }
    if (msg.type === "unsure") {
      setStatus(msg.note || "Searching.");
      return;
    }
  }

  function resetSeed() {
    state.seed = ((Math.random() * 0x7fffffff) | 0) ^ ((performance.now() * 1000) | 0);
  }

  // Fallback loop (when workers are not available).
  let fallbackTimer = 0;
  function startFallbackLoop() {
    stopFallbackLoop();
    setOverlay(true, "No model yet", "Searching (slower mode).");
    const cfg = gatherConfig({ reset: true });
    let tries = 0;
    const start = performance.now();
    const step = () => {
      if (!state.running) return;
      const budgetMs = 14;
      const t0 = performance.now();
      let foundAny = false;

      while (performance.now() - t0 < budgetMs) {
        tries++;
        const model = randomModel(cfg.n, cfg.edgeP, cfg.markP, (cfg.seed + tries) | 0);
        const ok = checkAll(cfg.axioms, model);
        if (ok) {
          foundAny = true;
          state.found++;
          state.model = model;
          state.lastModelAt = performance.now();
          el.found.textContent = String(state.found);
          setOverlay(false);
          if (el.sound.checked) audio.ping("good");
          break;
        }
      }

      state.tries = tries;
      el.tries.textContent = String(tries);
      el.time.textContent = `${((performance.now() - start) / 1000).toFixed(1)}s`;
      setStatus(foundAny ? "Model found." : "Searching.");

      fallbackTimer = window.setTimeout(step, 0);
    };
    fallbackTimer = window.setTimeout(step, 0);
  }
  function stopFallbackLoop() {
    if (fallbackTimer) window.clearTimeout(fallbackTimer);
    fallbackTimer = 0;
  }

  function onConfigChanged() {
    updateControls();
    if (workerOk && worker) {
      worker.postMessage({ type: "config", config: gatherConfig() });
    } else {
      startFallbackLoop();
    }
  }

  // Local random and checks for fallback mode.
  function xorshift32(seed) {
    let x = seed | 0;
    if (x === 0) x = 0x6d2b79f5;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function randomModel(n, edgeP, markP, seed) {
    const rnd = xorshift32(seed);
    const adj = new Uint8Array(n * n);
    const mark = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      mark[i] = rnd() < markP ? 1 : 0;
      for (let j = 0; j < n; j++) {
        adj[i * n + j] = rnd() < edgeP ? 1 : 0;
      }
    }
    return { n, adj, mark };
  }

  function E(m, x, y) {
    return m.adj[x * m.n + y] === 1;
  }
  function M(m, x) {
    return m.mark[x] === 1;
  }

  function existsMarkedUnique(m) {
    let idx = -1;
    for (let i = 0; i < m.n; i++) {
      if (M(m, i)) {
        if (idx !== -1) return null;
        idx = i;
      }
    }
    return idx === -1 ? null : idx;
  }

  const CHECK = {
    irreflexive(m) {
      for (let x = 0; x < m.n; x++) if (E(m, x, x)) return false;
      return true;
    },
    symmetric(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, x, y) && !E(m, y, x)) return false;
        }
      }
      return true;
    },
    antisymmetric(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (x !== y && E(m, x, y) && E(m, y, x)) return false;
        }
      }
      return true;
    },
    transitive(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (!E(m, x, y)) continue;
          for (let z = 0; z < m.n; z++) {
            if (E(m, y, z) && !E(m, x, z)) return false;
          }
        }
      }
      return true;
    },
    total(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (x === y) continue;
          if (!E(m, x, y) && !E(m, y, x)) return false;
        }
      }
      return true;
    },
    hasSink(m) {
      outer: for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, x, y)) continue outer;
        }
        return true;
      }
      return false;
    },
    hasSource(m) {
      outer: for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, y, x)) continue outer;
        }
        return true;
      }
      return false;
    },
    markedExists(m) {
      for (let x = 0; x < m.n; x++) if (M(m, x)) return true;
      return false;
    },
    markedUnique(m) {
      let count = 0;
      for (let x = 0; x < m.n; x++) count += M(m, x) ? 1 : 0;
      return count <= 1;
    },
    markedIsSink(m) {
      for (let x = 0; x < m.n; x++) {
        if (!M(m, x)) continue;
        for (let y = 0; y < m.n; y++) if (E(m, x, y)) return false;
        return true;
      }
      return false;
    },
    markedAttracts(m) {
      const u = existsMarkedUnique(m);
      if (u == null) return false;
      for (let x = 0; x < m.n; x++) {
        if (x === u) continue;
        if (!E(m, x, u)) return false;
      }
      return true;
    },
    no3cycle(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (!E(m, x, y)) continue;
          for (let z = 0; z < m.n; z++) {
            if (E(m, y, z) && E(m, z, x)) return false;
          }
        }
      }
      return true;
    },
  };

  function checkAll(ids, model) {
    for (const id of ids) {
      const fn = CHECK[id];
      if (typeof fn === "function" && !fn(model)) return false;
    }
    return true;
  }

  // Rendering.
  const palette = {
    bg: "#070A12",
    edge: "rgba(233,236,246,.10)",
    edgeHot: "rgba(119,210,255,.22)",
    node: "rgba(233,236,246,.62)",
    nodeHot: "rgba(119,210,255,.92)",
    mark: "rgba(155,255,176,.95)",
    glow: "rgba(119,210,255,.18)",
    text: "rgba(233,236,246,.85)",
    faint: "rgba(169,176,199,.75)",
  };

  function draw(model, t) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, w, h);

    const n = model ? model.n : 0;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.34;

    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.00008;
      const wob = 0.06 + 0.04 * Math.sin(t * 0.0007 + i * 1.7);
      const rr = r * (1 - wob);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }

    if (!model) {
      ctx.save();
      ctx.fillStyle = palette.faint;
      ctx.font = `${Math.floor(13 * DPR)}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Searching for a small model.", cx, cy);
      ctx.restore();
      return;
    }

    // Edges.
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.0012);
    ctx.lineWidth = Math.max(1, 1.2 * DPR);
    for (let i = 0; i < n; i++) {
      const [x1, y1] = pts[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (model.adj[i * n + j] !== 1) continue;

        const [x2, y2] = pts[j];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const d = Math.hypot(dx, dy) + 1e-6;
        const ox = (dx / d) * (10 * DPR);
        const oy = (dy / d) * (10 * DPR);

        const alpha = 0.08 + 0.10 * pulse;
        ctx.strokeStyle = `rgba(119,210,255,${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(x1 + ox, y1 + oy);
        ctx.lineTo(x2 - ox, y2 - oy);
        ctx.stroke();
      }
    }

    // Nodes.
    for (let i = 0; i < n; i++) {
      const [x, y] = pts[i];
      const isMarked = model.mark[i] === 1;
      const base = isMarked ? palette.mark : palette.nodeHot;
      const glow = isMarked ? "rgba(155,255,176,.22)" : palette.glow;
      const rad = (isMarked ? 8.2 : 6.6) * DPR;

      ctx.save();
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, rad * 2.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Caption.
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.font = `${Math.floor(12 * DPR)}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const active = selectedAxioms().length;
    const s = `n=${n}, active axioms=${active}`;
    ctx.fillText(s, 14 * DPR, h - 16 * DPR);
    ctx.restore();
  }

  let raf = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    draw(state.model, t);

    const now = performance.now();
    if (now - state.startMs > 250) {
      el.time.textContent = `${((now - state.startMs) / 1000).toFixed(1)}s`;
    }
    const quiet = now - state.lastModelAt;
    if (quiet > 2400 && state.running) {
      setOverlay(true, "No model yet", "Try fewer axioms, or lower the size.");
    }
  }

  function renderImmediately() {
    draw(state.model, performance.now());
  }

  function pauseToggle() {
    state.running = !state.running;
    el.pause.textContent = state.running ? "Pause" : "Resume";
    if (!state.running) {
      setStatus("Paused.");
      if (workerOk && worker) worker.postMessage({ type: "pause" });
      stopFallbackLoop();
    } else {
      setStatus("Searching.");
      if (workerOk && worker) worker.postMessage({ type: "resume" });
      if (!workerOk) startFallbackLoop();
    }
  }

  // Events.
  buildAxiomList();
  updateControls();
  resize();

  el.axioms.addEventListener("change", () => onConfigChanged());
  el.size.addEventListener("input", () => updateControls());
  el.size.addEventListener("change", () => onConfigChanged());
  el.density.addEventListener("input", () => updateControls());
  el.density.addEventListener("change", () => onConfigChanged());
  el.marked.addEventListener("input", () => updateControls());
  el.marked.addEventListener("change", () => onConfigChanged());

  el.pause.addEventListener("click", () => pauseToggle());
  el.reshuffle.addEventListener("click", () => {
    resetSeed();
    state.lastModelAt = performance.now();
    if (workerOk && worker) {
      worker.postMessage({ type: "config", config: gatherConfig({ reset: true }) });
      setStatus("Searching.");
    } else {
      startFallbackLoop();
    }
  });
  el.sound.addEventListener("change", () => {
    audio.setAllowed(el.sound.checked);
  });

  // Kickoff.
  try {
    audio.setAllowed(false);
  } catch {}

  setStatus("Starting.");
  startWorker();
  raf = requestAnimationFrame(loop);
})();
