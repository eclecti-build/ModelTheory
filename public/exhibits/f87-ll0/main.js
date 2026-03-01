(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    modeBtn: document.getElementById("modeBtn"),
    newBtn: document.getElementById("newBtn"),
    randBtn: document.getElementById("randBtn"),
    clearBtn: document.getElementById("clearBtn"),
    status: document.getElementById("status"),
    sentence: document.getElementById("sentence"),
    stats: document.getElementById("stats"),
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;
  let dpr = DPR();

  function resize() {
    dpr = DPR();
    w = Math.max(1, Math.floor(window.innerWidth));
    h = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize, { passive: true });
  resize();

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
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

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  const state = {
    mode: "move", // "move" | "link"
    nodes: [],
    edges: new Set(), // key: "i>j"
    hover: { node: -1 },
    pointer: {
      down: false,
      id: null,
      x: 0,
      y: 0,
      downX: 0,
      downY: 0,
      downNode: -1,
      movingNode: -1,
      linkingFrom: -1,
    },
    sentence: null,
    rng: mulberry32(Date.now() ^ 0x91e10da),
    t0: performance.now(),
  };

  const NODE_R = 14;
  const HIT_R = 22;

  function edgeKey(i, j) {
    return `${i}>${j}`;
  }
  function hasEdge(i, j) {
    return state.edges.has(edgeKey(i, j));
  }
  function toggleEdge(i, j) {
    const k = edgeKey(i, j);
    if (state.edges.has(k)) state.edges.delete(k);
    else state.edges.add(k);
  }

  function nodeAt(x, y) {
    let best = -1;
    let bestD = Infinity;
    const rr = HIT_R * HIT_R;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const d = dist2(x, y, n.x, n.y);
      if (d <= rr && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  function addNode(x, y) {
    state.nodes.push({
      x: clamp(x, NODE_R + 6, w - NODE_R - 6),
      y: clamp(y, NODE_R + 6, h - NODE_R - 6),
      hue: 205 + state.rng() * 120,
    });
  }

  function clearAll() {
    state.nodes.length = 0;
    state.edges.clear();
    newSentence();
  }

  function randomize() {
    const rng = mulberry32((state.rng() * 2 ** 32) >>> 0);
    state.nodes.length = 0;
    state.edges.clear();

    const n = 5 + Math.floor(rng() * 9);
    const pad = 90;
    for (let i = 0; i < n; i++) {
      addNode(
        pad + rng() * (w - 2 * pad),
        pad + rng() * (h - 2 * pad),
      );
    }
    const p = 0.22 + rng() * 0.32;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (rng() < p * (i === j ? 0.45 : 1.0)) state.edges.add(edgeKey(i, j));
      }
    }
    newSentence();
  }

  const SENTENCES = [
    {
      id: "exists_loop",
      text: "There is an element with a self-loop.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) if (edge(i, i)) return true;
        return false;
      },
    },
    {
      id: "exists_2cycle",
      text: "There are two different elements that point to each other.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (edge(i, j) && edge(j, i)) return true;
          }
        }
        return false;
      },
    },
    {
      id: "exists_sink",
      text: "There is an element with no outgoing arrows.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          let ok = true;
          for (let j = 0; j < n; j++) if (edge(i, j)) ok = false;
          if (ok) return true;
        }
        return false;
      },
    },
    {
      id: "exists_source",
      text: "There is an element with no incoming arrows.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          let ok = true;
          for (let j = 0; j < n; j++) if (edge(j, i)) ok = false;
          if (ok) return true;
        }
        return false;
      },
    },
    {
      id: "forall_out",
      text: "Every element has at least one outgoing arrow.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          let found = false;
          for (let j = 0; j < n; j++) if (edge(i, j)) found = true;
          if (!found) return false;
        }
        return n > 0;
      },
    },
    {
      id: "exists_universal_out",
      text: "There is an element that points to every element.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          let ok = true;
          for (let j = 0; j < n; j++) if (!edge(i, j)) ok = false;
          if (ok) return true;
        }
        return false;
      },
    },
    {
      id: "symmetric",
      text: "If there is an arrow x to y, then there is also an arrow y to x.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (edge(i, j) && !edge(j, i)) return false;
          }
        }
        return true;
      },
    },
    {
      id: "irreflexive",
      text: "No element has a self-loop.",
      eval: ({ n, edge }) => {
        for (let i = 0; i < n; i++) if (edge(i, i)) return false;
        return true;
      },
    },
    {
      id: "triangle",
      text: "There are three elements in a directed 3-cycle.",
      eval: ({ n, edge }) => {
        for (let a = 0; a < n; a++) {
          for (let b = 0; b < n; b++) {
            if (b === a) continue;
            if (!edge(a, b)) continue;
            for (let c = 0; c < n; c++) {
              if (c === a || c === b) continue;
              if (edge(b, c) && edge(c, a)) return true;
            }
          }
        }
        return false;
      },
    },
    {
      id: "tournament",
      text: "For any two different elements, exactly one of the two possible arrows exists.",
      eval: ({ n, edge }) => {
        if (n < 2) return false;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const a = edge(i, j);
            const b = edge(j, i);
            if (a === b) return false;
          }
        }
        return true;
      },
    },
  ];

  function evalCurrentSentence() {
    const n = state.nodes.length;
    const edge = (i, j) => hasEdge(i, j);
    if (!state.sentence) return { ok: false, text: "" };
    return { ok: !!state.sentence.eval({ n, edge }), text: state.sentence.text };
  }

  function updateUI() {
    const n = state.nodes.length;
    const m = state.edges.size;
    ui.stats.textContent = `${n} element${n === 1 ? "" : "s"}, ${m} edge${m === 1 ? "" : "s"}`;

    const r = evalCurrentSentence();
    ui.sentence.textContent = r.text || "…";
    ui.status.textContent = r.ok ? "Satisfied" : "Not satisfied";
    ui.status.classList.toggle("good", r.ok);
    ui.status.classList.toggle("bad", !r.ok);

    if (state.mode === "move") {
      ui.modeBtn.textContent = "Mode: Move";
      ui.modeBtn.setAttribute("aria-pressed", "false");
    } else {
      ui.modeBtn.textContent = "Mode: Link";
      ui.modeBtn.setAttribute("aria-pressed", "true");
    }
  }

  function newSentence() {
    const n = state.nodes.length;
    const weighted = [];
    for (const s of SENTENCES) {
      let wgt = 1;
      if (n < 2 && (s.id === "exists_2cycle" || s.id === "tournament")) wgt = 0.25;
      if (n < 3 && s.id === "triangle") wgt = 0.25;
      if (n === 0 && (s.id === "forall_out" || s.id === "tournament")) wgt = 0.25;
      for (let k = 0; k < Math.max(1, Math.round(wgt * 8)); k++) weighted.push(s);
    }
    state.sentence = pick(state.rng, weighted);
    updateUI();
  }

  function setMode(next) {
    state.mode = next;
    updateUI();
  }

  ui.modeBtn.addEventListener("click", () => {
    setMode(state.mode === "move" ? "link" : "move");
  });
  ui.newBtn.addEventListener("click", newSentence);
  ui.clearBtn.addEventListener("click", clearAll);
  ui.randBtn.addEventListener("click", randomize);

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      const p = pointerPos(e);
      state.pointer.down = true;
      state.pointer.id = e.pointerId;
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.downX = p.x;
      state.pointer.downY = p.y;
      state.pointer.downNode = nodeAt(p.x, p.y);
      state.pointer.movingNode = -1;
      state.pointer.linkingFrom = -1;

      if (state.pointer.downNode === -1) {
        addNode(p.x, p.y);
        updateUI();
      } else if (state.pointer.downNode !== -1 && state.mode === "move") {
        state.pointer.movingNode = state.pointer.downNode;
      } else if (state.pointer.downNode !== -1 && state.mode === "link") {
        state.pointer.linkingFrom = state.pointer.downNode;
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const p = pointerPos(e);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.hover.node = nodeAt(p.x, p.y);

      if (state.pointer.down && state.pointer.id === e.pointerId) {
        if (state.mode === "move" && state.pointer.movingNode !== -1) {
          const n = state.nodes[state.pointer.movingNode];
          n.x = clamp(p.x, NODE_R + 6, w - NODE_R - 6);
          n.y = clamp(p.y, NODE_R + 6, h - NODE_R - 6);
          updateUI();
        }
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (state.pointer.id !== e.pointerId) return;
      const p = pointerPos(e);
      const upNode = nodeAt(p.x, p.y);

      if (state.mode === "link" && state.pointer.linkingFrom !== -1) {
        const a = state.pointer.linkingFrom;
        const b = upNode;
        if (b !== -1) {
          toggleEdge(a, b);
          updateUI();
        }
      }

      state.pointer.down = false;
      state.pointer.id = null;
      state.pointer.movingNode = -1;
      state.pointer.linkingFrom = -1;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointercancel",
    () => {
      state.pointer.down = false;
      state.pointer.id = null;
      state.pointer.movingNode = -1;
      state.pointer.linkingFrom = -1;
    },
    { passive: true },
  );

  function drawBackground(t) {
    const g = ctx.createRadialGradient(
      w * 0.6,
      h * 0.28,
      0,
      w * 0.6,
      h * 0.28,
      Math.max(w, h) * 0.9,
    );
    const ok = evalCurrentSentence().ok;
    const a = ok ? 0.9 : 0.62;
    g.addColorStop(0, `rgba(${ok ? 124 : 96}, ${ok ? 255 : 168}, ${ok ? 214 : 255}, ${0.10 * a})`);
    g.addColorStop(1, "rgba(10, 12, 18, 1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const s = 18;
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = "rgba(255,255,255,1)";
    for (let y = 0; y < h; y += s) {
      for (let x = 0; x < w; x += s) {
        const n = Math.sin(x * 0.17 + y * 0.23 + t * 0.0013);
        if (n > 0.92) ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawArrow(x0, y0, x1, y1, alpha, hue) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    const pad0 = NODE_R + 7;
    const pad1 = NODE_R + 10;
    const sx = x0 + ux * pad0;
    const sy = y0 + uy * pad0;
    const ex = x1 - ux * pad1;
    const ey = y1 - uy * pad1;

    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5;
    const bend = clamp(18 + len * 0.05, 14, 54);
    const nx = -uy;
    const ny = ux;
    const cx = mx + nx * bend;
    const cy = my + ny * bend;

    ctx.strokeStyle = `hsla(${hue}, 95%, 70%, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    const tx = ex - cx;
    const ty = ey - cy;
    const tlen = Math.hypot(tx, ty) || 1;
    const tux = tx / tlen;
    const tuy = ty / tlen;
    const ah = 9;
    const aw = 7;
    const px = -tuy;
    const py = tux;

    ctx.fillStyle = `hsla(${hue}, 95%, 72%, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - tux * ah + px * aw, ey - tuy * ah + py * aw);
    ctx.lineTo(ex - tux * ah - px * aw, ey - tuy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
  }

  function drawNodes(t) {
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const isHover = i === state.hover.node;
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.001 + i * 1.7);

      ctx.shadowColor = `hsla(${n.hue}, 90%, 65%, ${0.5 + 0.25 * pulse})`;
      ctx.shadowBlur = isHover ? 22 : 16;
      ctx.fillStyle = `hsla(${n.hue}, 75%, ${isHover ? 62 : 56}%, 0.95)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, NODE_R + (isHover ? 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, NODE_R + 0.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(11, 13, 18, 0.55)";
      ctx.beginPath();
      ctx.arc(n.x, n.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEdges(t) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const ok = evalCurrentSentence().ok;
    const baseA = ok ? 0.55 : 0.42;

    for (const k of state.edges) {
      const [a, b] = k.split(">").map((x) => parseInt(x, 10));
      const na = state.nodes[a];
      const nb = state.nodes[b];
      if (!na || !nb) continue;

      const hue = (na.hue * 0.55 + nb.hue * 0.45 + 22 * Math.sin(t * 0.0009)) % 360;
      const wob = 0.25 + 0.75 * Math.sin((a * 31 + b * 17) * 0.7 + t * 0.0022);
      const alpha = baseA * (0.45 + 0.55 * wob);
      drawArrow(na.x, na.y, nb.x, nb.y, alpha, hue);
    }
    ctx.restore();

    if (state.mode === "link" && state.pointer.down && state.pointer.linkingFrom !== -1) {
      const a = state.pointer.linkingFrom;
      const na = state.nodes[a];
      if (na) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        drawArrow(na.x, na.y, state.pointer.x, state.pointer.y, 0.35, 210);
        ctx.restore();
      }
    }
  }

  function frame(t) {
    drawBackground(t);
    drawEdges(t);
    drawNodes(t);
    requestAnimationFrame(frame);
  }

  addNode(w * 0.42, h * 0.52);
  addNode(w * 0.58, h * 0.48);
  state.edges.add(edgeKey(0, 1));
  newSentence();
  updateUI();
  requestAnimationFrame(frame);
})();
