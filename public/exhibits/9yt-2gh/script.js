(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const statusEl = $("status");
  const roleEl = /** @type {HTMLSelectElement} */ ($("role"));
  const nEl = /** @type {HTMLInputElement} */ ($("n"));
  const densityEl = /** @type {HTMLInputElement} */ ($("density"));
  const colorsEl = /** @type {HTMLInputElement} */ ($("colors"));
  const roundsEl = /** @type {HTMLInputElement} */ ($("rounds"));
  const similarityEl = /** @type {HTMLInputElement} */ ($("similarity"));

  const nValEl = $("nVal");
  const densityValEl = $("densityVal");
  const colorsValEl = $("colorsVal");
  const roundsValEl = $("roundsVal");
  const similarityValEl = $("similarityVal");

  const regenBtn = /** @type {HTMLButtonElement} */ ($("regen"));
  const restartBtn = /** @type {HTMLButtonElement} */ ($("restart"));
  const undoBtn = /** @type {HTMLButtonElement} */ ($("undo"));
  const hintBtn = /** @type {HTMLButtonElement} */ ($("hint"));

  const LS_KEY = "mt-9yt-2gh-v1";

  /** @param {number} x */
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  /** @param {number} a @param {number} b @param {number} t */
  const lerp = (a, b, t) => a + (b - a) * t;

  /** @param {number} seed */
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {string} s */
  function hashStringToSeed(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function randomSeed() {
    try {
      const u = new Uint32Array(1);
      crypto.getRandomValues(u);
      return u[0] >>> 0;
    } catch {
      return (Math.floor(Math.random() * 2 ** 32) >>> 0) >>> 0;
    }
  }

  /** @param {number} j */
  const bit = (j) => (1 << j) >>> 0;

  /**
   * @typedef {{ n:number, adj: Uint32Array, color: Uint8Array }} Graph
   */

  /**
   * @param {Graph} g
   * @param {number} i
   * @param {number} j
   */
  function hasEdge(g, i, j) {
    return (g.adj[i] & bit(j)) !== 0;
  }

  /**
   * @param {Graph} g
   * @param {number} i
   * @param {number} j
   */
  function toggleEdge(g, i, j) {
    const mI = bit(j);
    const mJ = bit(i);
    g.adj[i] = (g.adj[i] ^ mI) >>> 0;
    g.adj[j] = (g.adj[j] ^ mJ) >>> 0;
  }

  /**
   * @param {number} n
   * @param {number} density
   * @param {number} colors
   * @param {() => number} rng
   * @returns {Graph}
   */
  function makeRandomGraph(n, density, colors, rng) {
    const adj = new Uint32Array(n);
    for (let i = 0; i < n; i++) adj[i] = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < density) {
          adj[i] = (adj[i] | bit(j)) >>> 0;
          adj[j] = (adj[j] | bit(i)) >>> 0;
        }
      }
    }
    const color = new Uint8Array(n);
    for (let i = 0; i < n; i++) color[i] = Math.floor(rng() * colors) % colors;
    return { n, adj, color };
  }

  /**
   * @param {number} n
   * @param {() => number} rng
   */
  function randomPermutation(n, rng) {
    const a = new Int16Array(n);
    for (let i = 0; i < n; i++) a[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /**
   * Make a right graph as a noisy permuted copy of left.
   * @param {Graph} left
   * @param {number} density
   * @param {number} colors
   * @param {number} similarity
   * @param {() => number} rng
   * @returns {{ right: Graph, hiddenPerm: Int16Array }}
   */
  function makeNoisyCopy(left, density, colors, similarity, rng) {
    const n = left.n;
    const perm = randomPermutation(n, rng);
    const right = makeRandomGraph(n, 0, colors, rng);

    for (let i = 0; i < n; i++) {
      right.color[perm[i]] = left.color[i];
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (hasEdge(left, i, j)) {
          const a = perm[i];
          const b = perm[j];
          right.adj[a] = (right.adj[a] | bit(b)) >>> 0;
          right.adj[b] = (right.adj[b] | bit(a)) >>> 0;
        }
      }
    }

    const noiseEdge = clamp01((1 - similarity) * 0.55);
    const noiseColor = clamp01((1 - similarity) * 0.45);

    for (let i = 0; i < n; i++) {
      if (rng() < noiseColor) right.color[i] = Math.floor(rng() * colors) % colors;
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < noiseEdge) toggleEdge(right, i, j);
      }
    }

    // Optionally add some randomness so low similarity does not look like a scrambled copy.
    const extra = clamp01((0.35 - similarity) * 1.8);
    if (extra > 0) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rng() < extra * 0.18) {
            const want = rng() < density;
            const have = hasEdge(right, i, j);
            if (want !== have) toggleEdge(right, i, j);
          }
        }
      }
    }

    return { right, hiddenPerm: perm };
  }

  const palette = [
    "#70D6FF",
    "#B28DFF",
    "#FF70A6",
    "#FFD670",
    "#9BFFB6",
    "#7AE7C7",
  ];

  /** @typedef {"L"|"R"} Side */
  /** @typedef {"duplicator"|"spoiler"|"free"} Role */

  /**
   * @typedef {{
   *  side: Side,
   *  node: number
   * }} Pick
   */

  /**
   * @typedef {{
   *  role: Role,
   *  n: number,
   *  density: number,
   *  colors: number,
   *  rounds: number,
   *  similarity: number,
   *  seed: number
   * }} Settings
   */

  /**
   * @typedef {{
   *  left: Graph,
   *  right: Graph,
   *  mapL: Int16Array,
   *  mapR: Int16Array,
   *  round: number,
   *  maxRounds: number,
   *  pendingPick: Pick | null,
   *  selected: Pick | null,
   *  hint: Pick | null,
   *  winner: "none"|"spoiler"|"duplicator",
   *  lastMsg: string,
   *  history: any[],
   *  hiddenPerm: Int16Array | null
   * }} State
   */

  /** @type {Settings} */
  let settings = loadSettings();

  /** @type {State} */
  let state = makeNewState(settings);

  const view = {
    w: 0,
    h: 0,
    dpr: 1,
    leftPos: /** @type {{x:number,y:number}[]} */ ([]),
    rightPos: /** @type {{x:number,y:number}[]} */ ([]),
    hover: /** @type {Pick | null} */ (null),
    t0: performance.now(),
  };

  function loadSettings() {
    const fallback = {
      role: "duplicator",
      n: 10,
      density: 0.28,
      colors: 3,
      rounds: 5,
      similarity: 0.72,
      seed: randomSeed(),
    };
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return fallback;
      const o = JSON.parse(raw);
      const s = {
        role: (o.role === "duplicator" || o.role === "spoiler" || o.role === "free") ? o.role : fallback.role,
        n: Number.isFinite(o.n) ? Math.max(6, Math.min(18, o.n)) : fallback.n,
        density: Number.isFinite(o.density) ? clamp01(o.density) : fallback.density,
        colors: Number.isFinite(o.colors) ? Math.max(2, Math.min(6, o.colors)) : fallback.colors,
        rounds: Number.isFinite(o.rounds) ? Math.max(1, Math.min(10, o.rounds)) : fallback.rounds,
        similarity: Number.isFinite(o.similarity) ? clamp01(o.similarity) : fallback.similarity,
        seed: Number.isFinite(o.seed) ? (o.seed >>> 0) : fallback.seed,
      };
      return s;
    } catch {
      return fallback;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  /** @param {Settings} s */
  function makeNewState(s) {
    const rng = mulberry32(s.seed);
    const left = makeRandomGraph(s.n, s.density, s.colors, rng);
    const { right, hiddenPerm } = makeNoisyCopy(left, s.density, s.colors, s.similarity, rng);

    const mapL = new Int16Array(s.n);
    const mapR = new Int16Array(s.n);
    for (let i = 0; i < s.n; i++) {
      mapL[i] = -1;
      mapR[i] = -1;
    }

    /** @type {State} */
    const st = {
      left,
      right,
      mapL,
      mapR,
      round: 0,
      maxRounds: s.rounds,
      pendingPick: null,
      selected: null,
      hint: null,
      winner: "none",
      lastMsg: "",
      history: [],
      hiddenPerm,
    };
    return st;
  }

  /** @param {State} st */
  function snapshot(st) {
    return {
      mapL: new Int16Array(st.mapL),
      mapR: new Int16Array(st.mapR),
      round: st.round,
      pendingPick: st.pendingPick ? { ...st.pendingPick } : null,
      selected: st.selected ? { ...st.selected } : null,
      hint: st.hint ? { ...st.hint } : null,
      winner: st.winner,
      lastMsg: st.lastMsg,
    };
  }

  /** @param {State} st @param {any} snap */
  function restoreFromSnapshot(st, snap) {
    st.mapL = new Int16Array(snap.mapL);
    st.mapR = new Int16Array(snap.mapR);
    st.round = snap.round;
    st.pendingPick = snap.pendingPick ? { ...snap.pendingPick } : null;
    st.selected = snap.selected ? { ...snap.selected } : null;
    st.hint = snap.hint ? { ...snap.hint } : null;
    st.winner = snap.winner;
    st.lastMsg = snap.lastMsg;
  }

  function setStatus(chips, msg) {
    const chipHtml = chips
      .map((c) => {
        const cls = c.kind ? `chip ${c.kind}` : "chip";
        const text = escapeHtml(c.text);
        return `<span class="${cls}">${text}</span>`;
      })
      .join("");
    statusEl.innerHTML = `${chipHtml}<div class="msg">${escapeHtml(msg)}</div>`;
  }

  /** @param {string} s */
  function escapeHtml(s) {
    return s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  /** @param {Side} side */
  const otherSide = (side) => (side === "L" ? "R" : "L");

  function isMappedL(i) {
    return state.mapL[i] !== -1;
  }
  function isMappedR(i) {
    return state.mapR[i] !== -1;
  }

  /**
   * @param {number} l
   * @param {number} r
   * @returns {{ ok: true } | { ok: false, reason: string }}
   */
  function canAddPair(l, r) {
    if (state.winner !== "none") return { ok: false, reason: "Game is over." };
    if (l < 0 || l >= state.left.n || r < 0 || r >= state.right.n) return { ok: false, reason: "Out of range." };
    if (state.mapL[l] !== -1) return { ok: false, reason: "Left node is already mapped." };
    if (state.mapR[r] !== -1) return { ok: false, reason: "Right node is already mapped." };

    if (state.left.color[l] !== state.right.color[r]) {
      return { ok: false, reason: "Color mismatch." };
    }

    for (let l2 = 0; l2 < state.left.n; l2++) {
      const r2 = state.mapL[l2];
      if (r2 === -1) continue;
      const eL = hasEdge(state.left, l, l2);
      const eR = hasEdge(state.right, r, r2);
      if (eL !== eR) {
        return { ok: false, reason: "Adjacency mismatch with an earlier pair." };
      }
    }

    return { ok: true };
  }

  /**
   * Adds pair, updates round and checks win conditions.
   * @param {number} l
   * @param {number} r
   * @param {string} msg
   */
  function addPair(l, r, msg) {
    state.history.push(snapshot(state));
    state.mapL[l] = r;
    state.mapR[r] = l;
    state.hint = null;
    state.selected = null;

    state.round += 1;
    state.lastMsg = msg;

    if (state.round >= state.maxRounds) {
      state.winner = "duplicator";
      state.pendingPick = null;
      state.lastMsg = "All rounds survived. Duplicator wins.";
      return;
    }

    if (settings.role === "duplicator") {
      state.pendingPick = makeComputerSpoilerPick();
    } else if (settings.role === "spoiler") {
      state.pendingPick = null;
    } else {
      state.pendingPick = null;
    }
  }

  function undo() {
    const snap = state.history.pop();
    if (!snap) return;
    restoreFromSnapshot(state, snap);
    if (settings.role === "duplicator" && state.winner === "none") {
      if (!state.pendingPick && state.round < state.maxRounds) {
        state.pendingPick = makeComputerSpoilerPick();
      }
    }
  }

  /**
   * @param {Pick} pick
   */
  function legalResponsesForPick(pick) {
    const side = pick.side;
    const n = state.left.n;
    const res = [];
    if (side === "L") {
      const l = pick.node;
      for (let r = 0; r < n; r++) {
        if (state.mapR[r] !== -1) continue;
        const ok = canAddPair(l, r);
        if (ok.ok) res.push(r);
      }
      return { responseSide: "R", nodes: res };
    } else {
      const r = pick.node;
      for (let l = 0; l < n; l++) {
        if (state.mapL[l] !== -1) continue;
        const ok = canAddPair(l, r);
        if (ok.ok) res.push(l);
      }
      return { responseSide: "L", nodes: res };
    }
  }

  function makeComputerSpoilerPick() {
    const n = state.left.n;
    // Pick a node that makes the response set small, if possible.
    /** @type {Pick | null} */
    let best = null;
    let bestCount = Infinity;

    const candidates = [];
    for (let i = 0; i < n; i++) {
      if (!isMappedL(i)) candidates.push({ side: "L", node: i });
      if (!isMappedR(i)) candidates.push({ side: "R", node: i });
    }
    // Shuffle lightly by seed and time so it does not feel fixed.
    const rng = mulberry32(hashStringToSeed(String(settings.seed ^ (state.round + 1))) ^ (performance.now() | 0));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = t;
    }

    for (const p of candidates) {
      const lr = legalResponsesForPick(p);
      const cnt = lr.nodes.length;
      if (cnt < bestCount) {
        bestCount = cnt;
        best = p;
        if (bestCount <= 1) break;
      }
    }

    return best || { side: "L", node: 0 };
  }

  /**
   * @param {Pick} pick
   * @returns {Pick | null}
   */
  function computerDuplicatorResponse(pick) {
    const lr = legalResponsesForPick(pick);
    if (lr.nodes.length === 0) return null;
    const rng = mulberry32(hashStringToSeed(`${settings.seed}:${state.round}:${pick.side}:${pick.node}`));
    const idx = Math.floor(rng() * lr.nodes.length);
    return { side: lr.responseSide, node: lr.nodes[idx] };
  }

  function restartGame(keepGraphs) {
    state.history = [];
    state.round = 0;
    state.winner = "none";
    state.pendingPick = null;
    state.selected = null;
    state.hint = null;
    state.lastMsg = "";

    if (!keepGraphs) {
      const s2 = { ...settings, seed: settings.seed };
      state = makeNewState(s2);
    } else {
      const n = state.left.n;
      state.mapL = new Int16Array(n);
      state.mapR = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        state.mapL[i] = -1;
        state.mapR[i] = -1;
      }
      state.maxRounds = settings.rounds;
    }

    if (settings.role === "duplicator") {
      state.pendingPick = makeComputerSpoilerPick();
      state.lastMsg = "Computer picked a node. Respond on the other side.";
    } else if (settings.role === "spoiler") {
      state.lastMsg = "Pick any unmapped node on either side.";
    } else {
      state.lastMsg = "Click a node on one side, then a node on the other side.";
    }
  }

  function regen() {
    settings.seed = randomSeed();
    saveSettings();
    state = makeNewState(settings);
    restartGame(true);
    layout();
  }

  function updateUiFromSettings() {
    roleEl.value = settings.role;
    nEl.value = String(settings.n);
    densityEl.value = String(settings.density);
    colorsEl.value = String(settings.colors);
    roundsEl.value = String(settings.rounds);
    similarityEl.value = String(settings.similarity);

    nValEl.textContent = String(settings.n);
    densityValEl.textContent = settings.density.toFixed(2);
    colorsValEl.textContent = String(settings.colors);
    roundsValEl.textContent = String(settings.rounds);
    similarityValEl.textContent = settings.similarity.toFixed(2);
  }

  function applySettingsFromUi() {
    settings.role = /** @type {Role} */ (roleEl.value);
    settings.n = Math.max(6, Math.min(18, Number(nEl.value)));
    settings.density = clamp01(Number(densityEl.value));
    settings.colors = Math.max(2, Math.min(6, Number(colorsEl.value)));
    settings.rounds = Math.max(1, Math.min(10, Number(roundsEl.value)));
    settings.similarity = clamp01(Number(similarityEl.value));
    saveSettings();
    updateUiFromSettings();
  }

  function statusText() {
    const chips = [
      { text: `Role: ${settings.role === "duplicator" ? "Duplicator" : settings.role === "spoiler" ? "Spoiler" : "Free"}` },
      { text: `Round: ${state.round}/${state.maxRounds}`, kind: "warn" },
    ];
    if (state.winner === "duplicator") chips.push({ text: "Duplicator wins", kind: "good" });
    if (state.winner === "spoiler") chips.push({ text: "Spoiler wins", kind: "bad" });
    const msg = state.lastMsg || defaultMsgForRole();
    setStatus(chips, msg);
  }

  function defaultMsgForRole() {
    if (state.winner !== "none") return "Restart to play again.";
    if (settings.role === "duplicator") return "Respond to the highlighted pick on the other side.";
    if (settings.role === "spoiler") return "Pick a node. The computer will try to respond.";
    return "Build a partial matching and watch the constraints.";
  }

  /**
   * @param {Pick} p
   */
  function pickLabel(p) {
    return `${p.side === "L" ? "Left" : "Right"} ${p.node + 1}`;
  }

  /**
   * @param {Pick} p
   */
  function onPick(p) {
    if (state.winner !== "none") {
      state.lastMsg = "Game is over. Restart to play again.";
      return;
    }

    state.hint = null;

    if (settings.role === "free") {
      handleFreePick(p);
      return;
    }
    if (settings.role === "spoiler") {
      handleSpoilerPick(p);
      return;
    }
    handleDuplicatorPick(p);
  }

  /**
   * @param {Pick} p
   */
  function handleFreePick(p) {
    if (!state.selected) {
      state.selected = p;
      state.lastMsg = `Selected ${pickLabel(p)}. Now pick a node on the other side.`;
      return;
    }
    if (state.selected.side === p.side) {
      state.selected = p;
      state.lastMsg = `Selected ${pickLabel(p)}. Now pick a node on the other side.`;
      return;
    }

    const a = state.selected;
    const l = a.side === "L" ? a.node : p.node;
    const r = a.side === "R" ? a.node : p.node;
    const ok = canAddPair(l, r);
    if (!ok.ok) {
      state.selected = null;
      state.lastMsg = ok.reason;
      state.winner = "spoiler";
      return;
    }
    addPair(l, r, `Added ${pickLabel({ side: "L", node: l })} -> ${pickLabel({ side: "R", node: r })}.`);
  }

  /**
   * @param {Pick} p
   */
  function handleSpoilerPick(p) {
    const n = state.left.n;
    if ((p.side === "L" && isMappedL(p.node)) || (p.side === "R" && isMappedR(p.node))) {
      state.lastMsg = "That node is already mapped.";
      return;
    }
    state.pendingPick = p;
    const reply = computerDuplicatorResponse(p);
    if (!reply) {
      state.winner = "spoiler";
      state.pendingPick = null;
      state.lastMsg = "No legal response. Spoiler wins.";
      return;
    }

    const l = p.side === "L" ? p.node : reply.node;
    const r = p.side === "R" ? p.node : reply.node;
    const ok = canAddPair(l, r);
    if (!ok.ok) {
      state.winner = "spoiler";
      state.pendingPick = null;
      state.lastMsg = ok.reason;
      return;
    }
    addPair(l, r, `Computer responded with ${pickLabel(reply)}.`);
  }

  /**
   * @param {Pick} p
   */
  function handleDuplicatorPick(p) {
    const pick = state.pendingPick;
    if (!pick) {
      state.lastMsg = "Wait for the computer pick, or restart.";
      return;
    }

    if (p.side !== otherSide(pick.side)) {
      state.lastMsg = "Respond on the other side.";
      return;
    }
    if ((p.side === "L" && isMappedL(p.node)) || (p.side === "R" && isMappedR(p.node))) {
      state.lastMsg = "That node is already mapped.";
      return;
    }

    const l = pick.side === "L" ? pick.node : p.node;
    const r = pick.side === "R" ? pick.node : p.node;
    const ok = canAddPair(l, r);
    if (!ok.ok) {
      state.winner = "spoiler";
      state.pendingPick = null;
      state.lastMsg = ok.reason + " Spoiler wins.";
      return;
    }
    state.pendingPick = null;
    addPair(l, r, `Good. Matched ${pickLabel(pick)} with ${pickLabel(p)}.`);
    if (state.winner === "none") {
      state.lastMsg = "Computer picked a node. Respond on the other side.";
    }
  }

  function hint() {
    if (state.winner !== "none") {
      state.lastMsg = "Restart to play again.";
      return;
    }

    if (settings.role === "duplicator") {
      const pick = state.pendingPick;
      if (!pick) {
        state.lastMsg = "No pending pick.";
        return;
      }
      const lr = legalResponsesForPick(pick);
      if (lr.nodes.length === 0) {
        state.lastMsg = "No legal response exists.";
        return;
      }
      const rng = mulberry32(hashStringToSeed(`hint:${settings.seed}:${state.round}`));
      const node = lr.nodes[Math.floor(rng() * lr.nodes.length)];
      state.hint = { side: lr.responseSide, node };
      state.lastMsg = `Hint: ${lr.nodes.length} legal response${lr.nodes.length === 1 ? "" : "s"}. One is highlighted.`;
      return;
    }

    if (settings.role === "spoiler") {
      // Suggest a pick that makes response set small.
      const p = makeComputerSpoilerPick();
      state.hint = p;
      const lr = legalResponsesForPick(p);
      state.lastMsg = `Hint: try ${pickLabel(p)}. It allows ${lr.nodes.length} response${lr.nodes.length === 1 ? "" : "s"}.`;
      return;
    }

    if (settings.role === "free") {
      state.lastMsg = "Hint: build pairs that match colors first. Then watch adjacency among mapped nodes.";
      return;
    }
  }

  // Layout and rendering

  function resizeCanvasToDisplaySize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    view.dpr = dpr;
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      view.w = w;
      view.h = h;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  function layout() {
    resizeCanvasToDisplaySize();
    const n = state.left.n;

    view.leftPos = [];
    view.rightPos = [];

    const pad = 26 * view.dpr;
    const gap = 22 * view.dpr;
    const W = view.w;
    const H = view.h;
    const half = (W - pad * 2 - gap) / 2;

    const leftRect = { x: pad, y: pad, w: half, h: H - pad * 2 };
    const rightRect = { x: pad + half + gap, y: pad, w: half, h: H - pad * 2 };

    const makePos = (rect, phase) => {
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const r = Math.min(rect.w, rect.h) * 0.34;
      const arr = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + phase;
        arr.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      return arr;
    };

    view.leftPos = makePos(leftRect, -0.6);
    view.rightPos = makePos(rightRect, 0.2);
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  function pickFromCanvas(x, y) {
    const n = state.left.n;
    const px = x * view.dpr;
    const py = y * view.dpr;
    const r = 16 * view.dpr;

    /** @type {Pick | null} */
    let best = null;
    let bestD = Infinity;

    const check = (side, arr) => {
      for (let i = 0; i < n; i++) {
        const dx = px - arr[i].x;
        const dy = py - arr[i].y;
        const d = Math.hypot(dx, dy);
        if (d < r && d < bestD) {
          bestD = d;
          best = { side, node: i };
        }
      }
    };

    check("L", view.leftPos);
    check("R", view.rightPos);
    return best;
  }

  function draw(t) {
    resizeCanvasToDisplaySize();
    const W = view.w;
    const H = view.h;
    const dpr = view.dpr;

    ctx.clearRect(0, 0, W, H);

    // Soft vignette
    const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 20 * dpr, W * 0.5, H * 0.45, Math.max(W, H) * 0.65);
    g.addColorStop(0, "#0b1020");
    g.addColorStop(1, "#070a12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle grid
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    const step = 44 * dpr;
    for (let x = (t * 0.01) % step; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = (t * 0.008) % step; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    const pad = 26 * dpr;
    const gap = 22 * dpr;
    const half = (W - pad * 2 - gap) / 2;
    const leftRect = { x: pad, y: pad, w: half, h: H - pad * 2 };
    const rightRect = { x: pad + half + gap, y: pad, w: half, h: H - pad * 2 };

    // Divider
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "rgba(255,255,255,0.20)";
    ctx.lineWidth = 1.5 * dpr;
    ctx.setLineDash([6 * dpr, 8 * dpr]);
    ctx.beginPath();
    ctx.moveTo(leftRect.x + leftRect.w + gap / 2, leftRect.y);
    ctx.lineTo(leftRect.x + leftRect.w + gap / 2, leftRect.y + leftRect.h);
    ctx.stroke();
    ctx.restore();

    // Labels
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `${12 * dpr}px ui-sans-serif, system-ui`;
    ctx.fillText("Left", leftRect.x + 8 * dpr, leftRect.y + 16 * dpr);
    ctx.fillText("Right", rightRect.x + 8 * dpr, rightRect.y + 16 * dpr);
    ctx.restore();

    drawGraph(state.left, view.leftPos, "L", t);
    drawGraph(state.right, view.rightPos, "R", t);

    drawMappings(t);
    drawOverlays(t);
  }

  /**
   * @param {Graph} gph
   * @param {{x:number,y:number}[]} pos
   * @param {Side} side
   * @param {number} t
   */
  function drawGraph(gph, pos, side, t) {
    const n = gph.n;
    const dpr = view.dpr;

    // Edges
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = side === "L" ? "rgba(140,240,255,0.30)" : "rgba(180,140,255,0.30)";
    ctx.lineWidth = 1.2 * dpr;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!hasEdge(gph, i, j)) continue;
        ctx.beginPath();
        ctx.moveTo(pos[i].x, pos[i].y);
        ctx.lineTo(pos[j].x, pos[j].y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Nodes
    for (let i = 0; i < n; i++) {
      const x = pos[i].x;
      const y = pos[i].y;
      const col = palette[gph.color[i] % palette.length];
      const mapped = side === "L" ? isMappedL(i) : isMappedR(i);

      const isHover = view.hover && view.hover.side === side && view.hover.node === i;
      const isPending = state.pendingPick && state.pendingPick.side === side && state.pendingPick.node === i;
      const isHint = state.hint && state.hint.side === side && state.hint.node === i;
      const isSelected = state.selected && state.selected.side === side && state.selected.node === i;

      const pulse = 0.5 + 0.5 * Math.sin((t - view.t0) * 0.004 + i * 0.7);
      const rBase = 11.5 * dpr;
      let r = rBase + (isHover ? 2.0 * dpr : 0);
      if (isPending || isHint || isSelected) r += 2.2 * dpr;

      // Glow
      if (isPending || isHint || isSelected) {
        ctx.save();
        ctx.globalAlpha = isPending ? 0.55 : isHint ? 0.45 : 0.35;
        ctx.fillStyle = isPending ? "rgba(255,211,106,0.35)" : isHint ? "rgba(147,255,182,0.32)" : "rgba(255,255,255,0.18)";
        ctx.beginPath();
        ctx.arc(x, y, r + 8 * dpr + pulse * 2 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Body
      ctx.save();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Inner highlight
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x - 3 * dpr, y - 4 * dpr, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Outline
      ctx.save();
      ctx.lineWidth = (mapped ? 2.4 : 1.2) * dpr;
      ctx.strokeStyle = mapped ? "rgba(147,255,182,0.95)" : "rgba(255,255,255,0.35)";
      if (isPending) ctx.strokeStyle = "rgba(255,211,106,0.95)";
      if (isHint) ctx.strokeStyle = "rgba(140,240,255,0.90)";
      if (isSelected) ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Number label
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = "rgba(0,0,0,0.70)";
      ctx.font = `${11 * dpr}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), x, y + 0.2 * dpr);
      ctx.restore();
    }
  }

  function drawMappings(t) {
    const n = state.left.n;
    const dpr = view.dpr;
    for (let l = 0; l < n; l++) {
      const r = state.mapL[l];
      if (r === -1) continue;
      const a = view.leftPos[l];
      const b = view.rightPos[r];

      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const bend = (b.x - a.x) * 0.12;
      const lift = Math.sin((t - view.t0) * 0.002 + l * 0.6) * 10 * dpr;

      const c1 = { x: midX - bend, y: midY - 32 * dpr + lift };
      const c2 = { x: midX + bend, y: midY + 32 * dpr - lift };

      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.2 * dpr;
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, "rgba(140,240,255,0.80)");
      grad.addColorStop(1, "rgba(180,140,255,0.80)");
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawOverlays(t) {
    const dpr = view.dpr;

    // If Duplicator mode, show a faint instruction arrow toward response side.
    if (settings.role === "duplicator" && state.pendingPick && state.winner === "none") {
      const pick = state.pendingPick;
      const from = pick.side === "L" ? view.leftPos[pick.node] : view.rightPos[pick.node];
      const toSide = otherSide(pick.side);
      const to = toSide === "L" ? view.leftPos[pick.node % view.leftPos.length] : view.rightPos[pick.node % view.rightPos.length];
      const x = lerp(from.x, to.x, 0.65);
      const y = lerp(from.y, to.y, 0.65);

      ctx.save();
      ctx.globalAlpha = 0.30;
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.6 * dpr;
      ctx.setLineDash([7 * dpr, 8 * dpr]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Events

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const p = pickFromCanvas(ev.clientX - rect.left, ev.clientY - rect.top);
    view.hover = p;
  }

  function onPointerLeave() {
    view.hover = null;
  }

  function onClick(ev) {
    const rect = canvas.getBoundingClientRect();
    const p = pickFromCanvas(ev.clientX - rect.left, ev.clientY - rect.top);
    if (!p) return;
    onPick(p);
    statusText();
  }

  function bindInputs() {
    const sync = () => {
      applySettingsFromUi();
      // Updating n/colors changes the graphs. Keep seed so "Generate" is the random button.
      state = makeNewState(settings);
      restartGame(true);
      layout();
      statusText();
    };

    const syncNoRegen = () => {
      applySettingsFromUi();
      state.maxRounds = settings.rounds;
      if (state.round > state.maxRounds) state.round = state.maxRounds;
      if (settings.role !== "duplicator") state.pendingPick = null;
      restartGame(true);
      layout();
      statusText();
    };

    roleEl.addEventListener("change", syncNoRegen);
    roundsEl.addEventListener("input", () => {
      roundsValEl.textContent = String(roundsEl.value);
      syncNoRegen();
    });

    nEl.addEventListener("input", () => {
      nValEl.textContent = String(nEl.value);
    });
    densityEl.addEventListener("input", () => {
      densityValEl.textContent = Number(densityEl.value).toFixed(2);
    });
    colorsEl.addEventListener("input", () => {
      colorsValEl.textContent = String(colorsEl.value);
    });
    similarityEl.addEventListener("input", () => {
      similarityValEl.textContent = Number(similarityEl.value).toFixed(2);
    });

    nEl.addEventListener("change", sync);
    densityEl.addEventListener("change", sync);
    colorsEl.addEventListener("change", sync);
    similarityEl.addEventListener("change", sync);

    regenBtn.addEventListener("click", () => {
      regen();
      statusText();
    });
    restartBtn.addEventListener("click", () => {
      restartGame(true);
      layout();
      statusText();
    });
    undoBtn.addEventListener("click", () => {
      undo();
      statusText();
    });
    hintBtn.addEventListener("click", () => {
      hint();
      statusText();
    });
  }

  function tick(t) {
    draw(t);
    requestAnimationFrame(tick);
  }

  function init() {
    updateUiFromSettings();
    bindInputs();

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("click", onClick);

    const ro = new ResizeObserver(() => {
      layout();
    });
    ro.observe(canvas);

    layout();
    restartGame(true);
    statusText();
    requestAnimationFrame(tick);
  }

  init();
})();
