(() => {
  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    newGame: $("#newGame"),
    nodes: $("#nodes"),
    nodesVal: $("#nodesVal"),
    rounds: $("#rounds"),
    roundsVal: $("#roundsVal"),
    sameEdges: $("#sameEdges"),
    status: $("#status"),
    score: $("#score"),
  };

  /** @type {AudioContext | null} */
  let audio = null;
  let master = null;

  function ensureAudio() {
    if (audio) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = new AC();
    master = audio.createGain();
    master.gain.value = 0.22;
    master.connect(audio.destination);
  }

  function ping(freq, dur = 0.14, type = "sine") {
    if (!audio || !master) return;
    const t0 = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    o.connect(g);
    g.connect(master);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  const TAU = Math.PI * 2;
  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(360, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize);

  function makeGraph(n, rng, mode = "cycle") {
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    const edges = [];

    function add(u, v) {
      if (u === v) return;
      if (adj[u][v]) return;
      adj[u][v] = 1;
      adj[v][u] = 1;
      edges.push([u, v]);
    }

    if (mode === "cycle") {
      for (let i = 0; i < n; i++) add(i, (i + 1) % n);
      const chords = Math.floor(n * 0.6);
      for (let k = 0; k < chords; k++) {
        const u = Math.floor(rng() * n);
        let v = Math.floor(rng() * n);
        for (let tries = 0; tries < 6 && (v === u || adj[u][v]); tries++) {
          v = Math.floor(rng() * n);
        }
        add(u, v);
      }
    } else if (mode === "random") {
      const p = clamp(0.12 + (26 - n) * 0.003 + rng() * 0.05, 0.08, 0.22);
      for (let u = 0; u < n; u++) {
        for (let v = u + 1; v < n; v++) {
          if (rng() < p) add(u, v);
        }
      }
      if (edges.length === 0) add(0, 1);
    }

    const deg = new Int16Array(n);
    for (let i = 0; i < edges.length; i++) {
      const [u, v] = edges[i];
      deg[u]++;
      deg[v]++;
    }

    return { n, adj, edges, deg };
  }

  function edgesCount(g) {
    return g.edges.length;
  }

  function rewireToEdgeCount(g, target, rng) {
    const { n, adj } = g;
    let current = edgesCount(g);
    if (current === target) return;

    function addEdge() {
      for (let tries = 0; tries < 600; tries++) {
        const u = Math.floor(rng() * n);
        const v = Math.floor(rng() * n);
        if (u !== v && !adj[u][v]) {
          g.adj[u][v] = 1;
          g.adj[v][u] = 1;
          g.edges.push([u, v]);
          g.deg[u]++;
          g.deg[v]++;
          return true;
        }
      }
      return false;
    }

    function removeEdge() {
      if (g.edges.length === 0) return false;
      const idx = Math.floor(rng() * g.edges.length);
      const [u, v] = g.edges[idx];
      g.edges[idx] = g.edges[g.edges.length - 1];
      g.edges.pop();
      g.adj[u][v] = 0;
      g.adj[v][u] = 0;
      g.deg[u]--;
      g.deg[v]--;
      return true;
    }

    const limit = 2400;
    let steps = 0;
    while (current !== target && steps++ < limit) {
      if (current < target) {
        if (!addEdge()) break;
        current++;
      } else {
        if (!removeEdge()) break;
        current--;
      }
    }
  }

  function layoutNodes(n, cx, cy, r, seed) {
    const rng = mulberry32(seed);
    const pts = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2;
      const jitter = (rng() - 0.5) * 0.12;
      const rr = r * (0.92 + (rng() - 0.5) * 0.08);
      const x = cx + Math.cos(a + jitter) * rr;
      const y = cy + Math.sin(a + jitter) * rr;
      pts[i] = { x, y };
    }
    return pts;
  }

  function colorFor(deg, dMin, dMax) {
    const t = dMax === dMin ? 0.5 : (deg - dMin) / (dMax - dMin);
    const h = 245 - t * 150;
    const s = 70;
    const l = 55 + (t - 0.5) * 10;
    return `hsl(${h}deg ${s}% ${l}%)`;
  }

  function bestResponse(graphFrom, graphTo, pickedSide, pickedV, mapAtoB, mapBtoA) {
    const from = pickedSide === "A" ? graphFrom : graphTo;
    const to = pickedSide === "A" ? graphTo : graphFrom;
    const mapFromTo = pickedSide === "A" ? mapAtoB : mapBtoA;
    const mapToFrom = pickedSide === "A" ? mapBtoA : mapAtoB;

    if (mapFromTo.has(pickedV)) {
      return { ok: true, v: mapFromTo.get(pickedV), forced: true };
    }

    const used = new Set(mapToFrom.keys());
    const constraints = Array.from(mapFromTo.entries()); // [uFrom, uTo]
    const degTarget = from.deg[pickedV];

    let best = -1;
    let bestScore = -1;

    for (let cand = 0; cand < to.n; cand++) {
      if (used.has(cand)) continue;
      const degCand = to.deg[cand];
      const degOk = Math.abs(degCand - degTarget) <= 1;
      if (!degOk) continue;

      let ok = true;
      let score = 0;
      for (let i = 0; i < constraints.length; i++) {
        const [uFrom, uTo] = constraints[i];
        const a = from.adj[pickedV][uFrom];
        const b = to.adj[cand][uTo];
        if (a !== b) {
          ok = false;
          break;
        }
        score += a ? 2 : 1;
      }
      if (!ok) continue;

      score += 0.15 * Math.abs(degCand - degTarget);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (best < 0) return { ok: false, v: -1, forced: false };
    return { ok: true, v: best, forced: false };
  }

  const state = {
    seed: 0x12345678,
    n: 14,
    rounds: 6,
    round: 0,
    over: false,
    winner: null,
    gA: null,
    gB: null,
    ptsA: [],
    ptsB: [],
    mapAtoB: new Map(),
    mapBtoA: new Map(),
    lastPick: null,
    flash: 0,
    message: "Pick a node.",
    sameEdges: true,
  };

  function setMessage(msg) {
    state.message = msg;
    ui.status.textContent = msg;
  }

  function setScore() {
    ui.score.textContent = `${state.round} / ${state.rounds}`;
  }

  function reset(seedBump = 1) {
    state.seed = (state.seed + seedBump * 0x9e3779b1) >>> 0;
    const rngA = mulberry32(state.seed ^ 0xa57c1e35);
    const rngB = mulberry32(state.seed ^ 0x3c6ef372);

    state.gA = makeGraph(state.n, rngA, "cycle");
    state.gB = makeGraph(state.n, rngB, "random");
    if (state.sameEdges) {
      rewireToEdgeCount(state.gB, edgesCount(state.gA), rngB);
    }

    state.mapAtoB.clear();
    state.mapBtoA.clear();
    state.round = 0;
    state.over = false;
    state.winner = null;
    state.lastPick = null;
    state.flash = 0;
    setMessage("Pick a node.");
    setScore();
    savePrefs();
    relayout();
  }

  function relayout() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const pad = 18;
    const midGap = Math.max(28, Math.min(60, w * 0.06));
    const panelW = (w - pad * 2 - midGap) / 2;
    const r = Math.max(70, Math.min(panelW, h) * 0.35);
    const cy = h * 0.50;
    const cxA = pad + panelW / 2;
    const cxB = pad + panelW + midGap + panelW / 2;
    state.ptsA = layoutNodes(state.n, cxA, cy, r, state.seed ^ 0x11111111);
    state.ptsB = layoutNodes(state.n, cxB, cy, r, state.seed ^ 0x22222222);
  }

  function pickFromPoint(x, y) {
    const r = 14;
    for (let i = 0; i < state.n; i++) {
      const a = state.ptsA[i];
      const dx = x - a.x;
      const dy = y - a.y;
      if (dx * dx + dy * dy <= r * r) return { side: "A", v: i };
      const b = state.ptsB[i];
      const dx2 = x - b.x;
      const dy2 = y - b.y;
      if (dx2 * dx2 + dy2 * dy2 <= r * r) return { side: "B", v: i };
    }
    return null;
  }

  function applyMove(side, v) {
    if (state.over) return;
    if (state.round >= state.rounds) return;

    const pickedSide = side;
    const pickedV = v;
    const resp = bestResponse(
      state.gA,
      state.gB,
      pickedSide,
      pickedV,
      state.mapAtoB,
      state.mapBtoA
    );

    const freqBase = 160 + (pickedV / Math.max(1, state.n - 1)) * 540;
    if (!resp.ok) {
      state.over = true;
      state.winner = "Spoiler";
      state.lastPick = { side: pickedSide, v: pickedV, reply: null };
      state.flash = 1;
      setMessage("No reply. You broke it.");
      ping(freqBase * 0.6, 0.22, "sawtooth");
      ui.score.textContent = `${state.round} / ${state.rounds} (end)`;
      return;
    }

    const otherSide = pickedSide === "A" ? "B" : "A";
    const replyV = resp.v;

    if (pickedSide === "A") {
      state.mapAtoB.set(pickedV, replyV);
      state.mapBtoA.set(replyV, pickedV);
    } else {
      state.mapBtoA.set(pickedV, replyV);
      state.mapAtoB.set(replyV, pickedV);
    }

    state.round++;
    state.lastPick = { side: pickedSide, v: pickedV, reply: { side: otherSide, v: replyV, forced: resp.forced } };
    state.flash = 0.55;
    setScore();

    if (state.round >= state.rounds) {
      state.over = true;
      state.winner = "Duplicator";
      setMessage("Held for all rounds. It stays ambiguous.");
      ping(440, 0.12, "triangle");
      ping(660, 0.12, "triangle");
      return;
    }

    setMessage(resp.forced ? "Forced reply." : "Replied.");
    ping(freqBase * 1.25, 0.11, resp.forced ? "triangle" : "sine");
  }

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    const t = performance.now() * 0.001;
    const flash = clamp(state.flash, 0, 1);
    state.flash = Math.max(0, state.flash - 0.03);

    const bg0 = "#070812";
    const bg1 = "#05060f";
    ctx.fillStyle = bg0;
    ctx.fillRect(0, 0, w, h);

    const gx = w * 0.5;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "rgba(120,110,255,0.10)");
    grad.addColorStop(0.5, "rgba(15,15,30,0.0)");
    grad.addColorStop(1, "rgba(40,220,255,0.08)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // middle seam
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();

    function drawGraph(g, pts, label) {
      if (!g) return;
      let dMin = Infinity;
      let dMax = -Infinity;
      for (let i = 0; i < g.n; i++) {
        dMin = Math.min(dMin, g.deg[i]);
        dMax = Math.max(dMax, g.deg[i]);
      }

      // edges
      ctx.lineWidth = 1;
      for (let i = 0; i < g.edges.length; i++) {
        const [u, v] = g.edges[i];
        const pu = pts[u];
        const pv = pts[v];
        const wobble = 0.5 + 0.5 * Math.sin(t * 0.8 + (u + v) * 0.33);
        ctx.strokeStyle = `rgba(255,255,255,${0.06 + 0.05 * wobble})`;
        ctx.beginPath();
        ctx.moveTo(pu.x, pu.y);
        ctx.lineTo(pv.x, pv.y);
        ctx.stroke();
      }

      // nodes
      for (let i = 0; i < g.n; i++) {
        const p = pts[i];
        const c = colorFor(g.deg[i], dMin, dMax);
        const pulse = 1 + 0.03 * Math.sin(t * 2.2 + i * 0.9);
        const r = 7.2 * pulse;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // label
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const x0 = Math.min(...pts.map((p) => p.x)) - 6;
      const y0 = Math.min(...pts.map((p) => p.y)) - 24;
      ctx.fillText(label, x0, y0);
    }

    drawGraph(state.gA, state.ptsA, "A");
    drawGraph(state.gB, state.ptsB, "B");

    // mapping lines
    ctx.lineWidth = 2;
    for (const [a, b] of state.mapAtoB.entries()) {
      const pa = state.ptsA[a];
      const pb = state.ptsB[b];
      const wv = 0.5 + 0.5 * Math.sin(t * 1.1 + a * 0.6);
      ctx.strokeStyle = `rgba(160,140,255,${0.10 + 0.14 * wv})`;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      const mx = (pa.x + pb.x) * 0.5;
      const my = (pa.y + pb.y) * 0.5 + 18 * Math.sin(t * 0.7 + a);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.stroke();
    }

    // last pick highlight
    if (state.lastPick) {
      const pick = state.lastPick;
      const p0 = pick.side === "A" ? state.ptsA[pick.v] : state.ptsB[pick.v];
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * flash})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, 15, 0, TAU);
      ctx.stroke();

      if (pick.reply) {
        const p1 =
          pick.reply.side === "A"
            ? state.ptsA[pick.reply.v]
            : state.ptsB[pick.reply.v];
        ctx.strokeStyle = pick.reply.forced
          ? `rgba(40,220,255,${0.35 + 0.25 * flash})`
          : `rgba(140,120,255,${0.35 + 0.25 * flash})`;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 15, 0, TAU);
        ctx.stroke();
      }
    }

    // soft vignette
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    vg.addColorStop(0, "rgba(0,0,0,0.0)");
    vg.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    requestAnimationFrame(draw);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("fdj-arw-v1");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.n === "number") state.n = clamp(p.n, 6, 26);
      if (typeof p.rounds === "number") state.rounds = clamp(p.rounds, 2, 12);
      if (typeof p.sameEdges === "boolean") state.sameEdges = p.sameEdges;
      if (typeof p.seed === "number") state.seed = p.seed >>> 0;
    } catch {
      // ignore
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        "fdj-arw-v1",
        JSON.stringify({
          n: state.n,
          rounds: state.rounds,
          sameEdges: state.sameEdges,
          seed: state.seed >>> 0,
        })
      );
    } catch {
      // ignore
    }
  }

  function syncUi() {
    ui.nodes.value = String(state.n);
    ui.nodesVal.textContent = String(state.n);
    ui.rounds.value = String(state.rounds);
    ui.roundsVal.textContent = String(state.rounds);
    ui.sameEdges.checked = state.sameEdges;
    setScore();
  }

  function boot() {
    resize();
    loadPrefs();
    syncUi();
    reset(0);
    resize();
    relayout();
    draw();
  }

  ui.newGame.addEventListener("click", () => reset(1));
  ui.nodes.addEventListener("input", () => {
    state.n = Number(ui.nodes.value);
    ui.nodesVal.textContent = String(state.n);
    reset(2);
  });
  ui.rounds.addEventListener("input", () => {
    state.rounds = Number(ui.rounds.value);
    ui.roundsVal.textContent = String(state.rounds);
    reset(3);
  });
  ui.sameEdges.addEventListener("change", () => {
    state.sameEdges = !!ui.sameEdges.checked;
    reset(4);
  });

  canvas.addEventListener("pointerdown", (ev) => {
    ensureAudio();
    if (audio && audio.state === "suspended") audio.resume().catch(() => {});

    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hit = pickFromPoint(x, y);
    if (!hit) return;
    applyMove(hit.side, hit.v);
  });

  // keep layout consistent even if CSS changes size
  new ResizeObserver(() => {
    resize();
    relayout();
  }).observe(canvas);

  boot();
})();
