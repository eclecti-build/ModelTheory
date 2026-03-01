(() => {
  const STORAGE_KEY = '9h4-jwb:finite-witness:v2';
  const canvas = document.getElementById('stage');

  const elProperty = document.getElementById('property');
  const elN = document.getElementById('n');
  const elNVal = document.getElementById('nVal');
  const elDensity = document.getElementById('density');
  const elDVal = document.getElementById('dVal');
  const elClear = document.getElementById('clear');
  const elRandom = document.getElementById('random');
  const elLayout = document.getElementById('layout');
  const elTag = document.getElementById('tag');
  const elResult = document.getElementById('result');
  const elAbout = document.getElementById('about');

  if (!canvas || !elProperty || !elN || !elDensity || !elClear || !elRandom || !elLayout) return;

  const DPR = Math.min(2, window.devicePixelRatio || 1);

  function clamp(a, b, x) {
    return Math.max(a, Math.min(b, x));
  }

  function fmtPct(x) {
    return `${Math.round(x * 100)}%`;
  }

  function randInt(rng, n) {
    return Math.floor(rng() * n);
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function freshSeed() {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] >>> 0;
  }

  function idx(n, i, j) {
    return i * n + j;
  }

  function makeEmptyEdges(n) {
    return new Array(n * n).fill(false);
  }

  function circleLayout(n) {
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      nodes.push({ x: 0.5 + 0.32 * Math.cos(a), y: 0.5 + 0.32 * Math.sin(a) });
    }
    return nodes;
  }

  function normalizeNodes(nodes) {
    for (const p of nodes) {
      p.x = clamp(0.06, 0.94, p.x);
      p.y = clamp(0.08, 0.92, p.y);
    }
  }

  function find3Cycle(n, has) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        if (!has(i, j)) continue;
        for (let k = 0; k < n; k++) {
          if (k === i || k === j) continue;
          if (has(j, k) && has(k, i)) return [i, j, k];
        }
      }
    }
    return null;
  }

  function findCycle(n, has) {
    const color = new Array(n).fill(0); // 0 unvisited, 1 visiting, 2 done
    const parent = new Array(n).fill(-1);

    function dfs(u) {
      color[u] = 1;
      for (let v = 0; v < n; v++) {
        if (!has(u, v)) continue;
        if (color[v] === 0) {
          parent[v] = u;
          const cyc = dfs(v);
          if (cyc) return cyc;
        } else if (color[v] === 1) {
          const nodes = [v];
          let cur = u;
          while (cur !== v && cur !== -1) {
            nodes.push(cur);
            cur = parent[cur];
          }
          nodes.reverse();
          nodes.push(v);
          return nodes;
        }
      }
      color[u] = 2;
      return null;
    }

    for (let i = 0; i < n; i++) {
      if (color[i] !== 0) continue;
      const cyc = dfs(i);
      if (cyc) return cyc;
    }
    return null;
  }

  const PROPS = [
    {
      id: 'reflexive',
      label: '∀x R(x,x) (reflexive)',
      about:
        'Every element relates to itself. If it fails, the witness is an element with a missing self-loop.',
      check(n, has) {
        for (let i = 0; i < n; i++) {
          if (!has(i, i)) {
            return {
              ok: false,
              text: `Fails at x = ${i + 1}.`,
              witness: { nodes: [i], missingEdges: [[i, i]] },
            };
          }
        }
        return { ok: true, text: 'Holds. Every node has its self-loop.' };
      },
    },
    {
      id: 'irreflexive',
      label: '∀x ¬R(x,x) (irreflexive)',
      about:
        'No element relates to itself. If it fails, the witness is an element with a self-loop.',
      check(n, has) {
        for (let i = 0; i < n; i++) {
          if (has(i, i)) {
            return { ok: false, text: `Fails at x = ${i + 1}.`, witness: { nodes: [i], edges: [[i, i]] } };
          }
        }
        return { ok: true, text: 'Holds. There are no self-loops.' };
      },
    },
    {
      id: 'symmetric',
      label: '∀x∀y (R(x,y) → R(y,x)) (symmetric)',
      about:
        'Whenever x points to y, y must point back to x. If it fails, the witness is a one-way arrow.',
      check(n, has) {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (!has(i, j)) continue;
            if (!has(j, i)) {
              return {
                ok: false,
                text: `Fails at (x,y) = (${i + 1}, ${j + 1}).`,
                witness: { nodes: [i, j], edges: [[i, j]], missingEdges: [[j, i]] },
              };
            }
          }
        }
        return { ok: true, text: 'Holds. Every arrow has its reverse.' };
      },
    },
    {
      id: 'antisymmetric',
      label: '∀x∀y ((R(x,y) ∧ R(y,x)) → x=y) (antisymmetric)',
      about:
        'Two distinct elements cannot point to each other both ways. If it fails, the witness is a 2-cycle.',
      check(n, has) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (has(i, j) && has(j, i)) {
              return {
                ok: false,
                text: `Fails at x = ${i + 1}, y = ${j + 1}.`,
                witness: { nodes: [i, j], edges: [[i, j], [j, i]] },
              };
            }
          }
        }
        return { ok: true, text: 'Holds. There are no 2-cycles between distinct nodes.' };
      },
    },
    {
      id: 'transitive',
      label: '∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z)) (transitive)',
      about:
        'If x points to y and y points to z, then x must point to z. If it fails, the witness is a missing shortcut edge.',
      check(n, has) {
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (!has(x, y)) continue;
            for (let z = 0; z < n; z++) {
              if (!has(y, z)) continue;
              if (!has(x, z)) {
                return {
                  ok: false,
                  text: `Fails at (x,y,z) = (${x + 1}, ${y + 1}, ${z + 1}).`,
                  witness: { nodes: [x, y, z], edges: [[x, y], [y, z]], missingEdges: [[x, z]] },
                };
              }
            }
          }
        }
        return { ok: true, text: 'Holds. Every length-2 path has its shortcut.' };
      },
    },
    {
      id: 'total-out',
      label: '∀x ∃y R(x,y) (every node has an outgoing edge)',
      about:
        'Each element must point to something. If it fails, the witness is a node with no outgoing edges.',
      check(n, has) {
        for (let x = 0; x < n; x++) {
          let any = false;
          for (let y = 0; y < n; y++) if (has(x, y)) any = true;
          if (!any) return { ok: false, text: `Fails at x = ${x + 1}.`, witness: { nodes: [x] } };
        }
        return { ok: true, text: 'Holds. Every node points to at least one node.' };
      },
    },
    {
      id: 'has-3-cycle',
      label: '∃x∃y∃z (distinct, and x→y→z→x) (has a 3-cycle)',
      about:
        'There exist three distinct elements forming a directed 3-cycle. If it holds, the witness is the cycle.',
      check(n, has) {
        const cyc = find3Cycle(n, has);
        if (!cyc) return { ok: false, text: 'Fails. No directed 3-cycle exists in this relation.' };
        const [i, j, k] = cyc;
        return {
          ok: true,
          text: `Holds with (x,y,z) = (${i + 1}, ${j + 1}, ${k + 1}).`,
          witness: { nodes: [i, j, k], edges: [[i, j], [j, k], [k, i]] },
        };
      },
    },
    {
      id: 'acyclic',
      label: 'No directed cycles (acyclic)',
      about:
        'The directed graph has no directed cycle of any length. If it fails, the witness is a found cycle.',
      check(n, has) {
        const cyc = findCycle(n, has);
        if (!cyc) return { ok: true, text: 'Holds. No directed cycle was found.' };
        const edges = [];
        for (let i = 0; i + 1 < cyc.length; i++) edges.push([cyc[i], cyc[i + 1]]);
        return {
          ok: false,
          text: `Fails. One cycle is ${cyc.map((x) => x + 1).join(' → ')}.`,
          witness: { nodes: cyc.slice(0, -1), edges },
        };
      },
    },
  ];

  const state = {
    seed: freshSeed(),
    n: 7,
    density: 0.25,
    nodes: [],
    edges: [],
    selectedProp: PROPS[0].id,
    witness: null,
    lastEval: null,
    clickFrom: null,
    drag: { active: false, idx: -1, offX: 0, offY: 0, moved: false, downX: 0, downY: 0 },
  };

  function setDefaults(n) {
    state.n = n;
    state.nodes = circleLayout(n);
    state.edges = makeEmptyEdges(n);
    normalizeNodes(state.nodes);
  }

  function has(i, j) {
    return state.edges[idx(state.n, i, j)];
  }

  function setEdge(i, j, v) {
    state.edges[idx(state.n, i, j)] = !!v;
  }

  function toggleEdge(i, j) {
    setEdge(i, j, !has(i, j));
  }

  function clearRelation() {
    state.edges.fill(false);
  }

  function randomizeRelation() {
    const rng = mulberry32(state.seed ^ freshSeed());
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        setEdge(i, j, rng() < state.density);
      }
    }
  }

  function relayout() {
    state.nodes = circleLayout(state.n);
    normalizeNodes(state.nodes);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * DPR));
    const h = Math.max(1, Math.floor(rect.height * DPR));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function toCanvas(p) {
    return { x: p.x * canvas.width, y: p.y * canvas.height };
  }

  function fromClient(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * DPR;
    const y = (e.clientY - rect.top) * DPR;
    return { x, y };
  }

  function nodeRadiusPx() {
    return Math.max(14 * DPR, Math.min(canvas.width, canvas.height) * 0.03);
  }

  function hitNode(px, py) {
    const r = nodeRadiusPx();
    const rr = r * r;
    for (let i = state.n - 1; i >= 0; i--) {
      const p = toCanvas(state.nodes[i]);
      const dx = px - p.x;
      const dy = py - p.y;
      if (dx * dx + dy * dy <= rr) return i;
    }
    return -1;
  }

  function evalNow() {
    const prop = PROPS.find((p) => p.id === state.selectedProp) || PROPS[0];
    const out = prop.check(state.n, (i, j) => has(i, j));
    state.lastEval = out;
    state.witness = out.witness || null;

    if (elTag) elTag.textContent = out.ok ? 'Holds' : 'Fails';
    if (elTag) {
      elTag.style.borderColor = out.ok ? 'rgba(120,255,180,0.25)' : 'rgba(255,120,140,0.25)';
      elTag.style.background = out.ok ? 'rgba(120,255,180,0.10)' : 'rgba(255,120,140,0.10)';
    }
    if (elResult) elResult.textContent = out.text;
    if (elAbout) elAbout.textContent = prop.about;
  }

  function save() {
    try {
      const payload = {
        v: 2,
        n: state.n,
        density: state.density,
        nodes: state.nodes,
        edges: state.edges,
        prop: state.selectedProp,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 2) return false;
      const n = clamp(2, 10, Number(data.n) || 7);
      const edges = Array.isArray(data.edges) ? data.edges : null;
      const nodes = Array.isArray(data.nodes) ? data.nodes : null;
      if (!edges || edges.length !== n * n) return false;
      if (!nodes || nodes.length !== n) return false;
      state.n = n;
      state.density = clamp(0, 1, Number(data.density) || 0.25);
      state.edges = edges.map(Boolean);
      state.nodes = nodes.map((p) => ({ x: Number(p.x) || 0.5, y: Number(p.y) || 0.5 }));
      normalizeNodes(state.nodes);
      const prop = typeof data.prop === 'string' ? data.prop : PROPS[0].id;
      state.selectedProp = PROPS.some((p) => p.id === prop) ? prop : PROPS[0].id;
      return true;
    } catch {
      return false;
    }
  }

  function drawArrow(ctx, ax, ay, bx, by, style) {
    const head = 10 * DPR;
    const lineW = style.width || 1.5 * DPR;
    ctx.lineWidth = lineW;
    ctx.strokeStyle = style.color;
    ctx.fillStyle = style.color;

    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const r = nodeRadiusPx();
    const sx = ax + ux * r;
    const sy = ay + uy * r;
    const ex = bx - ux * (r + head * 0.2);
    const ey = by - uy * (r + head * 0.2);

    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5;
    const px = -uy;
    const py = ux;
    const bend = style.bend ?? 0;
    const cx = mx + px * bend;
    const cy = my + py * bend;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    const angle = Math.atan2(ey - cy, ex - cx);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - head * Math.cos(angle - 0.45), ey - head * Math.sin(angle - 0.45));
    ctx.lineTo(ex - head * Math.cos(angle + 0.45), ey - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  function drawSelfLoop(ctx, x, y, style) {
    const r = nodeRadiusPx();
    const loopR = r * 0.95;
    const ox = x + r * 0.55;
    const oy = y - r * 0.95;
    ctx.lineWidth = style.width || 1.5 * DPR;
    ctx.strokeStyle = style.color;
    ctx.fillStyle = style.color;

    ctx.beginPath();
    ctx.arc(ox, oy, loopR, 0.3, Math.PI * 1.9);
    ctx.stroke();

    const angle = -0.45;
    const hx = ox + loopR * Math.cos(angle);
    const hy = oy + loopR * Math.sin(angle);
    const head = 10 * DPR;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - head * Math.cos(angle - 0.6), hy - head * Math.sin(angle - 0.6));
    ctx.lineTo(hx - head * Math.cos(angle + 0.6), hy - head * Math.sin(angle + 0.6));
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    resizeCanvas();
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(0, 0, w, h);

    const witness = state.witness || {};
    const hiNodes = new Set((witness.nodes || []).map((x) => Number(x)));
    const hiEdges = new Set((witness.edges || []).map((e) => `${e[0]}:${e[1]}`));
    const missEdges = new Set((witness.missingEdges || []).map((e) => `${e[0]}:${e[1]}`));

    const base = 'rgba(220,230,255,0.24)';
    const accent = 'rgba(120,255,180,0.65)';
    const warn = 'rgba(255,120,140,0.75)';
    const soft = 'rgba(240,240,255,0.10)';

    // Edges
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!has(i, j)) continue;
        const a = toCanvas(state.nodes[i]);
        const b = toCanvas(state.nodes[j]);
        const key = `${i}:${j}`;
        const isHi = hiEdges.has(key);
        const style = {
          color: isHi ? accent : base,
          width: isHi ? 2.4 * DPR : 1.4 * DPR,
          bend: i === j ? 0 : (i < j ? 18 * DPR : -18 * DPR),
        };
        if (i === j) drawSelfLoop(ctx, a.x, a.y, style);
        else drawArrow(ctx, a.x, a.y, b.x, b.y, style);
      }
    }

    // Missing edges (dashed)
    if (missEdges.size) {
      ctx.save();
      ctx.setLineDash([6 * DPR, 6 * DPR]);
      for (const k of missEdges) {
        const [iS, jS] = k.split(':');
        const i = Number(iS);
        const j = Number(jS);
        const a = toCanvas(state.nodes[i]);
        const b = toCanvas(state.nodes[j]);
        const style = { color: warn, width: 2.2 * DPR, bend: i === j ? 0 : (i < j ? 18 * DPR : -18 * DPR) };
        if (i === j) drawSelfLoop(ctx, a.x, a.y, style);
        else drawArrow(ctx, a.x, a.y, b.x, b.y, style);
      }
      ctx.restore();
    }

    // Nodes
    const r = nodeRadiusPx();
    for (let i = 0; i < state.n; i++) {
      const p = toCanvas(state.nodes[i]);
      const isHi = hiNodes.has(i);
      const isFrom = state.clickFrom === i;

      ctx.beginPath();
      ctx.arc(p.x, p.y, r + (isHi ? 8 * DPR : 0), 0, Math.PI * 2);
      ctx.fillStyle = isHi ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isFrom ? 'rgba(255,111,173,0.22)' : soft;
      ctx.fill();
      ctx.lineWidth = (isHi ? 2.2 : 1.4) * DPR;
      ctx.strokeStyle = isHi ? accent : 'rgba(255,255,255,0.22)';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `${Math.round(12 * DPR)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), p.x, p.y);
    }

    // Tiny footer hint
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.font = `${Math.round(11 * DPR)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Tip: press Esc to clear the pending start node.', 12 * DPR, h - 10 * DPR);
  }

  function rerenderAndPersist() {
    evalNow();
    draw();
    save();
  }

  function initUI() {
    elProperty.innerHTML = '';
    for (const p of PROPS) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      elProperty.appendChild(opt);
    }
    elProperty.value = state.selectedProp;

    elN.value = String(state.n);
    elNVal.textContent = String(state.n);

    elDensity.value = String(state.density);
    elDVal.textContent = fmtPct(state.density);

    elProperty.addEventListener('change', () => {
      state.selectedProp = elProperty.value;
      rerenderAndPersist();
    });

    elN.addEventListener('input', () => {
      const n = clamp(2, 10, Number(elN.value) || 7);
      elNVal.textContent = String(n);
    });

    elN.addEventListener('change', () => {
      const n = clamp(2, 10, Number(elN.value) || 7);
      setDefaults(n);
      state.clickFrom = null;
      rerenderAndPersist();
    });

    elDensity.addEventListener('input', () => {
      state.density = clamp(0, 1, Number(elDensity.value) || 0);
      elDVal.textContent = fmtPct(state.density);
      save();
    });

    elClear.addEventListener('click', () => {
      clearRelation();
      state.clickFrom = null;
      rerenderAndPersist();
    });

    elRandom.addEventListener('click', () => {
      randomizeRelation();
      state.clickFrom = null;
      rerenderAndPersist();
    });

    elLayout.addEventListener('click', () => {
      relayout();
      state.clickFrom = null;
      rerenderAndPersist();
    });
  }

  function bindInput() {
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        const p = fromClient(e);
        const hit = hitNode(p.x, p.y);
        if (hit === -1) return;
        canvas.setPointerCapture?.(e.pointerId);

        const node = toCanvas(state.nodes[hit]);
        state.drag.active = true;
        state.drag.idx = hit;
        state.drag.offX = p.x - node.x;
        state.drag.offY = p.y - node.y;
        state.drag.moved = false;
        state.drag.downX = p.x;
        state.drag.downY = p.y;
      },
      { passive: true }
    );

    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!state.drag.active) return;
        const p = fromClient(e);
        const dx = p.x - state.drag.downX;
        const dy = p.y - state.drag.downY;
        if (dx * dx + dy * dy > (6 * DPR) ** 2) state.drag.moved = true;

        const rect = canvas.getBoundingClientRect();
        const nx = clamp(0.06, 0.94, (p.x - state.drag.offX) / (rect.width * DPR));
        const ny = clamp(0.08, 0.92, (p.y - state.drag.offY) / (rect.height * DPR));
        state.nodes[state.drag.idx].x = nx;
        state.nodes[state.drag.idx].y = ny;
        draw();
      },
      { passive: true }
    );

    function finishPointer(e) {
      if (!state.drag.active) return;
      const p = fromClient(e);
      const hit = hitNode(p.x, p.y);
      const wasMoved = state.drag.moved;
      state.drag.active = false;
      state.drag.idx = -1;

      if (wasMoved) {
        rerenderAndPersist();
        return;
      }

      if (hit === -1) return;

      if (state.clickFrom == null) {
        state.clickFrom = hit;
        draw();
        save();
        return;
      }

      const a = state.clickFrom;
      const b = hit;
      const both = e.shiftKey;

      toggleEdge(a, b);
      if (both && a !== b) toggleEdge(b, a);

      state.clickFrom = null;
      rerenderAndPersist();
    }

    canvas.addEventListener('pointerup', (e) => finishPointer(e), { passive: true });
    canvas.addEventListener('pointercancel', () => {
      state.drag.active = false;
      state.clickFrom = null;
      rerenderAndPersist();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        state.clickFrom = null;
        draw();
        save();
      }
    });

    window.addEventListener('resize', () => {
      draw();
    });
  }

  function start() {
    const loaded = load();
    if (!loaded) setDefaults(state.n);
    initUI();
    bindInput();
    rerenderAndPersist();
  }

  start();
})();
