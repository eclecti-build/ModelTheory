(() => {
  'use strict';

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const canvas = $('canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const formulaInput = $('formula');
  const examples = $('examples');
  const statusEl = $('status');
  const satEl = $('sat');
  const selEl = $('sel');
  const randomizeBtn = $('randomize');
  const resetBtn = $('reset');
  const helpBtn = $('help');
  const helpDialog = $('helpDialog');
  const closeHelp = $('closeHelp');

  const STORE_KEY = 'gf2-j8e.kripkeSketchpad.v1';
  const ATOMS = ['p', 'q', 'r'];

  const WORLD_COUNT = 8;
  const NODE_R = 22;

  /** @type {{nodes: Array<{id:number,x:number,y:number,v:number}>, edges:Set<string>, formula:string, selected:number|null, edgeSource:number|null}} */
  const model = {
    nodes: [],
    edges: new Set(),
    formula: '<>p',
    selected: null,
    edgeSource: null,
  };

  let parseState = { ast: null, error: null };
  let sat = new Set();
  let pointer = {
    down: false,
    draggingId: null,
    moved: false,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
  };

  let saveTimer = null;
  const scheduleSave = () => {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      persist();
    }, 250);
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  const edgeKey = (a, b) => `${a}>${b}`;

  const nowOk = (msg) => setStatus(msg, 'ok');
  const nowWarn = (msg) => setStatus(msg, 'warn');
  const nowErr = (msg) => setStatus(msg, 'err');

  function setStatus(msg, kind) {
    statusEl.textContent = msg || '';
    statusEl.style.color =
      kind === 'ok' ? 'var(--muted)' : kind === 'warn' ? 'var(--warn)' : 'var(--bad)';
  }

  function resetToDefault() {
    const { w, h } = getStageSize();
    model.nodes = makeDefaultNodes(w, h);
    model.edges = makeDefaultEdges();
    model.selected = null;
    model.edgeSource = null;
    model.formula = '<>(p & <>q)';
    formulaInput.value = model.formula;
    parseState = parseFormula(model.formula);
    evaluateSatisfaction();
    scheduleSave();
    nowOk('Reset.');
  }

  function randomize() {
    for (const n of model.nodes) n.v = (Math.random() * 8) | 0;
    model.edges = new Set();
    for (let a = 0; a < WORLD_COUNT; a++) {
      const out = 1 + ((Math.random() * 3) | 0);
      for (let k = 0; k < out; k++) {
        const b = (Math.random() * WORLD_COUNT) | 0;
        if (a !== b) model.edges.add(edgeKey(a, b));
      }
    }
    model.edgeSource = null;
    evaluateSatisfaction();
    scheduleSave();
    nowOk('Randomized.');
  }

  function makeDefaultNodes(w, h) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.min(w, h) * 0.34;
    const nodes = [];
    for (let i = 0; i < WORLD_COUNT; i++) {
      const t = (i / WORLD_COUNT) * Math.PI * 2 - Math.PI / 2;
      nodes.push({
        id: i,
        x: cx + Math.cos(t) * rad,
        y: cy + Math.sin(t) * rad,
        v: (Math.random() * 8) | 0,
      });
    }
    return nodes;
  }

  function makeDefaultEdges() {
    const edges = new Set();
    for (let i = 0; i < WORLD_COUNT; i++) edges.add(edgeKey(i, (i + 1) % WORLD_COUNT));
    edges.add(edgeKey(0, 2));
    edges.add(edgeKey(2, 5));
    edges.add(edgeKey(5, 1));
    edges.add(edgeKey(7, 3));
    return edges;
  }

  function getStageSize() {
    const rect = canvas.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (model.nodes.length === 0) {
      model.nodes = makeDefaultNodes(rect.width, rect.height);
      model.edges = makeDefaultEdges();
      model.formula = '<>(p & <>q)';
      formulaInput.value = model.formula;
      parseState = parseFormula(model.formula);
      evaluateSatisfaction();
    }
  }

  function persist() {
    const data = {
      nodes: model.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, v: n.v })),
      edges: [...model.edges],
      formula: model.formula,
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function restore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) return false;
      const nodes = [];
      for (const n of data.nodes) {
        if (typeof n.id !== 'number') return false;
        nodes.push({
          id: n.id,
          x: typeof n.x === 'number' ? n.x : 0,
          y: typeof n.y === 'number' ? n.y : 0,
          v: typeof n.v === 'number' ? (n.v | 0) & 7 : 0,
        });
      }
      nodes.sort((a, b) => a.id - b.id);
      if (nodes.length !== WORLD_COUNT) return false;
      model.nodes = nodes;
      model.edges = new Set(data.edges.filter((e) => typeof e === 'string'));
      model.formula = typeof data.formula === 'string' ? data.formula : '<>(p & <>q)';
      formulaInput.value = model.formula;
      parseState = parseFormula(model.formula);
      evaluateSatisfaction();
      return true;
    } catch {
      return false;
    }
  }

  function factsFromV(v) {
    return {
      p: !!(v & 1),
      q: !!(v & 2),
      r: !!(v & 4),
    };
  }

  function buildSucc() {
    const succ = Array.from({ length: WORLD_COUNT }, () => []);
    for (const e of model.edges) {
      const [aRaw, bRaw] = e.split('>');
      const a = Number(aRaw);
      const b = Number(bRaw);
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0) {
        if (a < WORLD_COUNT && b < WORLD_COUNT && a !== b) succ[a].push(b);
      }
    }
    return succ;
  }

  function evaluateSatisfaction() {
    sat = new Set();
    if (!parseState.ast) {
      renderSide();
      return;
    }
    const succ = buildSucc();
    const memo = new Map();

    const evalAt = (world, node) => {
      const key = `${world}|${node.id}`;
      if (memo.has(key)) return memo.get(key);
      let res = false;
      switch (node.type) {
        case 'const':
          res = node.value;
          break;
        case 'atom': {
          const f = factsFromV(model.nodes[world].v);
          res = !!f[node.name];
          break;
        }
        case 'not':
          res = !evalAt(world, node.a);
          break;
        case 'and':
          res = evalAt(world, node.a) && evalAt(world, node.b);
          break;
        case 'or':
          res = evalAt(world, node.a) || evalAt(world, node.b);
          break;
        case 'imp':
          res = !evalAt(world, node.a) || evalAt(world, node.b);
          break;
        case 'box': {
          const out = succ[world];
          res = out.length === 0 ? true : out.every((w2) => evalAt(w2, node.a));
          break;
        }
        case 'dia': {
          const out = succ[world];
          res = out.some((w2) => evalAt(w2, node.a));
          break;
        }
        default:
          res = false;
      }
      memo.set(key, res);
      return res;
    };

    for (let w = 0; w < WORLD_COUNT; w++) {
      if (evalAt(w, parseState.ast)) sat.add(w);
    }
    renderSide();
  }

  function renderSide() {
    if (!parseState.ast) {
      satEl.textContent = parseState.error ? parseState.error.short : 'Enter a formula.';
    } else {
      const list = [...sat].sort((a, b) => a - b).map((w) => `w${w}`);
      satEl.textContent =
        list.length === 0 ? 'No worlds satisfy it.' : `Satisfying worlds: ${list.join(', ')}`;
    }

    if (model.selected == null) {
      selEl.textContent = 'None.';
      return;
    }
    const w = model.selected;
    const f = factsFromV(model.nodes[w].v);
    const out = buildSucc()[w];
    const bits = ATOMS.map((a) => `${a}:${f[a] ? '1' : '0'}`).join(' ');
    const outs = out.length ? out.map((x) => `w${x}`).join(', ') : '(none)';
    selEl.textContent = `w${w}\n${bits}\n→ ${outs}`;
  }

  function tokenize(src) {
    const tokens = [];
    let i = 0;
    const push = (type, value, at) => tokens.push({ type, value, at });
    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\n' || c === '\t' || c === '\r') {
        i++;
        continue;
      }
      if (c === '(' || c === ')' || c === '!' || c === '&' || c === '|') {
        push(c, c, i);
        i++;
        continue;
      }
      if (c === '-' && src.slice(i, i + 2) === '->') {
        push('->', '->', i);
        i += 2;
        continue;
      }
      if (c === '[' && src.slice(i, i + 2) === '[]') {
        push('[]', '[]', i);
        i += 2;
        continue;
      }
      if (c === '<' && src.slice(i, i + 2) === '<>') {
        push('<>', '<>', i);
        i += 2;
        continue;
      }
      if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) {
        let j = i + 1;
        while (j < src.length) {
          const d = src[j];
          if ((d >= 'a' && d <= 'z') || (d >= 'A' && d <= 'Z')) j++;
          else break;
        }
        const word = src.slice(i, j);
        push('id', word, i);
        i = j;
        continue;
      }
      return { tokens: null, error: { short: `Unexpected '${c}' at ${i + 1}.` } };
    }
    push('$', '$', i);
    return { tokens, error: null };
  }

  function parseFormula(src) {
    const tk = tokenize(src);
    if (!tk.tokens) return { ast: null, error: { short: tk.error.short } };
    const tokens = tk.tokens;
    let p = 0;
    let nextId = 1;

    const peek = () => tokens[p];
    const eat = (type) => {
      if (peek().type !== type) return null;
      p++;
      return tokens[p - 1];
    };

    const make = (node) => {
      node.id = nextId++;
      return node;
    };

    const fail = (short) => {
      throw new Error(short);
    };

    const parsePrimary = () => {
      const t = peek();
      if (eat('(')) {
        const inside = parseImp();
        if (!eat(')')) fail('Missing closing parenthesis.');
        return inside;
      }
      if (t.type === 'id') {
        p++;
        if (t.value === 'T') return make({ type: 'const', value: true });
        if (t.value === 'F') return make({ type: 'const', value: false });
        if (!ATOMS.includes(t.value)) fail(`Unknown atom '${t.value}'. Use p, q, r, T, F.`);
        return make({ type: 'atom', name: t.value });
      }
      fail('Expected an atom, T, F, or ( ... ).');
    };

    const parseUnary = () => {
      const t = peek();
      if (eat('!')) return make({ type: 'not', a: parseUnary() });
      if (eat('[]')) return make({ type: 'box', a: parseUnary() });
      if (eat('<>')) return make({ type: 'dia', a: parseUnary() });
      return parsePrimary();
    };

    const parseAnd = () => {
      let left = parseUnary();
      while (eat('&')) left = make({ type: 'and', a: left, b: parseUnary() });
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (eat('|')) left = make({ type: 'or', a: left, b: parseAnd() });
      return left;
    };

    const parseImp = () => {
      const left = parseOr();
      if (eat('->')) return make({ type: 'imp', a: left, b: parseImp() });
      return left;
    };

    try {
      const ast = parseImp();
      if (peek().type !== '$') fail('Unexpected trailing input.');
      return { ast, error: null };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Parse error.';
      return { ast: null, error: { short: msg } };
    }
  }

  function hitNode(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const n of model.nodes) {
      const d = dist2(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best && bestD <= (NODE_R + 10) * (NODE_R + 10) ? best : null;
  }

  function getPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (evt.clientX - rect.left),
      y: (evt.clientY - rect.top),
    };
  }

  function toggleEdgeTo(targetId) {
    if (model.edgeSource == null) {
      model.edgeSource = targetId;
      model.selected = targetId;
      nowOk(`Arrow source: w${targetId}`);
      return;
    }
    const a = model.edgeSource;
    const b = targetId;
    if (a === b) {
      model.edgeSource = null;
      nowOk('Arrow source cleared.');
      return;
    }
    const k = edgeKey(a, b);
    if (model.edges.has(k)) model.edges.delete(k);
    else model.edges.add(k);
    model.edgeSource = null;
    evaluateSatisfaction();
    scheduleSave();
  }

  function cycleFacts(id) {
    const n = model.nodes[id];
    n.v = (n.v + 1) & 7;
    evaluateSatisfaction();
    scheduleSave();
  }

  function onPointerDown(evt) {
    const pos = getPos(evt);
    pointer.down = true;
    pointer.moved = false;
    pointer.startX = pos.x;
    pointer.startY = pos.y;

    const hit = hitNode(pos.x, pos.y);
    if (!hit) {
      model.selected = null;
      model.edgeSource = null;
      renderSide();
      return;
    }

    model.selected = hit.id;
    renderSide();

    if (evt.shiftKey) {
      toggleEdgeTo(hit.id);
      return;
    }

    pointer.draggingId = hit.id;
    pointer.offsetX = pos.x - hit.x;
    pointer.offsetY = pos.y - hit.y;
  }

  function onPointerMove(evt) {
    if (!pointer.down) return;
    const pos = getPos(evt);
    const dx = pos.x - pointer.startX;
    const dy = pos.y - pointer.startY;
    if (dx * dx + dy * dy > 16) pointer.moved = true;

    if (pointer.draggingId != null) {
      const n = model.nodes[pointer.draggingId];
      const { w, h } = getStageSize();
      n.x = clamp(pos.x - pointer.offsetX, NODE_R + 8, w - NODE_R - 8);
      n.y = clamp(pos.y - pointer.offsetY, NODE_R + 8, h - NODE_R - 8);
      scheduleSave();
    }
  }

  function onPointerUp(evt) {
    if (!pointer.down) return;
    pointer.down = false;
    const dragId = pointer.draggingId;
    pointer.draggingId = null;
    if (dragId != null && !pointer.moved && !evt.shiftKey) cycleFacts(dragId);
  }

  function draw() {
    const { w, h } = getStageSize();
    ctx.clearRect(0, 0, w, h);
    drawBackdrop(w, h);
    drawEdges();
    drawNodes();
    requestAnimationFrame(draw);
  }

  function drawBackdrop(w, h) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#070712';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#171734';
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEdges() {
    for (const e of model.edges) {
      const [aRaw, bRaw] = e.split('>');
      const a = Number(aRaw);
      const b = Number(bRaw);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (a < 0 || a >= WORLD_COUNT || b < 0 || b >= WORLD_COUNT) continue;
      const A = model.nodes[a];
      const B = model.nodes[b];
      drawArrow(A.x, A.y, B.x, B.y, a === model.edgeSource);
    }
  }

  function drawArrow(ax, ay, bx, by, highlight) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const startX = ax + ux * (NODE_R + 6);
    const startY = ay + uy * (NODE_R + 6);
    const endX = bx - ux * (NODE_R + 10);
    const endY = by - uy * (NODE_R + 10);

    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = highlight ? 'rgba(138,162,255,.92)' : 'rgba(164,164,191,.55)';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    const ah = 10;
    const aw = 7;
    const leftX = endX - ux * ah - uy * aw;
    const leftY = endY - uy * ah + ux * aw;
    const rightX = endX - ux * ah + uy * aw;
    const rightY = endY - uy * ah - ux * aw;
    ctx.fillStyle = highlight ? 'rgba(138,162,255,.92)' : 'rgba(164,164,191,.55)';
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawNodes() {
    for (const n of model.nodes) drawNode(n);
  }

  function drawNode(n) {
    const satisfied = sat.has(n.id);
    const selected = model.selected === n.id;
    const edgeSource = model.edgeSource === n.id;

    ctx.save();

    const g = ctx.createRadialGradient(n.x - 8, n.y - 10, 4, n.x, n.y, NODE_R + 18);
    g.addColorStop(0, satisfied ? 'rgba(70,255,154,.22)' : 'rgba(138,162,255,.14)');
    g.addColorStop(1, 'rgba(10,10,20,.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, NODE_R + 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(13,13,28,.82)';
    ctx.strokeStyle = selected
      ? 'rgba(255,209,102,.95)'
      : edgeSource
        ? 'rgba(138,162,255,.95)'
        : satisfied
          ? 'rgba(70,255,154,.85)'
          : 'rgba(35,35,69,.95)';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(n.x, n.y, NODE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(233,233,242,.92)';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`w${n.id}`, n.x, n.y - 6);

    const f = factsFromV(n.v);
    const row = ATOMS.map((a) => (f[a] ? a.toUpperCase() : a)).join(' ');
    ctx.fillStyle = satisfied ? 'rgba(70,255,154,.95)' : 'rgba(164,164,191,.88)';
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.fillText(row, n.x, n.y + 10);
    ctx.restore();
  }

  function wireUi() {
    formulaInput.addEventListener('input', () => {
      model.formula = formulaInput.value;
      parseState = parseFormula(model.formula);
      if (parseState.error) nowErr(parseState.error.short);
      else nowOk('OK');
      evaluateSatisfaction();
      scheduleSave();
    });

    examples.addEventListener('change', () => {
      formulaInput.value = examples.value;
      model.formula = examples.value;
      parseState = parseFormula(model.formula);
      if (parseState.error) nowErr(parseState.error.short);
      else nowOk('OK');
      evaluateSatisfaction();
      scheduleSave();
    });

    randomizeBtn.addEventListener('click', () => randomize());
    resetBtn.addEventListener('click', () => {
      try {
        localStorage.removeItem(STORE_KEY);
      } catch {
        // ignore
      }
      resetToDefault();
    });

    helpBtn.addEventListener('click', () => {
      if (typeof helpDialog.showModal === 'function') helpDialog.showModal();
      else helpDialog.setAttribute('open', 'open');
    });
    closeHelp.addEventListener('click', () => helpDialog.close());
    helpDialog.addEventListener('click', (e) => {
      if (e.target === helpDialog) helpDialog.close();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    window.addEventListener('resize', () => {
      resize();
      evaluateSatisfaction();
    });
  }

  function boot() {
    wireUi();
    resize();
    const restored = restore();
    if (!restored) resetToDefault();
    if (parseState.error) nowErr(parseState.error.short);
    else nowOk('OK');
    draw();
  }

  boot();
})();

