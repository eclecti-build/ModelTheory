(() => {
  /** @type {HTMLCanvasElement | null} */
  const canvas = document.getElementById("c");
  const fallback = document.getElementById("fallback");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (fallback) fallback.hidden = false;
    return;
  }

  const truthPill = document.getElementById("truthPill");
  const worldPill = document.getElementById("worldPill");
  const sentencesEl = document.getElementById("sentences");

  const count = /** @type {HTMLInputElement} */ (document.getElementById("count"));
  const countOut = document.getElementById("countOut");
  const k = /** @type {HTMLInputElement} */ (document.getElementById("k"));
  const kOut = document.getElementById("kOut");
  const shuffle = document.getElementById("shuffle");
  const reset = document.getElementById("reset");

  const MIN_DOTS = 3;
  const MAX_DOTS = 30;

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  const uid = (() => {
    let n = 1;
    return () => n++;
  })();

  const rand = (() => {
    let s = (Date.now() ^ 0x9e3779b9) >>> 0;
    const next = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    next.seed = (seed) => {
      s = (seed >>> 0) || 1;
    };
    return next;
  })();

  const storageKey = "lnq-q94.tiny-logic-worlds.v1";
  const load = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const save = () => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          nodes,
          kOut: edgesPerNode,
          selected: selectedSentenceId,
        }),
      );
    } catch {
      // ignore
    }
  };

  /** @typedef {{id:number, x:number, y:number, p:boolean}} Node */
  /** @type {Node[]} */
  let nodes = [];
  let edgesPerNode = 1;
  let selectedSentenceId = "forallP";

  /** @type {{truth:boolean, witnesses:Set<number>, counterexamples:Set<number>, pairs:[number, number][], note:string}} */
  let lastEval = {
    truth: true,
    witnesses: new Set(),
    counterexamples: new Set(),
    pairs: [],
    note: "",
  };

  const sentences = [
    {
      id: "forallP",
      formula: "∀x P(x)",
      badge: "unary",
      plain: "Every dot is blue.",
      eval: (world) => {
        const counter = world.filter((n) => !n.p).map((n) => n.id);
        return {
          truth: counter.length === 0,
          witnesses: [],
          counterexamples: counter,
          pairs: [],
          note: counter.length ? "A gray dot breaks it." : "All dots are blue.",
        };
      },
    },
    {
      id: "existsP",
      formula: "∃x P(x)",
      badge: "unary",
      plain: "At least one dot is blue.",
      eval: (world) => {
        const w = world.find((n) => n.p);
        return {
          truth: !!w,
          witnesses: w ? [w.id] : [],
          counterexamples: w ? [] : world.map((n) => n.id),
          pairs: [],
          note: w ? "Here is one blue dot." : "No blue dots.",
        };
      },
    },
    {
      id: "forallExistsR",
      formula: "∀x ∃y R(x, y)",
      badge: "relation",
      plain: "Every dot points to some dot.",
      eval: (world, rel) => {
        const counter = [];
        const pairs = [];
        for (const a of world) {
          const outs = rel.get(a.id) || [];
          if (outs.length === 0) counter.push(a.id);
          else pairs.push([a.id, outs[0]]);
        }
        return {
          truth: counter.length === 0,
          witnesses: [],
          counterexamples: counter,
          pairs,
          note: counter.length ? "A dot has no outgoing arrow." : "Each dot has an arrow.",
        };
      },
    },
    {
      id: "forallExistsBlue",
      formula: "∀x ∃y (P(y) ∧ R(x, y))",
      badge: "mixed",
      plain: "Every dot points to a blue dot.",
      eval: (world, rel) => {
        const byId = new Map(world.map((n) => [n.id, n]));
        const counter = [];
        const witnesses = new Set();
        const pairs = [];
        for (const a of world) {
          const outs = rel.get(a.id) || [];
          const hit = outs.find((bId) => byId.get(bId)?.p);
          if (!hit) counter.push(a.id);
          else {
            witnesses.add(hit);
            pairs.push([a.id, hit]);
          }
        }
        return {
          truth: counter.length === 0,
          witnesses: Array.from(witnesses),
          counterexamples: counter,
          pairs,
          note: counter.length ? "A dot points only to gray dots." : "All arrows can land on blue.",
        };
      },
    },
    {
      id: "existsHub",
      formula: "∃x ∀y R(x, y)",
      badge: "relation",
      plain: "There is a dot that points to everyone.",
      eval: (world, rel) => {
        const ids = world.map((n) => n.id);
        for (const a of world) {
          const outs = new Set(rel.get(a.id) || []);
          let ok = true;
          for (const y of ids) {
            if (y === a.id) continue;
            if (!outs.has(y)) {
              ok = false;
              break;
            }
          }
          if (ok) {
            return {
              truth: true,
              witnesses: [a.id],
              counterexamples: [],
              pairs: ids.filter((y) => y !== a.id).map((y) => [a.id, y]),
              note: "This dot reaches all the others.",
            };
          }
        }
        return {
          truth: false,
          witnesses: [],
          counterexamples: world.map((n) => n.id),
          pairs: [],
          note: "No single dot reaches everyone.",
        };
      },
    },
  ];

  const buildRelation = (world, kNum) => {
    /** @type {Map<number, number[]>} */
    const rel = new Map();
    for (const a of world) {
      const d = [];
      for (const b of world) {
        if (a.id === b.id) continue;
        d.push([dist2(a.x, a.y, b.x, b.y), b.id]);
      }
      d.sort((x, y) => x[0] - y[0]);
      rel.set(
        a.id,
        d.slice(0, Math.min(kNum, d.length)).map((x) => x[1]),
      );
    }
    return rel;
  };

  const randomNode = () => ({
    id: uid(),
    x: rand(),
    y: rand(),
    p: rand() < 0.45,
  });

  const ensureCount = (target) => {
    const t = clamp(target, MIN_DOTS, MAX_DOTS);
    while (nodes.length < t) nodes.push(randomNode());
    while (nodes.length > t) nodes.pop();
  };

  const setWorldPill = () => {
    if (!worldPill) return;
    worldPill.textContent = `${nodes.length} dots`;
  };

  const sentenceById = (id) => sentences.find((s) => s.id === id) || sentences[0];

  const renderSentences = () => {
    if (!sentencesEl) return;
    sentencesEl.innerHTML = "";
    for (const s of sentences) {
      const btn = document.createElement("div");
      btn.className = "sentence";
      btn.role = "option";
      btn.tabIndex = 0;
      btn.setAttribute("aria-selected", s.id === selectedSentenceId ? "true" : "false");
      btn.dataset.id = s.id;
      btn.innerHTML = `
        <div class="s">
          <div class="formula">${s.formula}</div>
          <div class="badge">${s.badge}</div>
        </div>
        <div class="plain">${s.plain}</div>
      `;
      const pick = () => {
        selectedSentenceId = s.id;
        save();
        renderSentences();
        evaluate();
      };
      btn.addEventListener("click", pick);
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") pick();
      });
      sentencesEl.appendChild(btn);
    }
  };

  const setTruthPill = (truth, note) => {
    if (!truthPill) return;
    truthPill.textContent = truth ? "True" : "False";
    truthPill.style.borderColor = truth
      ? "rgba(110, 231, 183, 0.55)"
      : "rgba(248, 113, 113, 0.55)";
    truthPill.style.background = truth ? "rgba(110, 231, 183, 0.10)" : "rgba(248, 113, 113, 0.10)";
    truthPill.title = note || "";
  };

  const evaluate = () => {
    const rel = buildRelation(nodes, edgesPerNode);
    const s = sentenceById(selectedSentenceId);
    const out = s.eval(nodes, rel);
    lastEval = {
      truth: out.truth,
      witnesses: new Set(out.witnesses || []),
      counterexamples: new Set(out.counterexamples || []),
      pairs: out.pairs || [],
      note: out.note || "",
    };
    setTruthPill(out.truth, out.note || "");
    setWorldPill();
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = DPR();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  const toPx = (x, y) => {
    const w = canvas.width;
    const h = canvas.height;
    const pad = 28 * DPR();
    return {
      x: pad + x * (w - pad * 2),
      y: pad + y * (h - pad * 2),
    };
  };

  const fromPx = (px, py) => {
    const w = canvas.width;
    const h = canvas.height;
    const pad = 28 * DPR();
    return {
      x: clamp((px - pad) / Math.max(1, w - pad * 2), 0, 1),
      y: clamp((py - pad) / Math.max(1, h - pad * 2), 0, 1),
    };
  };

  const pickNode = (px, py) => {
    const r = 14 * DPR();
    let best = null;
    let bestD = Infinity;
    for (const n of nodes) {
      const p = toPx(n.x, n.y);
      const d = dist2(px, py, p.x, p.y);
      if (d < r * r && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };

  const drawArrow = (ax, ay, bx, by, color, alpha) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;

    const head = 8 * DPR();
    const offA = 12 * DPR();
    const offB = 14 * DPR();

    const sx = ax + ux * offA;
    const sy = ay + uy * offA;
    const ex = bx - ux * offB;
    const ey = by - uy * offB;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5 * DPR();
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const hx = ex;
    const hy = ey;
    const lx = hx - ux * head;
    const ly = hy - uy * head;
    const px = -uy;
    const py = ux;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(lx + px * head * 0.55, ly + py * head * 0.55);
    ctx.lineTo(lx - px * head * 0.55, ly - py * head * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const draw = () => {
    resize();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const rel = buildRelation(nodes, edgesPerNode);

    // background grain
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 220; i++) {
      const x = rand() * canvas.width;
      const y = rand() * canvas.height;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.restore();

    // draw relation arrows
    for (const a of nodes) {
      const outs = rel.get(a.id) || [];
      const ap = toPx(a.x, a.y);
      for (const bId of outs) {
        const b = nodes.find((n) => n.id === bId);
        if (!b) continue;
        const bp = toPx(b.x, b.y);
        drawArrow(ap.x, ap.y, bp.x, bp.y, "rgba(231, 236, 255, 0.55)", 0.55);
      }
    }

    // emphasize pairs from current evaluation
    for (const [aId, bId] of lastEval.pairs) {
      const a = nodes.find((n) => n.id === aId);
      const b = nodes.find((n) => n.id === bId);
      if (!a || !b) continue;
      const ap = toPx(a.x, a.y);
      const bp = toPx(b.x, b.y);
      drawArrow(ap.x, ap.y, bp.x, bp.y, "rgba(110, 231, 183, 0.75)", 0.85);
    }

    // nodes
    const r = 10.5 * DPR();
    for (const n of nodes) {
      const p = toPx(n.x, n.y);

      // base
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = n.p ? "#60a5fa" : "#6b7280";
      ctx.fill();

      // rim
      ctx.lineWidth = 1.4 * DPR();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.stroke();

      // overlays
      if (lastEval.witnesses.has(n.id)) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5.5 * DPR(), 0, Math.PI * 2);
        ctx.lineWidth = 2.6 * DPR();
        ctx.strokeStyle = "rgba(110, 231, 183, 0.95)";
        ctx.stroke();
      }
      if (lastEval.counterexamples.has(n.id)) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5.5 * DPR(), 0, Math.PI * 2);
        ctx.lineWidth = 2.6 * DPR();
        ctx.strokeStyle = "rgba(248, 113, 113, 0.95)";
        ctx.stroke();
      }
    }

    requestAnimationFrame(draw);
  };

  // interaction
  let draggingId = null;
  let dragOffset = { x: 0, y: 0 };

  const pointerPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const dpr = DPR();
    return {
      x: (e.clientX - rect.left) * dpr,
      y: (e.clientY - rect.top) * dpr,
    };
  };

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = pointerPos(e);
    const hit = pickNode(p.x, p.y);
    if (hit) {
      const hp = toPx(hit.x, hit.y);
      draggingId = hit.id;
      dragOffset = { x: hp.x - p.x, y: hp.y - p.y };
    } else {
      draggingId = null;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (draggingId == null) return;
    const p = pointerPos(e);
    const w = fromPx(p.x + dragOffset.x, p.y + dragOffset.y);
    const n = nodes.find((x) => x.id === draggingId);
    if (!n) return;
    n.x = w.x;
    n.y = w.y;
    evaluate();
    save();
  });

  canvas.addEventListener("pointerup", (e) => {
    const p = pointerPos(e);
    const hit = pickNode(p.x, p.y);

    // click behavior: if not dragging, treat as click
    const wasDragging = draggingId != null;
    draggingId = null;

    if (!hit) {
      if (wasDragging) return;
      if (nodes.length >= MAX_DOTS) return;
      const w = fromPx(p.x, p.y);
      nodes.push({ id: uid(), x: w.x, y: w.y, p: true });
      if (count) {
        count.value = String(nodes.length);
        if (countOut) countOut.textContent = String(nodes.length);
      }
      evaluate();
      save();
      return;
    }

    if (e.shiftKey) {
      if (nodes.length <= MIN_DOTS) return;
      nodes = nodes.filter((n) => n.id !== hit.id);
      if (count) {
        count.value = String(nodes.length);
        if (countOut) countOut.textContent = String(nodes.length);
      }
      evaluate();
      save();
      return;
    }

    // toggle P
    if (!wasDragging) {
      hit.p = !hit.p;
      evaluate();
      save();
    }
  });

  // controls
  const applyCount = () => {
    const v = Number(count?.value || 12);
    ensureCount(v);
    if (countOut) countOut.textContent = String(nodes.length);
    evaluate();
    save();
  };
  const applyK = () => {
    edgesPerNode = clamp(Number(k?.value || 1), 1, 8);
    if (kOut) kOut.textContent = String(edgesPerNode);
    evaluate();
    save();
  };

  count?.addEventListener("input", applyCount);
  k?.addEventListener("input", applyK);

  shuffle?.addEventListener("click", () => {
    rand.seed((Date.now() ^ (nodes.length << 8)) >>> 0);
    for (const n of nodes) {
      n.x = rand();
      n.y = rand();
    }
    evaluate();
    save();
  });

  reset?.addEventListener("click", () => {
    rand.seed(123456);
    nodes = [];
    ensureCount(12);
    edgesPerNode = 1;
    selectedSentenceId = "forallP";
    for (const n of nodes) n.p = rand() < 0.45;
    if (count) count.value = "12";
    if (countOut) countOut.textContent = "12";
    if (k) k.value = "1";
    if (kOut) kOut.textContent = "1";
    renderSentences();
    evaluate();
    save();
  });

  const init = () => {
    const saved = load();
    if (saved?.nodes?.length) {
      nodes = saved.nodes
        .filter((n) => typeof n?.x === "number" && typeof n?.y === "number" && typeof n?.p === "boolean")
        .map((n) => ({ id: uid(), x: clamp(n.x, 0, 1), y: clamp(n.y, 0, 1), p: !!n.p }));
      if (nodes.length > MAX_DOTS) nodes = nodes.slice(0, MAX_DOTS);
      if (nodes.length < MIN_DOTS) {
        rand.seed(123456);
        while (nodes.length < MIN_DOTS) nodes.push(randomNode());
      }
    } else {
      rand.seed(123456);
      ensureCount(12);
    }

    edgesPerNode = clamp(Number(saved?.kOut || 1), 1, 8);
    selectedSentenceId = typeof saved?.selected === "string" ? saved.selected : "forallP";

    if (count) count.value = String(clamp(nodes.length, Number(count.min), Number(count.max)));
    if (countOut) countOut.textContent = String(nodes.length);
    if (k) k.value = String(clamp(edgesPerNode, Number(k.min), Number(k.max)));
    if (kOut) kOut.textContent = String(edgesPerNode);

    renderSentences();
    evaluate();
    draw();
  };

  window.addEventListener("resize", () => evaluate());
  init();
})();

