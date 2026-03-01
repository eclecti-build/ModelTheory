(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const storageKey = 'hcd-ltk-state-v1';

  const els = {
    canvas: $('#view'),
    toast: $('#toast'),
    matrix: $('#matrix'),
    sentences: $('#sentences'),
    size: $('#size'),
    sizeVal: $('#sizeVal'),
    btnRandom: $('#btnRandom'),
    btnClear: $('#btnClear'),
    btnShuffle: $('#btnShuffle'),
    selectedName: $('#selectedName'),
    status: $('#status'),
    witness: $('#witness'),
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const randid = () => Math.random().toString(16).slice(2);

  function makeMatrix(n, fill = false) {
    const m = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      for (let j = 0; j < n; j++) row[j] = !!fill;
      m[i] = row;
    }
    return m;
  }

  function resizeRelation(oldR, newN) {
    const R = makeMatrix(newN, false);
    const oldN = oldR.length;
    const k = Math.min(oldN, newN);
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) R[i][j] = !!oldR[i][j];
    }
    return R;
  }

  function edgesKey(a, b) {
    return `${a},${b}`;
  }

  function pickEdgeSet(keys) {
    const set = new Set();
    for (const k of keys) set.add(k);
    return set;
  }

  const SENTENCES = [
    {
      id: 'outgoing',
      name: 'Every node has an outgoing edge',
      form: '∀x ∃y R(x,y)',
      check: (R) => {
        const n = R.length;
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) if (R[x][y]) { ok = true; break; }
          if (!ok) {
            return {
              holds: false,
              witnessText: `Counterexample: x = ${x} has no outgoing edges.`,
              hiNodes: new Set([x]),
              hiEdges: new Set(),
            };
          }
        }
        return { holds: true, witnessText: 'Holds for every x.', hiNodes: new Set(), hiEdges: new Set() };
      },
    },
    {
      id: 'incoming',
      name: 'Every node has an incoming edge',
      form: '∀y ∃x R(x,y)',
      check: (R) => {
        const n = R.length;
        for (let y = 0; y < n; y++) {
          let ok = false;
          for (let x = 0; x < n; x++) if (R[x][y]) { ok = true; break; }
          if (!ok) {
            return {
              holds: false,
              witnessText: `Counterexample: y = ${y} has no incoming edges.`,
              hiNodes: new Set([y]),
              hiEdges: new Set(),
            };
          }
        }
        return { holds: true, witnessText: 'Holds for every y.', hiNodes: new Set(), hiEdges: new Set() };
      },
    },
    {
      id: 'symmetric',
      name: 'R is symmetric',
      form: '∀x∀y (R(x,y) → R(y,x))',
      check: (R) => {
        const n = R.length;
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (R[x][y] && !R[y][x]) {
              return {
                holds: false,
                witnessText: `Counterexample: R(${x},${y}) is on, but R(${y},${x}) is off.`,
                hiNodes: new Set([x, y]),
                hiEdges: pickEdgeSet([edgesKey(x, y), edgesKey(y, x)]),
              };
            }
          }
        }
        return { holds: true, witnessText: 'No directed edge breaks symmetry.', hiNodes: new Set(), hiEdges: new Set() };
      },
    },
    {
      id: 'antisymmetric',
      name: 'R is antisymmetric',
      form: '∀x∀y ((R(x,y) ∧ R(y,x)) → x = y)',
      check: (R) => {
        const n = R.length;
        for (let x = 0; x < n; x++) {
          for (let y = x + 1; y < n; y++) {
            if (R[x][y] && R[y][x]) {
              return {
                holds: false,
                witnessText: `Counterexample: x = ${x}, y = ${y} with R both ways.`,
                hiNodes: new Set([x, y]),
                hiEdges: pickEdgeSet([edgesKey(x, y), edgesKey(y, x)]),
              };
            }
          }
        }
        return { holds: true, witnessText: 'No two distinct nodes point to each other.', hiNodes: new Set(), hiEdges: new Set() };
      },
    },
    {
      id: 'transitive',
      name: 'R is transitive',
      form: '∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))',
      check: (R) => {
        const n = R.length;
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (!R[x][y]) continue;
            for (let z = 0; z < n; z++) {
              if (R[y][z] && !R[x][z]) {
                return {
                  holds: false,
                  witnessText: `Counterexample: R(${x},${y}) and R(${y},${z}) are on, but R(${x},${z}) is off.`,
                  hiNodes: new Set([x, y, z]),
                  hiEdges: pickEdgeSet([edgesKey(x, y), edgesKey(y, z), edgesKey(x, z)]),
                };
              }
            }
          }
        }
        return { holds: true, witnessText: 'No triple breaks transitivity.', hiNodes: new Set(), hiEdges: new Set() };
      },
    },
    {
      id: 'loop',
      name: 'There is a self-loop',
      form: '∃x R(x,x)',
      check: (R) => {
        const n = R.length;
        for (let x = 0; x < n; x++) {
          if (R[x][x]) {
            return {
              holds: true,
              witnessText: `Witness: x = ${x} with R(${x},${x}) on.`,
              hiNodes: new Set([x]),
              hiEdges: pickEdgeSet([edgesKey(x, x)]),
            };
          }
        }
        return {
          holds: false,
          witnessText: 'Counterexample: every R(x,x) is off.',
          hiNodes: new Set(),
          hiEdges: new Set(),
        };
      },
    },
    {
      id: 'tri',
      name: 'There is a 3-cycle',
      form: '∃a∃b∃c (a,b,c distinct ∧ R(a,b) ∧ R(b,c) ∧ R(c,a))',
      check: (R) => {
        const n = R.length;
        for (let a = 0; a < n; a++) {
          for (let b = 0; b < n; b++) {
            if (b === a || !R[a][b]) continue;
            for (let c = 0; c < n; c++) {
              if (c === a || c === b) continue;
              if (R[b][c] && R[c][a]) {
                return {
                  holds: true,
                  witnessText: `Witness: a = ${a}, b = ${b}, c = ${c}.`,
                  hiNodes: new Set([a, b, c]),
                  hiEdges: pickEdgeSet([edgesKey(a, b), edgesKey(b, c), edgesKey(c, a)]),
                };
              }
            }
          }
        }
        return {
          holds: false,
          witnessText: 'Counterexample: no directed 3-cycle exists.',
          hiNodes: new Set(),
          hiEdges: new Set(),
        };
      },
    },
  ];

  const state = {
    n: 6,
    R: makeMatrix(6, false),
    selectedSentence: 'outgoing',
    selectedNode: null,
    pos: [],
    hiNodes: new Set(),
    hiEdges: new Set(),
    nonce: randid(),
  };

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove('show'), 1300);
  }

  function save() {
    try {
      const payload = {
        n: state.n,
        R: state.R,
        selectedSentence: state.selectedSentence,
        nonce: state.nonce,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch (_) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return;
      const n = clamp(Number(obj.n || 6), 2, 10);
      const R = Array.isArray(obj.R) ? obj.R : null;
      if (!R || R.length !== n) return;
      for (let i = 0; i < n; i++) {
        if (!Array.isArray(R[i]) || R[i].length !== n) return;
      }
      state.n = n;
      state.R = makeMatrix(n, false);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) state.R[i][j] = !!R[i][j];
      if (typeof obj.selectedSentence === 'string') state.selectedSentence = obj.selectedSentence;
      if (typeof obj.nonce === 'string') state.nonce = obj.nonce;
    } catch (_) {}
  }

  function layout() {
    const n = state.n;
    const w = els.canvas.clientWidth;
    const h = els.canvas.clientHeight;
    const cx = w / 2;
    const cy = h / 2;
    const rad = Math.min(w, h) * 0.36;

    const seed = hashStr(state.nonce) / 0xffffffff;
    const jitter = (i) => {
      const t = (seed * 9973 + i * 1013) % 1;
      return (t - 0.5) * 0.22;
    };

    state.pos = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + jitter(i);
      const r = rad * (0.92 + jitter(i + 33) * 0.35);
      state.pos.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
      });
    }
  }

  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(els.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(els.canvas.clientHeight * dpr));
    if (els.canvas.width !== w || els.canvas.height !== h) {
      els.canvas.width = w;
      els.canvas.height = h;
    }
  }

  function draw() {
    resizeCanvas();
    const ctx = els.canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = els.canvas.width / dpr;
    const h = els.canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, w, h);
    drawGlow(ctx, w, h);
    drawEdges(ctx);
    drawNodes(ctx);
  }

  function drawGlow(ctx, w, h) {
    const g = ctx.createRadialGradient(w * 0.25, h * 0.2, 20, w * 0.25, h * 0.2, Math.max(w, h) * 0.85);
    g.addColorStop(0, 'rgba(121,167,255,0.12)');
    g.addColorStop(0.6, 'rgba(121,167,255,0.03)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function edgeStyle(isHi) {
    return isHi
      ? { stroke: 'rgba(255,209,102,0.95)', width: 2.6, alpha: 1 }
      : { stroke: 'rgba(121,167,255,0.62)', width: 1.4, alpha: 0.85 };
  }

  function drawEdges(ctx) {
    const n = state.n;
    const R = state.R;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!R[a][b]) continue;
        const isHi = state.hiEdges.has(edgesKey(a, b));
        const st = edgeStyle(isHi);
        ctx.globalAlpha = st.alpha;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = st.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const pa = state.pos[a];
        const pb = state.pos[b];
        if (a === b) {
          drawSelfLoop(ctx, pa.x, pa.y, 16, st);
          continue;
        }

        const both = R[b][a];
        const bend = both ? ((a < b) ? 1 : -1) : 0;
        drawArrow(ctx, pa.x, pa.y, pb.x, pb.y, bend, st);
      }
    }

    ctx.save();
    ctx.setLineDash([6, 6]);
    for (const k of state.hiEdges) {
      const parts = String(k).split(',');
      if (parts.length !== 2) continue;
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (R[a] && R[a][b]) continue;
      if (!state.pos[a] || !state.pos[b]) continue;

      const st = { stroke: 'rgba(255,209,102,0.85)', width: 2.1, alpha: 0.55 };
      ctx.globalAlpha = st.alpha;
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const pa = state.pos[a];
      const pb = state.pos[b];
      if (a === b) {
        drawSelfLoop(ctx, pa.x, pa.y, 16, st);
      } else {
        const both = R[b] ? R[b][a] : false;
        const bend = both ? ((a < b) ? 1 : -1) : 0;
        drawArrow(ctx, pa.x, pa.y, pb.x, pb.y, bend, st);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawSelfLoop(ctx, x, y, r, st) {
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.9, r, Math.PI * 0.25, Math.PI * 2.25);
    ctx.stroke();
    const ax = x + r * 1.55;
    const ay = y - r * 1.25;
    drawArrowHead(ctx, ax - 6, ay - 2, ax, ay, st);
  }

  function drawArrow(ctx, x1, y1, x2, y2, bend, st) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const nodeR = 16;
    const sx = x1 + ux * nodeR;
    const sy = y1 + uy * nodeR;
    const ex = x2 - ux * (nodeR + 2);
    const ey = y2 - uy * (nodeR + 2);

    const px = -uy;
    const py = ux;
    const k = bend * 22;
    const cx = (sx + ex) / 2 + px * k;
    const cy = (sy + ey) / 2 + py * k;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    const t = 0.92;
    const qx = quadPoint(sx, cx, ex, t);
    const qy = quadPoint(sy, cy, ey, t);
    const qx2 = quadPoint(sx, cx, ex, t - 0.02);
    const qy2 = quadPoint(sy, cy, ey, t - 0.02);
    drawArrowHead(ctx, qx2, qy2, qx, qy, st);
  }

  function quadPoint(p0, p1, p2, t) {
    const u = 1 - t;
    return u * u * p0 + 2 * u * t * p1 + t * t * p2;
  }

  function drawArrowHead(ctx, xFrom, yFrom, xTo, yTo, st) {
    const dx = xTo - xFrom;
    const dy = yTo - yFrom;
    const ang = Math.atan2(dy, dx);
    const size = 7.5 + (st.width - 1.4) * 1.1;
    ctx.fillStyle = st.stroke;
    ctx.beginPath();
    ctx.moveTo(xTo, yTo);
    ctx.lineTo(xTo - Math.cos(ang - 0.55) * size, yTo - Math.sin(ang - 0.55) * size);
    ctx.lineTo(xTo - Math.cos(ang + 0.55) * size, yTo - Math.sin(ang + 0.55) * size);
    ctx.closePath();
    ctx.fill();
  }

  function nodeStyle(i) {
    const sel = state.selectedNode === i;
    const hi = state.hiNodes.has(i);
    if (sel && hi) return { fill: 'rgba(255,209,102,0.34)', stroke: 'rgba(255,209,102,0.95)' };
    if (hi) return { fill: 'rgba(255,209,102,0.20)', stroke: 'rgba(255,209,102,0.85)' };
    if (sel) return { fill: 'rgba(121,167,255,0.22)', stroke: 'rgba(121,167,255,0.95)' };
    return { fill: 'rgba(255,255,255,0.06)', stroke: 'rgba(255,255,255,0.16)' };
  }

  function drawNodes(ctx) {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      const p = state.pos[i];
      const st = nodeStyle(i);
      ctx.fillStyle = st.fill;
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.90)';
      ctx.font = '12px ' + getComputedStyle(document.documentElement).getPropertyValue('--mono');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }
  }

  function buildSentenceUI() {
    els.sentences.innerHTML = '';
    SENTENCES.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'sentence';
      card.dataset.sid = s.id;

      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.textContent = String(idx + 1);

      const body = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'sentenceName';
      name.textContent = s.name;
      const form = document.createElement('div');
      form.className = 'sentenceForm';
      form.textContent = s.form;
      body.appendChild(name);
      body.appendChild(form);

      card.appendChild(badge);
      card.appendChild(body);
      card.addEventListener('click', () => {
        state.selectedSentence = s.id;
        evaluate();
        save();
      });

      els.sentences.appendChild(card);
    });
  }

  function evaluate() {
    const s = SENTENCES.find((x) => x.id === state.selectedSentence) || SENTENCES[0];
    state.selectedSentence = s.id;
    const res = s.check(state.R);
    state.hiNodes = res.hiNodes || new Set();
    state.hiEdges = res.hiEdges || new Set();

    els.selectedName.textContent = s.name;
    els.status.textContent = res.holds ? 'Holds' : 'Fails';
    els.status.classList.toggle('ok', !!res.holds);
    els.status.classList.toggle('bad', !res.holds);
    els.witness.textContent = res.witnessText || '';
    els.witness.classList.toggle('dim', !res.witnessText);

    [...els.sentences.querySelectorAll('.sentence')].forEach((el) => {
      el.classList.toggle('active', el.dataset.sid === s.id);
    });

    buildMatrix();
    draw();
  }

  function buildMatrix() {
    const n = state.n;
    const grid = document.createElement('div');
    grid.className = 'matrixGrid';
    grid.style.gridTemplateColumns = `repeat(${n + 1}, 28px)`;
    grid.style.gridTemplateRows = `repeat(${n + 1}, 28px)`;

    const mk = (cls, text) => {
      const d = document.createElement('div');
      d.className = 'mCell ' + cls;
      d.textContent = text;
      return d;
    };

    grid.appendChild(mk('mHdr corner', ''));
    for (let y = 0; y < n; y++) grid.appendChild(mk('mHdr', String(y)));

    for (let x = 0; x < n; x++) {
      grid.appendChild(mk('mHdr', String(x)));
      for (let y = 0; y < n; y++) {
        const cell = document.createElement('div');
        cell.className = 'mCell';
        const on = !!state.R[x][y];
        const key = edgesKey(x, y);
        const hi = state.hiEdges.has(key);
        cell.classList.toggle('on', on);
        cell.classList.toggle('hi', hi);
        cell.textContent = on ? '1' : '';
        cell.title = `R(${x},${y})`;
        cell.addEventListener('click', () => {
          state.R[x][y] = !state.R[x][y];
          toast(state.R[x][y] ? `On: R(${x},${y})` : `Off: R(${x},${y})`);
          state.selectedNode = null;
          evaluate();
          save();
        });
        grid.appendChild(cell);
      }
    }

    els.matrix.innerHTML = '';
    els.matrix.appendChild(grid);
  }

  function setSize(n) {
    const nn = clamp(Number(n), 2, 10);
    if (nn === state.n) return;
    state.R = resizeRelation(state.R, nn);
    state.n = nn;
    state.selectedNode = null;
    els.size.value = String(nn);
    els.sizeVal.textContent = String(nn);
    layout();
    evaluate();
    save();
  }

  function randomize() {
    const n = state.n;
    const p = 0.22 + (n / 10) * 0.06;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        state.R[x][y] = Math.random() < p;
      }
    }
    toast('Random relation.');
    state.selectedNode = null;
    evaluate();
    save();
  }

  function clearAll() {
    const n = state.n;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) state.R[x][y] = false;
    toast('Cleared.');
    state.selectedNode = null;
    evaluate();
    save();
  }

  function shuffleLayout() {
    state.nonce = randid();
    layout();
    toast('Shuffled.');
    draw();
    save();
  }

  function hitNode(x, y) {
    const n = state.n;
    let best = null;
    let bestD = 1e9;
    for (let i = 0; i < n; i++) {
      const p = state.pos[i];
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return bestD <= 19 ? best : null;
  }

  function onCanvasClick(ev) {
    const rect = els.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const node = hitNode(x, y);
    if (node == null) {
      state.selectedNode = null;
      draw();
      return;
    }

    if (state.selectedNode == null) {
      state.selectedNode = node;
      toast(`Selected x = ${node}. Pick y to toggle R(x,y).`);
      draw();
      return;
    }

    const x0 = state.selectedNode;
    const y0 = node;
    state.R[x0][y0] = !state.R[x0][y0];
    toast(state.R[x0][y0] ? `On: R(${x0},${y0})` : `Off: R(${x0},${y0})`);
    state.selectedNode = null;
    evaluate();
    save();
  }

  function init() {
    load();
    els.size.value = String(state.n);
    els.sizeVal.textContent = String(state.n);
    buildSentenceUI();
    layout();

    els.size.addEventListener('input', (e) => {
      els.sizeVal.textContent = String(e.target.value);
    });
    els.size.addEventListener('change', (e) => {
      setSize(e.target.value);
    });

    els.btnRandom.addEventListener('click', randomize);
    els.btnClear.addEventListener('click', clearAll);
    els.btnShuffle.addEventListener('click', shuffleLayout);
    els.canvas.addEventListener('click', onCanvasClick);

    const ro = new ResizeObserver(() => {
      layout();
      draw();
    });
    ro.observe(els.canvas);

    evaluate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
