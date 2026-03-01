(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const els = {
    canvas: $("#c"),
    hud: $("#hud"),
    status: $("#status"),
    truthBadge: $("#truthBadge"),
    explain: $("#explain"),
    sentence: $("#sentence"),
    n: $("#n"),
    nVal: $("#nVal"),
    p: $("#p"),
    pVal: $("#pVal"),
    seed: $("#seed"),
    shuffle: $("#shuffle"),
    animate: $("#animate"),
    sound: $("#sound"),
    regen: $("#regen"),
  };

  const STORE_KEY = "qy3-0u1.witnessFinder.v1";
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          n: s.n,
          p: s.p,
          seed: s.seed >>> 0,
          sentence: s.sentence,
          animate: !!s.animate,
          sound: !!s.sound,
        }),
      );
    } catch {
      // ignore storage errors
    }
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toSeedInt(str) {
    const s = String(str || "").trim();
    if (!s) return 1;
    const num = Number(s);
    if (Number.isFinite(num)) return (Math.floor(num) >>> 0) || 1;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 1;
  }

  function formatPct(p) {
    return `${Math.round(p * 100)}%`;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function pickNode(nodes, x, y, rPx) {
    const r2 = rPx * rPx;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const d2 = dist2(x, y, nodes[i].x, nodes[i].y);
      if (d2 <= r2 && d2 < bestD2) {
        best = i;
        bestD2 = d2;
      }
    }
    return best;
  }

  function edgeKey(i, j) {
    return `${i},${j}`;
  }

  function generateRelation(n, p, seed) {
    const rand = mulberry32(seed);
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    const out = new Uint16Array(n);
    const inn = new Uint16Array(n);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const bit = rand() < p ? 1 : 0;
        adj[i][j] = bit;
        out[i] += bit;
        inn[j] += bit;
      }
    }
    return { adj, out, inn };
  }

  function evalSentence(kind, model, focus) {
    const { adj, out, inn } = model;
    const n = adj.length;
    const hiNodes = new Set();
    const hiEdges = new Set();
    const addEdge = (i, j) => hiEdges.add(edgeKey(i, j));

    const pickWitnessOut = (x) => {
      for (let y = 0; y < n; y++) if (adj[x][y]) return y;
      return -1;
    };
    const pickWitnessIn = (x) => {
      for (let y = 0; y < n; y++) if (adj[y][x]) return y;
      return -1;
    };

    if (kind === "allHaveOut") {
      for (let x = 0; x < n; x++) {
        if (out[x] === 0) {
          hiNodes.add(x);
          return {
            truth: false,
            short: "FALSE",
            explain: `x = ${x} has no outgoing edges.`,
            hiNodes,
            hiEdges,
          };
        }
      }
      const fx = focus >= 0 ? focus : 0;
      const y = pickWitnessOut(fx);
      if (y >= 0) {
        hiNodes.add(fx);
        hiNodes.add(y);
        addEdge(fx, y);
      }
      return {
        truth: true,
        short: "TRUE",
        explain: y >= 0 ? `For x = ${fx}, a witness is y = ${y}.` : "Every node has an outgoing edge.",
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "allHaveIn") {
      for (let x = 0; x < n; x++) {
        if (inn[x] === 0) {
          hiNodes.add(x);
          return {
            truth: false,
            short: "FALSE",
            explain: `x = ${x} has no incoming edges.`,
            hiNodes,
            hiEdges,
          };
        }
      }
      const fx = focus >= 0 ? focus : 0;
      const y = pickWitnessIn(fx);
      if (y >= 0) {
        hiNodes.add(fx);
        hiNodes.add(y);
        addEdge(y, fx);
      }
      return {
        truth: true,
        short: "TRUE",
        explain: y >= 0 ? `For x = ${fx}, a witness is y = ${y}.` : "Every node has an incoming edge.",
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "hasSource") {
      let best = 0;
      for (let x = 0; x < n; x++) {
        if (out[x] > out[best]) best = x;
        if (out[x] === n) {
          hiNodes.add(x);
          for (let y = 0; y < n; y++) addEdge(x, y);
          return {
            truth: true,
            short: "TRUE",
            explain: `x = ${x} points to everyone.`,
            hiNodes,
            hiEdges,
          };
        }
      }
      hiNodes.add(best);
      return {
        truth: false,
        short: "FALSE",
        explain: `No node points to everyone. Best is x = ${best} with outdegree ${out[best]}.`,
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "hasSink") {
      let best = 0;
      for (let x = 0; x < n; x++) {
        if (inn[x] > inn[best]) best = x;
        if (inn[x] === n) {
          hiNodes.add(x);
          for (let y = 0; y < n; y++) addEdge(y, x);
          return {
            truth: true,
            short: "TRUE",
            explain: `x = ${x} receives from everyone.`,
            hiNodes,
            hiEdges,
          };
        }
      }
      hiNodes.add(best);
      return {
        truth: false,
        short: "FALSE",
        explain: `No node receives from everyone. Best is x = ${best} with indegree ${inn[best]}.`,
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "symmetric") {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (adj[x][y] !== adj[y][x]) {
            hiNodes.add(x);
            hiNodes.add(y);
            addEdge(x, y);
            addEdge(y, x);
            return {
              truth: false,
              short: "FALSE",
              explain: `x = ${x}, y = ${y} break symmetry.`,
              hiNodes,
              hiEdges,
            };
          }
        }
      }
      if (focus >= 0) hiNodes.add(focus);
      return {
        truth: true,
        short: "TRUE",
        explain: "Every edge is paired with its reverse.",
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "irreflexive") {
      for (let x = 0; x < n; x++) {
        if (adj[x][x]) {
          hiNodes.add(x);
          addEdge(x, x);
          return {
            truth: false,
            short: "FALSE",
            explain: `x = ${x} has a loop R(x,x).`,
            hiNodes,
            hiEdges,
          };
        }
      }
      return {
        truth: true,
        short: "TRUE",
        explain: "No node has a loop.",
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "has3cycle") {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (y === x || !adj[x][y]) continue;
          for (let z = 0; z < n; z++) {
            if (z === x || z === y) continue;
            if (adj[y][z] && adj[z][x]) {
              hiNodes.add(x);
              hiNodes.add(y);
              hiNodes.add(z);
              addEdge(x, y);
              addEdge(y, z);
              addEdge(z, x);
              return {
                truth: true,
                short: "TRUE",
                explain: `A 3-cycle: ${x} → ${y} → ${z} → ${x}.`,
                hiNodes,
                hiEdges,
              };
            }
          }
        }
      }
      return {
        truth: false,
        short: "FALSE",
        explain: "No 3-cycle was found.",
        hiNodes,
        hiEdges,
      };
    }

    if (kind === "hasIsolated") {
      for (let x = 0; x < n; x++) {
        if (out[x] === 0 && inn[x] === 0) {
          hiNodes.add(x);
          return {
            truth: true,
            short: "TRUE",
            explain: `x = ${x} is isolated.`,
            hiNodes,
            hiEdges,
          };
        }
      }
      let best = 0;
      let bestScore = Infinity;
      for (let x = 0; x < n; x++) {
        const score = out[x] + inn[x];
        if (score < bestScore) {
          bestScore = score;
          best = x;
        }
      }
      hiNodes.add(best);
      return {
        truth: false,
        short: "FALSE",
        explain: `No isolated node. Closest is x = ${best} with degree ${bestScore}.`,
        hiNodes,
        hiEdges,
      };
    }

    return {
      truth: false,
      short: "FALSE",
      explain: "Unknown sentence.",
      hiNodes,
      hiEdges,
    };
  }

  const audio = {
    ctx: null,
    master: null,
    enabled: false,
  };

  function ensureAudio() {
    if (!audio.enabled) return false;
    if (audio.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.18;
      audio.master.connect(audio.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function pingSound(seed, truth) {
    if (!audio.enabled) return;
    if (!ensureAudio()) return;

    const ctx = audio.ctx;
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const t0 = ctx.currentTime + 0.01;
    const base = 140 + ((seed >>> 0) % 180);
    const scale = truth ? [1, 5 / 4, 3 / 2] : [1, 6 / 5, 3 / 2];

    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = k === 2 ? "sine" : "triangle";
      o.frequency.setValueAtTime(base * scale[k], t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22 / (k + 1), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g);
      g.connect(audio.master);
      o.start(t0);
      o.stop(t0 + 0.25);
    }
  }

  const state = {
    n: 14,
    p: 0.22,
    seed: 1,
    sentence: "allHaveOut",
    animate: false,
    sound: false,
    pinned: -1,
    hover: -1,
  };

  const saved = loadSettings();
  if (saved) {
    state.n = clamp(Number(saved.n) || state.n, 2, 36);
    state.p = clamp(Number(saved.p) || state.p, 0, 1);
    state.seed = toSeedInt(saved.seed);
    state.sentence = String(saved.sentence || state.sentence);
    state.animate = !!saved.animate;
    state.sound = !!saved.sound;
  } else {
    state.seed = (Math.floor(Math.random() * 1e9) >>> 0) || 1;
  }

  function applyStateToUI() {
    els.n.value = String(state.n);
    els.nVal.textContent = String(state.n);
    els.p.value = String(Math.round(state.p * 100));
    els.pVal.textContent = formatPct(state.p);
    els.seed.value = String(state.seed >>> 0);
    els.sentence.value = state.sentence;
    els.animate.checked = state.animate;
    els.sound.checked = state.sound;
  }

  let model = null;
  let verdict = null;
  let nodes = [];

  const ctx2d = els.canvas.getContext("2d", { alpha: true, desynchronized: true });

  function resizeCanvas() {
    const rect = els.canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    els.canvas.width = Math.floor(rect.width * dpr);
    els.canvas.height = Math.floor(rect.height * dpr);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildNodes(w, h, t) {
    const n = state.n;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.38;
    const wob = state.animate ? 0.08 : 0;
    const twist = state.animate ? 0.32 * Math.sin(t * 0.0006) : 0;

    const base = (Math.PI * 2) / n;
    nodes = new Array(n);
    for (let i = 0; i < n; i++) {
      const deg = model ? model.out[i] + model.inn[i] : 0;
      const local = wob * Math.sin(t * 0.001 + i * 1.7 + deg * 0.06);
      const a = i * base + twist + local;
      nodes[i] = {
        i,
        x: cx + r * Math.cos(a),
        y: cy + r * Math.sin(a),
      };
    }
  }

  function drawArrow(x0, y0, x1, y1, color, width, alpha) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    const bend = 18;
    const cx = (x0 + x1) * 0.5 + px * bend;
    const cy = (y0 + y1) * 0.5 + py * bend;

    ctx2d.globalAlpha = alpha;
    ctx2d.strokeStyle = color;
    ctx2d.lineWidth = width;
    ctx2d.beginPath();
    ctx2d.moveTo(x0, y0);
    ctx2d.quadraticCurveTo(cx, cy, x1, y1);
    ctx2d.stroke();

    const t = 0.72;
    const qx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const qy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    const qdx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
    const qdy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
    const qlen = Math.hypot(qdx, qdy) || 1;
    const vx = qdx / qlen;
    const vy = qdy / qlen;

    const ah = 7;
    const aw = 5.5;
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    ctx2d.moveTo(qx + vx * ah, qy + vy * ah);
    ctx2d.lineTo(qx - vx * ah + -vy * aw, qy - vy * ah + vx * aw);
    ctx2d.lineTo(qx - vx * ah + vy * aw, qy - vy * ah + -vx * aw);
    ctx2d.closePath();
    ctx2d.fill();
  }

  function drawLoop(x, y, color, width, alpha) {
    ctx2d.globalAlpha = alpha;
    ctx2d.strokeStyle = color;
    ctx2d.lineWidth = width;
    ctx2d.beginPath();
    ctx2d.arc(x + 12, y - 12, 12, Math.PI * 0.2, Math.PI * 1.9);
    ctx2d.stroke();
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    ctx2d.moveTo(x + 19, y - 21);
    ctx2d.lineTo(x + 32, y - 20);
    ctx2d.lineTo(x + 25, y - 9);
    ctx2d.closePath();
    ctx2d.fill();
  }

  function draw(t) {
    const w = els.canvas.clientWidth;
    const h = els.canvas.clientHeight;
    buildNodes(w, h, t);

    ctx2d.clearRect(0, 0, w, h);
    ctx2d.globalCompositeOperation = "source-over";

    const dimEdge = "rgba(170,176,214,.18)";
    const hotEdge = "rgba(121,230,200,.85)";
    const badEdge = "rgba(255,107,107,.85)";
    const nodeFill = "rgba(233,236,255,.10)";
    const nodeStroke = "rgba(170,176,214,.35)";
    const hotNode = "rgba(121,230,200,.85)";
    const badNode = "rgba(255,107,107,.85)";

    const focus = state.pinned >= 0 ? state.pinned : state.hover;
    const hiNodes = verdict ? verdict.hiNodes : new Set();
    const hiEdges = verdict ? verdict.hiEdges : new Set();

    // Edges
    if (model) {
      const n = state.n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!model.adj[i][j]) continue;
          const key = edgeKey(i, j);
          const isHi = hiEdges && hiEdges.has(key);
          const isFocus = focus >= 0 && (i === focus || j === focus);
          const alpha = isHi ? 0.95 : isFocus ? 0.38 : 0.16;
          const width = isHi ? 2.0 : isFocus ? 1.4 : 1.0;
          const color = verdict && verdict.truth ? hotEdge : badEdge;
          const stroke = isHi ? color : dimEdge;
          const a = nodes[i];
          const b = nodes[j];
          if (i === j) {
            drawLoop(a.x, a.y, isHi ? stroke : dimEdge, width, alpha);
          } else {
            const pad = 10;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const x0 = a.x + (dx / len) * pad;
            const y0 = a.y + (dy / len) * pad;
            const x1 = b.x - (dx / len) * pad;
            const y1 = b.y - (dy / len) * pad;
            drawArrow(x0, y0, x1, y1, stroke, width, alpha);
          }
        }
      }
    }

    // Nodes
    const r = 9.5;
    for (let i = 0; i < nodes.length; i++) {
      const n0 = nodes[i];
      const isHi = hiNodes && hiNodes.has(i);
      const isPinned = state.pinned === i;
      const isHover = state.hover === i;
      const isFocus = isPinned || isHover;
      const outline = isHi ? (verdict && verdict.truth ? hotNode : badNode) : nodeStroke;
      const fill = isHi ? "rgba(233,236,255,.14)" : nodeFill;

      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = fill;
      ctx2d.strokeStyle = outline;
      ctx2d.lineWidth = isFocus ? 2.2 : 1.2;

      ctx2d.beginPath();
      ctx2d.arc(n0.x, n0.y, r + (isPinned ? 1.5 : 0), 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();

      ctx2d.fillStyle = isHi ? outline : "rgba(233,236,255,.78)";
      ctx2d.font = isFocus ? "12px " + getComputedStyle(document.documentElement).fontFamily : "11px " + getComputedStyle(document.documentElement).fontFamily;
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(String(i), n0.x, n0.y);
    }

    drawHud();
  }

  function drawHud() {
    const i = state.pinned >= 0 ? state.pinned : state.hover;
    if (!model || i < 0) {
      els.hud.classList.remove("show");
      els.hud.textContent = "";
      return;
    }
    const out = model.out[i];
    const inn = model.inn[i];
    const bits = [];
    bits.push(`x = ${i}`);
    bits.push(`out: ${out}`);
    bits.push(`in: ${inn}`);
    if (state.pinned >= 0) bits.push("pinned");

    const wOut = (() => {
      for (let y = 0; y < state.n; y++) if (model.adj[i][y]) return y;
      return -1;
    })();
    const wIn = (() => {
      for (let y = 0; y < state.n; y++) if (model.adj[y][i]) return y;
      return -1;
    })();
    if (wOut >= 0) bits.push(`first out: ${i} → ${wOut}`);
    if (wIn >= 0) bits.push(`first in: ${wIn} → ${i}`);

    els.hud.textContent = bits.join("  |  ");
    els.hud.classList.add("show");
  }

  function recompute() {
    model = generateRelation(state.n, state.p, state.seed);
    const focus = state.pinned >= 0 ? state.pinned : state.hover;
    verdict = evalSentence(state.sentence, model, focus);

    els.truthBadge.textContent = verdict.short;
    els.truthBadge.classList.toggle("ok", !!verdict.truth);
    els.truthBadge.classList.toggle("no", !verdict.truth);
    els.explain.textContent = verdict.explain;

    saveSettings(state);
    pingSound(state.seed, verdict.truth);
  }

  function shuffleSeed() {
    const r = (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
    state.seed = r;
    els.seed.value = String(r);
  }

  function syncFromUI() {
    state.n = clamp(parseInt(els.n.value, 10) || state.n, 2, 36);
    state.p = clamp((parseInt(els.p.value, 10) || 0) / 100, 0, 1);
    state.seed = toSeedInt(els.seed.value);
    state.sentence = els.sentence.value;
    state.animate = !!els.animate.checked;
    state.sound = !!els.sound.checked;
    audio.enabled = state.sound;

    els.nVal.textContent = String(state.n);
    els.pVal.textContent = formatPct(state.p);
  }

  function canvasPoint(ev) {
    const rect = els.canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  function onMove(ev) {
    if (!nodes.length) return;
    const { x, y } = canvasPoint(ev);
    const r = 18;
    const hit = pickNode(nodes, x, y, r);
    state.hover = hit;
  }

  function onClick(ev) {
    if (!nodes.length) return;
    const { x, y } = canvasPoint(ev);
    const hit = pickNode(nodes, x, y, 20);
    if (hit < 0) {
      state.pinned = -1;
    } else {
      state.pinned = state.pinned === hit ? -1 : hit;
    }
    recompute();
  }

  function hookUI() {
    els.n.addEventListener("input", () => {
      syncFromUI();
      recompute();
    });
    els.p.addEventListener("input", () => {
      syncFromUI();
      recompute();
    });
    els.seed.addEventListener("change", () => {
      syncFromUI();
      recompute();
    });
    els.sentence.addEventListener("change", () => {
      syncFromUI();
      recompute();
    });
    els.animate.addEventListener("change", () => {
      syncFromUI();
      saveSettings(state);
    });
    els.sound.addEventListener("change", () => {
      syncFromUI();
      if (audio.enabled) ensureAudio();
      saveSettings(state);
    });
    els.shuffle.addEventListener("click", () => {
      shuffleSeed();
      syncFromUI();
      recompute();
    });
    els.regen.addEventListener("click", () => {
      syncFromUI();
      recompute();
    });

    els.canvas.addEventListener("mousemove", onMove, { passive: true });
    els.canvas.addEventListener("mouseleave", () => {
      state.hover = -1;
    });
    els.canvas.addEventListener("click", onClick);

    window.addEventListener("resize", () => {
      resizeCanvas();
    });
  }

  let raf = 0;
  function loop(t) {
    draw(t);
    raf = window.requestAnimationFrame(loop);
  }

  function start() {
    applyStateToUI();
    audio.enabled = state.sound;
    resizeCanvas();
    hookUI();
    recompute();
    raf = window.requestAnimationFrame(loop);
  }

  start();
})();
