(() => {
  "use strict";

  const $ = (sel) => /** @type {any} */ (document.querySelector(sel));
  const elSize = $("#size");
  const elSizeVal = $("#sizeVal");
  const elSeed = $("#seed");
  const elAxioms = $("#axioms");
  const elScoreSat = $("#scoreSat");
  const elScoreTot = $("#scoreTot");
  const elStatus = $("#status");
  const elCopy = $("#btnCopy");
  const elCopyMsg = $("#copyMsg");
  const btnRandom = $("#btnRandom");
  const btnSearch = $("#btnSearch");
  const btnStop = $("#btnStop");
  const btnNewSeed = $("#btnNewSeed");
  const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  function xorshift32(seed) {
    let x = (seed | 0) || 1;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    const a = (Math.random() * 0xffffffff) >>> 0;
    const b = (Date.now() & 0xffffffff) >>> 0;
    return (a ^ b) >>> 0;
  }

  function parseSeed(s) {
    const t = String(s ?? "").trim();
    if (!t) return null;
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return (n >>> 0);
  }

  function fmtNode(i) {
    return `x${i}`;
  }

  function makeStructure(n, rng) {
    const P = Array.from({ length: n }, () => rng() < 0.5);
    const f = Array.from({ length: n }, () => Math.floor(rng() * n));
    const R = Array.from({ length: n }, () => Array.from({ length: n }, () => rng() < 0.25));
    return { n, P, f, R };
  }

  function copyStructure(s) {
    return {
      n: s.n,
      P: s.P.slice(),
      f: s.f.slice(),
      R: s.R.map((row) => row.slice()),
    };
  }

  function setAllPinned(pinned, v) {
    for (let i = 0; i < pinned.length; i++) pinned[i] = v;
  }

  const AxiomList = [
    {
      id: "p-nonempty",
      name: "P is nonempty",
      desc: "There exists x with P(x).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) if (s.P[x]) return { ok: true };
        return { ok: false, why: "No element is in P." };
      },
    },
    {
      id: "p-notall",
      name: "P is not everything",
      desc: "There exists x with not P(x).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) if (!s.P[x]) return { ok: true };
        return { ok: false, why: "Every element is in P." };
      },
    },
    {
      id: "p-closed-f",
      name: "P is closed under f",
      desc: "If P(x) then P(f(x)).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          if (s.P[x] && !s.P[s.f[x]]) {
            return { ok: false, why: `Witness: P(${fmtNode(x)}) but not P(f(${fmtNode(x)})) = P(${fmtNode(s.f[x])}).` };
          }
        }
        return { ok: true };
      },
    },
    {
      id: "f-involution",
      name: "f is an involution",
      desc: "f(f(x)) = x for all x.",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          const y = s.f[s.f[x]];
          if (y !== x) return { ok: false, why: `Witness: f(f(${fmtNode(x)})) = ${fmtNode(y)}.` };
        }
        return { ok: true };
      },
    },
    {
      id: "f-nofix",
      name: "f has no fixed points",
      desc: "f(x) is never x.",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          if (s.f[x] === x) return { ok: false, why: `Witness: f(${fmtNode(x)}) = ${fmtNode(x)}.` };
        }
        return { ok: true };
      },
    },
    {
      id: "r-irreflexive",
      name: "R is irreflexive",
      desc: "Not R(x, x) for all x.",
      check: (s) => {
        for (let x = 0; x < s.n; x++) if (s.R[x][x]) return { ok: false, why: `Witness: R(${fmtNode(x)}, ${fmtNode(x)}) is true.` };
        return { ok: true };
      },
    },
    {
      id: "r-symmetric",
      name: "R is symmetric",
      desc: "If R(x, y) then R(y, x).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = 0; y < s.n; y++) {
            if (s.R[x][y] && !s.R[y][x]) return { ok: false, why: `Witness: R(${fmtNode(x)}, ${fmtNode(y)}) but not R(${fmtNode(y)}, ${fmtNode(x)}).` };
          }
        }
        return { ok: true };
      },
    },
    {
      id: "r-antisym",
      name: "R is antisymmetric",
      desc: "If R(x, y) and R(y, x), then x = y.",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = 0; y < s.n; y++) {
            if (x !== y && s.R[x][y] && s.R[y][x]) return { ok: false, why: `Witness: R(${fmtNode(x)}, ${fmtNode(y)}) and R(${fmtNode(y)}, ${fmtNode(x)}).` };
          }
        }
        return { ok: true };
      },
    },
    {
      id: "r-transitive",
      name: "R is transitive",
      desc: "If R(x, y) and R(y, z), then R(x, z).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = 0; y < s.n; y++) {
            if (!s.R[x][y]) continue;
            for (let z = 0; z < s.n; z++) {
              if (s.R[y][z] && !s.R[x][z]) {
                return { ok: false, why: `Witness: R(${fmtNode(x)}, ${fmtNode(y)}) and R(${fmtNode(y)}, ${fmtNode(z)}) but not R(${fmtNode(x)}, ${fmtNode(z)}).` };
              }
            }
          }
        }
        return { ok: true };
      },
    },
    {
      id: "r-total",
      name: "R is total",
      desc: "For x != y, either R(x, y) or R(y, x).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = x + 1; y < s.n; y++) {
            if (!s.R[x][y] && !s.R[y][x]) return { ok: false, why: `Witness: neither R(${fmtNode(x)}, ${fmtNode(y)}) nor R(${fmtNode(y)}, ${fmtNode(x)}).` };
          }
        }
        return { ok: true };
      },
    },
    {
      id: "r-successor",
      name: "Every element has an R-successor",
      desc: "For every x there exists y with R(x, y).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          let ok = false;
          for (let y = 0; y < s.n; y++) if (s.R[x][y]) { ok = true; break; }
          if (!ok) return { ok: false, why: `Witness: no y with R(${fmtNode(x)}, y).` };
        }
        return { ok: true };
      },
    },
    {
      id: "mix-r-respects-f",
      name: "R respects f",
      desc: "If R(x, y) then R(f(x), f(y)).",
      check: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = 0; y < s.n; y++) {
            if (!s.R[x][y]) continue;
            const fx = s.f[x];
            const fy = s.f[y];
            if (!s.R[fx][fy]) {
              return { ok: false, why: `Witness: R(${fmtNode(x)}, ${fmtNode(y)}) but not R(f(${fmtNode(x)}), f(${fmtNode(y)})) = R(${fmtNode(fx)}, ${fmtNode(fy)}).` };
            }
          }
        }
        return { ok: true };
      },
    },
  ];

  function buildAxiomUI(state) {
    elAxioms.innerHTML = "";
    for (const ax of AxiomList) {
      const wrap = document.createElement("label");
      wrap.className = "ax";
      wrap.htmlFor = `ax-${ax.id}`;

      const box = document.createElement("input");
      box.type = "checkbox";
      box.id = `ax-${ax.id}`;
      box.checked = !!state.enabled[ax.id];

      const main = document.createElement("div");
      main.className = "axMain";

      const nm = document.createElement("div");
      nm.className = "axName";
      nm.textContent = ax.name;

      const ds = document.createElement("div");
      ds.className = "axDesc";
      ds.textContent = ax.desc;

      const rs = document.createElement("div");
      rs.className = "axResult maybe";
      rs.id = `axr-${ax.id}`;
      rs.textContent = "";

      main.appendChild(nm);
      main.appendChild(ds);
      main.appendChild(rs);
      wrap.appendChild(box);
      wrap.appendChild(main);

      box.addEventListener("change", () => {
        state.enabled[ax.id] = box.checked;
        saveState(state);
        state.search.requestStop = true;
        updateAll(state);
      });

      elAxioms.appendChild(wrap);
    }
  }

  function enabledAxioms(enabled) {
    const out = [];
    for (const ax of AxiomList) if (enabled[ax.id]) out.push(ax);
    return out;
  }

  function evaluate(s, enabled) {
    const axs = enabledAxioms(enabled);
    let sat = 0;
    const results = new Map();
    for (const ax of axs) {
      const r = ax.check(s);
      results.set(ax.id, r);
      if (r.ok) sat++;
    }
    return { sat, tot: axs.length, results };
  }

  function stableHash(obj) {
    const txt = JSON.stringify(obj);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < txt.length; i++) {
      h ^= txt.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function encodeSetup(state) {
    const payload = {
      n: state.n,
      seed: state.seed >>> 0,
      enabled: state.enabled,
      pinned: state.layout.pinned.map(Boolean),
    };
    const txt = JSON.stringify(payload);
    return btoa(unescape(encodeURIComponent(txt)));
  }

  function decodeSetup(code) {
    const txt = decodeURIComponent(escape(atob(code)));
    return JSON.parse(txt);
  }

  function getUrlSetup() {
    const m = new URLSearchParams(location.search);
    const q = m.get("s");
    return q ? q : null;
  }

  function setUrlSetup(code) {
    const u = new URL(location.href);
    u.searchParams.set("s", code);
    history.replaceState(null, "", u.toString());
  }

  function layoutInit(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.28;
    const pos = [];
    const vel = [];
    const pinned = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      vel.push({ x: 0, y: 0 });
      pinned.push(false);
    }
    return { pos, vel, pinned, drag: null };
  }

  function layoutResize(layout, n, w, h) {
    if (!layout || layout.pos.length !== n) return layoutInit(n, w, h);
    const cx = w / 2, cy = h / 2;
    for (let i = 0; i < n; i++) {
      layout.pos[i].x = clamp(layout.pos[i].x, 10, w - 10);
      layout.pos[i].y = clamp(layout.pos[i].y, 10, h - 10);
    }
    layout.center = { x: cx, y: cy };
    return layout;
  }

  function stepLayout(layout, s, w, h) {
    const n = s.n;
    const pos = layout.pos;
    const vel = layout.vel;
    const pinned = layout.pinned;

    const dt = 1;
    const damping = 0.88;
    const repel = 4200;
    const spring = 0.0032;
    const rest = Math.min(w, h) * 0.22;
    const centerPull = 0.0006;

    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue;
      vel[i].x += (w / 2 - pos[i].x) * centerPull;
      vel[i].y += (h / 2 - pos[i].y) * centerPull;
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.0001) d2 = 0.0001;
        const inv = 1 / Math.sqrt(d2);
        const f = repel * inv * inv;
        const fx = f * dx * inv;
        const fy = f * dy * inv;
        if (!pinned[i]) { vel[i].x -= fx; vel[i].y -= fy; }
        if (!pinned[j]) { vel[j].x += fx; vel[j].y += fy; }
      }
    }

    for (let x = 0; x < n; x++) {
      const y = s.f[x];
      if (y === x) continue;
      const dx = pos[y].x - pos[x].x;
      const dy = pos[y].y - pos[x].y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const k = spring * (dist - rest);
      const fx = k * dx;
      const fy = k * dy;
      if (!pinned[x]) { vel[x].x += fx; vel[x].y += fy; }
      if (!pinned[y]) { vel[y].x -= fx; vel[y].y -= fy; }
    }

    for (let i = 0; i < n; i++) {
      if (pinned[i]) { vel[i].x = 0; vel[i].y = 0; continue; }
      vel[i].x *= damping;
      vel[i].y *= damping;
      pos[i].x += vel[i].x * dt;
      pos[i].y += vel[i].y * dt;
      pos[i].x = clamp(pos[i].x, 18, w - 18);
      pos[i].y = clamp(pos[i].y, 18, h - 18);
    }
  }

  function draw(state) {
    const s = state.struct;
    const layout = state.layout;
    const n = s.n;
    const w = state.canvasW;
    const h = state.canvasH;

    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "rgba(0,0,0,0)");
    bg.addColorStop(1, "rgba(0,0,0,0.10)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pos = layout.pos;

    function arrow(x1, y1, x2, y2, color, width, alpha, curve) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const ox = -ny;
      const oy = nx;

      const pad = 16;
      const ax1 = x1 + nx * pad;
      const ay1 = y1 + ny * pad;
      const ax2 = x2 - nx * pad;
      const ay2 = y2 - ny * pad;

      const bend = curve || 0;
      const cx = (ax1 + ax2) / 2 + ox * bend;
      const cy = (ay1 + ay2) / 2 + oy * bend;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ax1, ay1);
      ctx.quadraticCurveTo(cx, cy, ax2, ay2);
      ctx.stroke();

      const t = 0.86;
      const qx = (1 - t) * (1 - t) * ax1 + 2 * (1 - t) * t * cx + t * t * ax2;
      const qy = (1 - t) * (1 - t) * ay1 + 2 * (1 - t) * t * cy + t * t * ay2;
      const tx = 2 * (1 - t) * (cx - ax1) + 2 * t * (ax2 - cx);
      const ty = 2 * (1 - t) * (cy - ay1) + 2 * t * (ay2 - cy);
      const tdist = Math.sqrt(tx * tx + ty * ty) || 0.001;
      const ux = tx / tdist;
      const uy = ty / tdist;

      const ah = 10;
      const aw = 6;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(ax2 - ux * ah + -uy * aw, ay2 - uy * ah + ux * aw);
      ctx.lineTo(ax2 - ux * ah + uy * aw, ay2 - uy * ah + -ux * aw);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // R edges
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!s.R[x][y]) continue;
        const p1 = pos[x], p2 = pos[y];
        const curve = x === y ? 28 : (x < y ? 10 : -10);
        arrow(p1.x, p1.y, p2.x, p2.y, "rgba(124,212,255,0.55)", 2, 1, curve);
      }
    }

    // f arrows
    for (let x = 0; x < n; x++) {
      const y = s.f[x];
      const p1 = pos[x], p2 = pos[y];
      const curve = x === y ? 30 : (x < y ? -14 : 14);
      arrow(p1.x, p1.y, p2.x, p2.y, "rgba(255,210,107,0.72)", 2.6, 1, curve);
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const r = 13;
      ctx.save();
      ctx.translate(p.x, p.y);

      const isP = !!s.P[i];
      const fill = isP ? "rgba(64,211,156,0.90)" : "rgba(233,238,252,0.12)";
      const stroke = layout.pinned[i] ? "rgba(255,210,107,0.9)" : "rgba(233,238,252,0.35)";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = "rgba(233,238,252,0.92)";
      ctx.font = "12px ui-sans-serif, system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), 0, 0);

      ctx.restore();
    }
  }

  function pickNode(state, x, y) {
    const pos = state.layout.pos;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pos.length; i++) {
      const dx = pos[i].x - x;
      const dy = pos[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return bestD <= 18 * 18 ? best : -1;
  }

  function mutate(s, rng) {
    const t = copyStructure(s);
    const n = t.n;
    const roll = rng();
    if (roll < 0.35) {
      const x = Math.floor(rng() * n);
      t.P[x] = !t.P[x];
      return t;
    }
    if (roll < 0.65) {
      const x = Math.floor(rng() * n);
      t.f[x] = Math.floor(rng() * n);
      return t;
    }
    const x = Math.floor(rng() * n);
    const y = Math.floor(rng() * n);
    t.R[x][y] = !t.R[x][y];
    return t;
  }

  function scoreEval(s, enabled) {
    const axs = enabledAxioms(enabled);
    if (axs.length === 0) return { score: 0, sat: 0, tot: 0, results: new Map() };

    let score = 0;
    const results = new Map();
    for (const ax of axs) {
      const r = ax.check(s);
      results.set(ax.id, r);
      score += r.ok ? 0 : 1;
    }
    return { score, sat: axs.length - score, tot: axs.length, results };
  }

  function updateUI(state, ev) {
    elScoreSat.textContent = String(ev.sat);
    elScoreTot.textContent = String(ev.tot);

    for (const ax of AxiomList) {
      const row = document.getElementById(`axr-${ax.id}`);
      if (!row) continue;
      if (!state.enabled[ax.id]) {
        row.className = "axResult maybe";
        row.textContent = "";
        continue;
      }
      const r = ev.results.get(ax.id);
      if (!r) {
        row.className = "axResult maybe";
        row.textContent = "";
        continue;
      }
      if (r.ok) {
        row.className = "axResult ok";
        row.textContent = "Holds.";
      } else {
        row.className = "axResult no";
        row.textContent = r.why ? r.why : "Fails.";
      }
    }

    const lines = [];
    lines.push(`P has ${state.struct.P.filter(Boolean).length} elements.`);
    let edges = 0;
    for (let x = 0; x < state.struct.n; x++) for (let y = 0; y < state.struct.n; y++) if (state.struct.R[x][y]) edges++;
    lines.push(`R has ${edges} directed edges.`);
    const fixed = state.struct.f.filter((v, i) => v === i).length;
    lines.push(`f has ${fixed} fixed points.`);
    if (state.search.running) lines.push(`Searching: ${state.search.steps} steps, best score ${state.search.bestScore}.`);
    elStatus.textContent = lines.join("\n");
  }

  function resizeCanvas(state) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(360, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.canvasW = w;
    state.canvasH = h;
    state.layout = layoutResize(state.layout, state.struct.n, w, h);
  }

  function saveState(state) {
    try {
      const payload = {
        n: state.n,
        seed: state.seed >>> 0,
        enabled: state.enabled,
        pinned: state.layout?.pinned?.map(Boolean) ?? [],
      };
      localStorage.setItem("mt_2u5_umk_state", JSON.stringify(payload));
    } catch (_) {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem("mt_2u5_umk_state");
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function ensureEnabledObject(obj) {
    const enabled = {};
    for (const ax of AxiomList) enabled[ax.id] = !!(obj && obj[ax.id]);
    return enabled;
  }

  function updateAll(state) {
    const ev = evaluate(state.struct, state.enabled);
    updateUI(state, ev);
    draw(state);
  }

  function rebuildStructureFromSeed(state) {
    const rng = xorshift32(state.seed >>> 0);
    state.struct = makeStructure(state.n, rng);
    state.layout = layoutInit(state.struct.n, state.canvasW, state.canvasH);
  }

  function applyPinnedFromSaved(state, arr) {
    if (!Array.isArray(arr)) return;
    if (!state.layout || state.layout.pinned.length !== state.struct.n) return;
    for (let i = 0; i < state.layout.pinned.length; i++) state.layout.pinned[i] = !!arr[i];
  }

  function startSearch(state) {
    const axs = enabledAxioms(state.enabled);
    if (axs.length === 0) {
      elCopyMsg.textContent = "Pick at least one rule.";
      setTimeout(() => { elCopyMsg.textContent = ""; }, 900);
      return;
    }

    state.search.running = true;
    state.search.requestStop = false;
    state.search.steps = 0;
    const initial = scoreEval(state.struct, state.enabled);
    state.search.bestScore = initial.score;
    state.search.bestStruct = copyStructure(state.struct);

    btnSearch.disabled = true;
    btnRandom.disabled = true;
    btnStop.disabled = false;

    const seed = (stableHash({ seed: state.seed, enabled: state.enabled, n: state.n }) ^ 0x9e3779b9) >>> 0;
    const rng = xorshift32(seed);

    const budgetMs = 12;
    let temperature = 1.0;

    function tick() {
      if (!state.search.running) return;
      if (state.search.requestStop) {
        stopSearch(state);
        return;
      }

      const t0 = now();
      while (now() - t0 < budgetMs) {
        state.search.steps++;

        const cand = mutate(state.struct, rng);
        const sc = scoreEval(cand, state.enabled);
        const cur = scoreEval(state.struct, state.enabled);

        const delta = sc.score - cur.score;
        const accept = delta <= 0 || rng() < Math.exp((-delta) / Math.max(0.001, temperature));
        if (accept) state.struct = cand;

        if (sc.score < state.search.bestScore) {
          state.search.bestScore = sc.score;
          state.search.bestStruct = copyStructure(cand);
        }

        temperature *= 0.9992;
        if (state.search.bestScore === 0) break;
      }

      if (state.search.bestScore === 0) {
        state.struct = state.search.bestStruct;
        stopSearch(state);
        updateAll(state);
        elCopyMsg.textContent = "Found one.";
        setTimeout(() => { elCopyMsg.textContent = ""; }, 900);
        return;
      }

      updateAll(state);
      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  function stopSearch(state) {
    state.search.running = false;
    state.search.requestStop = false;
    btnSearch.disabled = false;
    btnRandom.disabled = false;
    btnStop.disabled = true;
    updateAll(state);
  }

  function init() {
    const persisted = loadState();
    const urlSetup = getUrlSetup();

    const state = {
      n: 5,
      seed: randomSeed(),
      enabled: ensureEnabledObject(null),
      struct: null,
      layout: null,
      canvasW: 800,
      canvasH: 600,
      search: {
        running: false,
        requestStop: false,
        steps: 0,
        bestScore: Infinity,
        bestStruct: null,
      },
    };

    if (persisted && typeof persisted === "object") {
      if (Number.isFinite(persisted.n)) state.n = clamp(persisted.n | 0, 2, 8);
      if (Number.isFinite(persisted.seed)) state.seed = (persisted.seed >>> 0);
      state.enabled = ensureEnabledObject(persisted.enabled);
    }

    if (urlSetup) {
      try {
        const decoded = decodeSetup(urlSetup);
        if (decoded && typeof decoded === "object") {
          if (Number.isFinite(decoded.n)) state.n = clamp(decoded.n | 0, 2, 8);
          if (Number.isFinite(decoded.seed)) state.seed = (decoded.seed >>> 0);
          state.enabled = ensureEnabledObject(decoded.enabled);
        }
      } catch (_) {
        // ignore
      }
    }

    elSize.value = String(state.n);
    elSizeVal.textContent = String(state.n);
    elSeed.value = String(state.seed >>> 0);

    state.struct = makeStructure(state.n, xorshift32(state.seed));
    resizeCanvas(state);
    state.layout = layoutInit(state.struct.n, state.canvasW, state.canvasH);

    if (persisted && persisted.pinned) applyPinnedFromSaved(state, persisted.pinned);
    if (urlSetup) {
      try {
        const decoded = decodeSetup(urlSetup);
        if (decoded && decoded.pinned) applyPinnedFromSaved(state, decoded.pinned);
      } catch (_) {
        // ignore
      }
    }

    buildAxiomUI(state);
    updateAll(state);

    function raf() {
      stepLayout(state.layout, state.struct, state.canvasW, state.canvasH);
      draw(state);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    window.addEventListener("resize", () => {
      resizeCanvas(state);
      updateAll(state);
    });

    elSize.addEventListener("input", () => {
      state.search.requestStop = true;
      const n = clamp(parseInt(elSize.value, 10) || 5, 2, 8);
      state.n = n;
      elSizeVal.textContent = String(n);
    });

    elSize.addEventListener("change", () => {
      state.search.requestStop = true;
      const n = clamp(parseInt(elSize.value, 10) || 5, 2, 8);
      state.n = n;
      elSizeVal.textContent = String(n);
      rebuildStructureFromSeed(state);
      resizeCanvas(state);
      saveState(state);
      updateAll(state);
    });

    elSeed.addEventListener("change", () => {
      state.search.requestStop = true;
      const s = parseSeed(elSeed.value);
      if (s === null) {
        elSeed.value = String(state.seed >>> 0);
        return;
      }
      state.seed = s >>> 0;
      rebuildStructureFromSeed(state);
      saveState(state);
      updateAll(state);
    });

    btnNewSeed.addEventListener("click", () => {
      state.search.requestStop = true;
      state.seed = randomSeed();
      elSeed.value = String(state.seed >>> 0);
      rebuildStructureFromSeed(state);
      saveState(state);
      updateAll(state);
    });

    btnRandom.addEventListener("click", () => {
      state.search.requestStop = true;
      const rng = xorshift32(randomSeed());
      state.struct = makeStructure(state.n, rng);
      setAllPinned(state.layout.pinned, false);
      saveState(state);
      updateAll(state);
    });

    btnSearch.addEventListener("click", () => startSearch(state));
    btnStop.addEventListener("click", () => stopSearch(state));

    elCopy.addEventListener("click", async () => {
      const code = encodeSetup(state);
      setUrlSetup(code);
      const full = location.href;
      try {
        await navigator.clipboard.writeText(full);
        elCopyMsg.textContent = "Copied link.";
      } catch (_) {
        elCopyMsg.textContent = "Link is in the address bar.";
      }
      setTimeout(() => { elCopyMsg.textContent = ""; }, 1200);
    });

    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const i = pickNode(state, x, y);
      if (i < 0) return;
      canvas.setPointerCapture(e.pointerId);
      state.layout.drag = { id: i, dx: state.layout.pos[i].x - x, dy: state.layout.pos[i].y - y, moved: false, t0: now() };
    });

    canvas.addEventListener("pointermove", (e) => {
      const d = state.layout.drag;
      if (!d) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const p = state.layout.pos[d.id];
      p.x = clamp(x + d.dx, 18, state.canvasW - 18);
      p.y = clamp(y + d.dy, 18, state.canvasH - 18);
      d.moved = true;
    });

    canvas.addEventListener("pointerup", (e) => {
      const d = state.layout.drag;
      if (!d) return;
      canvas.releasePointerCapture(e.pointerId);
      const short = (now() - d.t0) < 250;
      if (short && !d.moved) {
        state.layout.pinned[d.id] = !state.layout.pinned[d.id];
        saveState(state);
        updateAll(state);
      }
      state.layout.drag = null;
    });

    canvas.addEventListener("pointercancel", () => {
      state.layout.drag = null;
    });
  }

  init();
})();
