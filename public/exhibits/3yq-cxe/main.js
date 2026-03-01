(() => {
  const $ = (sel) => document.querySelector(sel);

  const elSentence = $("#sentence");
  const elSentenceHint = $("#sentenceHint");
  const elGoal = $("#goal");
  const elMaxN = $("#maxN");
  const elMaxNValue = $("#maxNValue");
  const elStart = $("#start");
  const elStop = $("#stop");
  const elRandomize = $("#randomize");

  const elStatusText = $("#statusText");
  const elDot = $(".dot");
  const elProgress = $("#progress");
  const elChip = $("#chip");

  const elRN = $("#rN");
  const elRE = $("#rE");
  const elRP = $("#rP");
  const elRS = $("#rS");
  const elRT = $("#rT");

  const canvas = $("#viz");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function nowMs() {
    return performance.now();
  }

  function popcount32(x) {
    x >>>= 0;
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function makeRng(seed) {
    let s = seed >>> 0;
    if (s === 0) s = 0x10203040;
    return function next() {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s >>>= 0;
      s ^= s << 5;
      s >>>= 0;
      return s >>> 0;
    };
  }

  function mask(bits) {
    return bits >= 31 ? 0xffffffff : (1 << bits) - 1;
  }

  function makeStruct(n, adjMask, pMask) {
    const nn = n * n;
    const adjLimit = nn >= 31 ? 0xffffffff : (1 << nn) - 1;
    const pLimit = mask(n);
    const adj = (adjMask & adjLimit) >>> 0;
    const pm = (pMask & pLimit) >>> 0;
    return {
      n,
      adjMask: adj,
      pMask: pm,
      edge(i, j) {
        const bit = i * n + j;
        return ((adj >>> bit) & 1) === 1;
      },
      inP(i) {
        return ((pm >>> i) & 1) === 1;
      },
    };
  }

  const SENTENCES = [
    {
      id: "outgoing",
      name: "Everyone has an outgoing edge",
      hint: "∀x ∃y E(x,y)",
    },
    {
      id: "sink",
      name: "There is a sink",
      hint: "∃x ∀y ¬E(x,y)",
    },
    {
      id: "symmetric",
      name: "E is symmetric",
      hint: "∀x∀y (E(x,y) → E(y,x))",
    },
    {
      id: "transitive",
      name: "E is transitive",
      hint: "∀x∀y∀z ((E(x,y) ∧ E(y,z)) → E(x,z))",
    },
    {
      id: "no2cycle",
      name: "No two cycle",
      hint: "∀x∀y (x≠y → ¬(E(x,y) ∧ E(y,x)))",
    },
    {
      id: "p-nonempty",
      name: "P is nonempty",
      hint: "∃x P(x)",
    },
    {
      id: "p-closed-in",
      name: "P is closed under incoming edges",
      hint: "∀x∀y ((P(y) ∧ E(x,y)) → P(x))",
    },
    {
      id: "reachP",
      name: "Everyone points to P",
      hint: "∀x ∃y (E(x,y) ∧ P(y))",
    },
    {
      id: "uniqueP",
      name: "Exactly one element is in P",
      hint: "∃x (P(x) ∧ ∀y (P(y) → y=x))",
    },
    {
      id: "noLoops",
      name: "No self loops",
      hint: "∀x ¬E(x,x)",
    },
    {
      id: "functional",
      name: "Each node has exactly one outgoing edge",
      hint: "∀x ∃y (E(x,y) ∧ ∀z (E(x,z) → z=y))",
    },
    {
      id: "p-fixed",
      name: "P is exactly the fixed points of E",
      hint: "∀x (P(x) ↔ E(x,x))",
    },
  ];

  function populateSentenceSelect() {
    elSentence.innerHTML = "";
    for (const s of SENTENCES) {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      elSentence.appendChild(opt);
    }
    elSentence.value = SENTENCES[0].id;
    elSentenceHint.textContent = SENTENCES[0].hint;
  }

  function getSentenceInfo(id) {
    return SENTENCES.find((s) => s.id === id) || SENTENCES[0];
  }

  function setStatus(on, text) {
    elDot.classList.toggle("on", !!on);
    elStatusText.textContent = text;
  }

  function setChip(text) {
    elChip.textContent = text;
  }

  function fmtPct(tried, total) {
    if (!total || total <= 0) return "";
    const p = clamp((100 * tried) / total, 0, 100);
    return `${p.toFixed(1)}%`;
  }

  function setResult({ n, edges, pCount, sentenceName, truthText }) {
    elRN.textContent = n == null ? "-" : String(n);
    elRE.textContent = edges == null ? "-" : String(edges);
    elRP.textContent = pCount == null ? "-" : String(pCount);
    elRS.textContent = sentenceName || "-";
    elRT.textContent = truthText || "-";
  }

  let worker = null;
  let running = false;
  let lastFound = null;
  let renderState = {
    st: makeStruct(3, 0, 0),
    sentenceName: "-",
    sat: null,
    goal: "refute",
    mode: "idle",
    tried: 0,
    total: null,
    t0: nowMs(),
  };

  const audio = (() => {
    let ac = null;
    let master = null;
    function ensure() {
      if (ac) return ac;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = 0.16;
      master.connect(ac.destination);
      return ac;
    }
    function ping(kind, n) {
      const ctx = ensure();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const t = ctx.currentTime;
      const base = 160 + n * 38;
      const f1 = base * (kind === "good" ? 1.0 : 0.92);
      const f2 = base * (kind === "good" ? 1.5 : 1.33);
      const f3 = base * (kind === "good" ? 2.0 : 1.85);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0, t);
      env.gain.linearRampToValueAtTime(kind === "good" ? 0.9 : 0.65, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(kind === "good" ? 2600 : 1800, t);
      lp.Q.setValueAtTime(0.6, t);

      env.connect(lp);
      lp.connect(master);

      const mk = (freq, detune) => {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, t);
        o.detune.setValueAtTime(detune, t);
        o.connect(env);
        o.start(t);
        o.stop(t + 0.62);
      };

      mk(f1, kind === "good" ? -4 : -10);
      mk(f2, kind === "good" ? 3 : -2);
      mk(f3, kind === "good" ? 9 : 4);
    }
    return { ping, ensure };
  })();

  function startWorker() {
    if (worker) worker.terminate();
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === "start") {
        renderState.goal = msg.goal;
        renderState.mode = "hunt";
        renderState.tried = 0;
        renderState.total = null;
        renderState.t0 = nowMs();
        setChip(`Searching sizes 1 to ${msg.maxN}.`);
        setStatus(true, "Hunting");
        elProgress.textContent = "Search running.";
        setResult({
          n: null,
          edges: null,
          pCount: null,
          sentenceName: msg.sentenceName,
          truthText: "-",
        });
      }
      if (msg.type === "progress") {
        renderState.tried = msg.tried | 0;
        renderState.total = msg.total == null ? null : msg.total | 0;
        const pct = fmtPct(renderState.tried, renderState.total);
        const t = ((nowMs() - renderState.t0) / 1000).toFixed(1);
        const mode = msg.mode === "exhaustive" ? "exhaustive" : "random";
        elProgress.textContent = `n=${msg.n} | ${mode} | tried ${renderState.tried}${renderState.total ? ` / ${renderState.total}` : ""} ${pct} | ${t}s`;
      }
      if (msg.type === "none") {
        const mode = msg.mode === "exhaustive" ? "exhaustive" : "random";
        elProgress.textContent = `No match at n=${msg.n} (${mode}). Continuing.`;
        setChip(`No match at n=${msg.n}. Continuing.`);
      }
      if (msg.type === "found") {
        const st = makeStruct(msg.n, msg.adjMask, msg.pMask);
        const truth = msg.sat ? "true" : "false";
        const ok = renderState.goal === "satisfy" ? msg.sat : !msg.sat;
        const kind = ok ? "good" : "bad";

        renderState.st = st;
        renderState.sentenceName = getSentenceInfo(msg.sentenceId).name;
        renderState.sat = msg.sat;
        renderState.mode = "found";
        lastFound = msg;

        setStatus(false, "Found");
        setChip(ok ? "Match found." : "Found, but it does not match the goal.");
        elProgress.textContent = `Found at n=${msg.n} (${msg.mode}). Tried ${msg.tried}.`;

        setResult({
          n: msg.n,
          edges: msg.edges,
          pCount: msg.pCount,
          sentenceName: renderState.sentenceName,
          truthText: truth,
        });

        audio.ping(kind, msg.n);
        stopHunt(false);
      }
      if (msg.type === "done") {
        setStatus(false, "Done");
        setChip("No match found within the limits.");
        elProgress.textContent = "Done. No match found.";
        stopHunt(false);
      }
      if (msg.type === "stopped") {
        setStatus(false, "Stopped");
        setChip("Stopped.");
        elProgress.textContent = "Stopped.";
        stopHunt(false);
      }
      if (msg.type === "error") {
        setStatus(false, "Error");
        setChip("Worker error.");
        elProgress.textContent = `Error: ${msg.message || "unknown error"}`;
        stopHunt(false);
      }
    };
  }

  function startHunt() {
    if (running) return;
    audio.ensure();
    startWorker();
    running = true;
    elStart.disabled = true;
    elStop.disabled = false;
    elRandomize.disabled = true;

    const params = {
      sentenceId: elSentence.value,
      goal: elGoal.value,
      maxN: Number(elMaxN.value),
      exhaustiveMaxN: 4,
      randomSamplesPerN: 160000,
      seed: (Date.now() ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0,
    };
    worker.postMessage({ cmd: "start", params });
  }

  function stopHunt(userInitiated) {
    if (!running && !worker) return;
    running = false;
    elStart.disabled = false;
    elStop.disabled = true;
    elRandomize.disabled = false;
    if (userInitiated && worker) worker.postMessage({ cmd: "stop" });
  }

  function randomizeStructure(withSound) {
    const n = clamp(Number(elMaxN.value), 1, 5);
    const rng = makeRng((Date.now() ^ 0xa53a9f1d) >>> 0);
    const adjBits = n * n;
    const adj = (rng() & mask(adjBits)) >>> 0;
    const pm = (rng() & mask(n)) >>> 0;
    renderState.st = makeStruct(n, adj, pm);
    renderState.sat = null;
    renderState.mode = "idle";
    setStatus(false, "Idle");
    setChip("Random structure.");
    elProgress.textContent = "Showing a random structure. Start a hunt to search.";
    const edges = popcount32(renderState.st.adjMask);
    const pCount = popcount32(renderState.st.pMask);
    const info = getSentenceInfo(elSentence.value);
    setResult({
      n,
      edges,
      pCount,
      sentenceName: info.name,
      truthText: "-",
    });
    if (withSound) audio.ping("good", n);
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }

  function draw(t) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 1 || h <= 1) return;

    ctx.clearRect(0, 0, w, h);

    const st = renderState.st;
    const n = st.n;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.33;
    const nodes = [];

    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      nodes.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        a,
        inP: st.inP(i),
      });
    }

    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.7);
    bg.addColorStop(0, "rgba(159,246,255,0.08)");
    bg.addColorStop(0.55, "rgba(227,166,255,0.05)");
    bg.addColorStop(1, "rgba(0,0,0,0.0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pulse = 0.5 + 0.5 * Math.sin(t * 0.0012);
    const edgeAlpha = 0.10 + pulse * 0.10;

    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${edgeAlpha.toFixed(3)})`;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!st.edge(i, j)) continue;
        const a = nodes[i];
        const b = nodes[j];
        if (i === j) {
          ctx.beginPath();
          ctx.arc(a.x + 10, a.y - 10, 8, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const bend = 0.18 + 0.12 * Math.sin((i * 13 + j * 7) + t * 0.001);
        const nx = (my - cy) * bend;
        const ny = -(mx - cx) * bend;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx + nx, my + ny, b.x, b.y);
        ctx.stroke();

        const tt = (0.35 + 0.25 * Math.sin((i * 5 + j * 11) + t * 0.002)) % 1;
        const qx = (1 - tt) * (1 - tt) * a.x + 2 * (1 - tt) * tt * (mx + nx) + tt * tt * b.x;
        const qy = (1 - tt) * (1 - tt) * a.y + 2 * (1 - tt) * tt * (my + ny) + tt * tt * b.y;
        ctx.fillStyle = "rgba(159,246,255,0.35)";
        ctx.beginPath();
        ctx.arc(qx, qy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      const glow = node.inP ? 1 : 0;
      const rad = 12;
      if (glow) {
        const g = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, 34);
        g.addColorStop(0, "rgba(102,240,168,0.28)");
        g.addColorStop(0.55, "rgba(102,240,168,0.10)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.arc(node.x + 2, node.y + 3, rad, 0, Math.PI * 2);
      ctx.fill();

      const fill = node.inP
        ? "linear-gradient(180deg, rgba(102,240,168,0.75), rgba(102,240,168,0.30))"
        : "linear-gradient(180deg, rgba(159,246,255,0.55), rgba(227,166,255,0.24))";
      const lg = ctx.createLinearGradient(node.x, node.y - rad, node.x, node.y + rad);
      if (node.inP) {
        lg.addColorStop(0, "rgba(102,240,168,0.80)");
        lg.addColorStop(1, "rgba(102,240,168,0.26)");
      } else {
        lg.addColorStop(0, "rgba(159,246,255,0.65)");
        lg.addColorStop(1, "rgba(227,166,255,0.22)");
      }
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(node.x, node.y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(node.x, node.y, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), node.x, node.y + 0.5);
      void fill;
    }

    ctx.fillStyle = "rgba(255,255,255,0.70)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const edges = popcount32(st.adjMask);
    const pCount = popcount32(st.pMask);
    const satText = renderState.sat == null ? "unknown" : renderState.sat ? "true" : "false";
    ctx.fillText(`n=${n}  edges=${edges}  P=${pCount}  truth=${satText}`, 16, h - 18);
  }

  function frame(t) {
    resizeCanvas();
    draw(t);
    requestAnimationFrame(frame);
  }

  function wireUi() {
    populateSentenceSelect();

    elSentence.addEventListener("change", () => {
      const info = getSentenceInfo(elSentence.value);
      elSentenceHint.textContent = info.hint;
      renderState.sentenceName = info.name;
      if (!running) {
        setResult({
          n: renderState.st.n,
          edges: popcount32(renderState.st.adjMask),
          pCount: popcount32(renderState.st.pMask),
          sentenceName: info.name,
          truthText: "-",
        });
      }
    });

    elMaxN.addEventListener("input", () => {
      elMaxNValue.textContent = elMaxN.value;
    });

    elStart.addEventListener("click", () => {
      startHunt();
    });

    elStop.addEventListener("click", () => {
      stopHunt(true);
    });

    elRandomize.addEventListener("click", () => {
      if (running) return;
      randomizeStructure(true);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") stopHunt(true);
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) startHunt();
      if ((e.key === "r" || e.key === "R") && !running) randomizeStructure(true);
    });

    elMaxNValue.textContent = elMaxN.value;
    setStatus(false, "Idle");
    setResult({ n: "-", edges: "-", pCount: "-", sentenceName: getSentenceInfo(elSentence.value).name, truthText: "-" });
    randomizeStructure(false);
  }

  wireUi();
  requestAnimationFrame(frame);
})();
