(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  const DEFAULT_FORMULAS = [
    'forall x. exists y. R(x,y)',
    'exists x. P(x) & forall y. (R(x,y) -> Q(y))',
    'forall x. (P(x) -> exists y. (R(x,y) & P(y)))',
    'forall x. forall y. (R(x,y) -> !R(y,x))',
  ].join('\n');

  const state = {
    n: 5,
    unary: { P: [], Q: [] },
    binary: { R: [] },
    rotation: 0,
  };

  function ensureShape() {
    const n = state.n;
    for (const name of ['P', 'Q']) {
      const arr = state.unary[name] || [];
      const next = Array.from({ length: n }, (_, i) => Boolean(arr[i]));
      state.unary[name] = next;
    }
    const old = state.binary.R || [];
    const nextR = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => Boolean(old[i]?.[j]))
    );
    state.binary.R = nextR;
  }

  function randomize(strength = 0.35) {
    const n = state.n;
    for (const name of ['P', 'Q']) {
      state.unary[name] = Array.from({ length: n }, () => Math.random() < strength);
    }
    state.binary.R = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => Math.random() < strength)
    );
  }

  function resetModel() {
    state.n = 5;
    ensureShape();
    randomize(0.32);
    state.rotation = 0;
  }

  const els = {
    domainSize: $('#domainSize'),
    domainSizeValue: $('#domainSizeValue'),
    unaryTable: $('#unaryTable'),
    binaryGrid: $('#binaryGrid'),
    formulaInput: $('#formulaInput'),
    parseStatus: $('#parseStatus'),
    results: $('#results'),
    perfNote: $('#perfNote'),
    btnCheck: $('#btnCheck'),
    btnReset: $('#btnReset'),
    btnSurprise: $('#btnSurprise'),
    btnClearR: $('#btnClearR'),
    btnMakeSym: $('#btnMakeSym'),
    btnMakeRef: $('#btnMakeRef'),
    canvas: $('#modelCanvas'),
  };

  function elementName(i) {
    return `a${i}`;
  }

  function buildUnaryTable() {
    const root = document.createElement('div');

    const head = document.createElement('div');
    head.className = 'trow';
    head.innerHTML = `
      <div class="tname">elem</div>
      <div class="tname">P</div>
      <div class="tname">Q</div>
    `;
    root.appendChild(head);

    for (let i = 0; i < state.n; i++) {
      const row = document.createElement('div');
      row.className = 'trow';

      const nm = document.createElement('div');
      nm.className = 'tname';
      nm.textContent = elementName(i);
      row.appendChild(nm);

      for (const pred of ['P', 'Q']) {
        const lab = document.createElement('label');
        lab.className = 'chk';

        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(state.unary[pred][i]);
        input.addEventListener('change', () => {
          state.unary[pred][i] = input.checked;
          requestRender();
        });

        const txt = document.createElement('span');
        txt.textContent = `${pred}(${elementName(i)})`;
        txt.className = 'mono';

        lab.appendChild(input);
        lab.appendChild(txt);
        row.appendChild(lab);
      }

      root.appendChild(row);
    }

    els.unaryTable.replaceChildren(root);
  }

  function buildBinaryGrid() {
    const wrap = document.createElement('div');

    const head = document.createElement('div');
    head.className = 'gridHead';
    const corner = document.createElement('div');
    corner.className = 'corner';
    head.appendChild(corner);

    const cols = document.createElement('div');
    cols.className = 'gridCols';
    for (let j = 0; j < state.n; j++) {
      const c = document.createElement('div');
      c.className = 'gridColLab';
      c.textContent = elementName(j);
      cols.appendChild(c);
    }
    head.appendChild(cols);
    wrap.appendChild(head);

    const body = document.createElement('div');
    body.className = 'gridBody';

    for (let i = 0; i < state.n; i++) {
      const r = document.createElement('div');
      r.className = 'gridRow';

      const lab = document.createElement('div');
      lab.className = 'gridRowLab';
      lab.textContent = elementName(i);
      r.appendChild(lab);

      const cells = document.createElement('div');
      cells.className = 'gridCells';

      for (let j = 0; j < state.n; j++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(state.binary.R[i][j]);
        input.addEventListener('change', () => {
          state.binary.R[i][j] = input.checked;
          requestRender();
        });
        cell.appendChild(input);
        cells.appendChild(cell);
      }

      r.appendChild(cells);
      body.appendChild(r);
    }

    wrap.appendChild(body);
    els.binaryGrid.replaceChildren(wrap);
  }

  function syncDomainUI() {
    els.domainSize.value = String(state.n);
    els.domainSizeValue.textContent = String(state.n);
  }

  function rebuildModelUI() {
    ensureShape();
    syncDomainUI();
    buildUnaryTable();
    buildBinaryGrid();
    requestRender();
  }

  function clearRelation() {
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) state.binary.R[i][j] = false;
    rebuildModelUI();
  }

  function makeSymmetric() {
    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        const v = state.binary.R[i][j] || state.binary.R[j][i];
        state.binary.R[i][j] = v;
        state.binary.R[j][i] = v;
      }
    }
    rebuildModelUI();
  }

  function makeReflexive() {
    for (let i = 0; i < state.n; i++) state.binary.R[i][i] = true;
    rebuildModelUI();
  }

  function setParseStatus(msg, ok) {
    els.parseStatus.textContent = msg;
    els.parseStatus.style.color = ok ? 'rgba(95,240,163,0.85)' : 'rgba(255,109,122,0.9)';
  }

  function parseLines(text) {
    return text
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('#'));
  }

  function formatEnv(env) {
    const keys = Object.keys(env).sort();
    if (keys.length === 0) return '';
    const parts = keys.map((k) => `${k}=${elementName(env[k])}`);
    return parts.join(', ');
  }

  function showResults(items, perf) {
    els.results.replaceChildren();
    if (items.length === 0) {
      els.results.textContent = 'No formulas to check.';
      return;
    }

    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'res';

      const badge = document.createElement('div');
      badge.className = `badge ${it.ok ? 'badge--ok' : 'badge--no'}`;
      badge.textContent = it.ok ? 'true' : 'false';
      row.appendChild(badge);

      const right = document.createElement('div');
      const line = document.createElement('div');
      line.className = 'res__line';
      line.textContent = it.line;
      right.appendChild(line);

      const note = document.createElement('div');
      note.className = 'res__note';
      if (it.error) {
        note.textContent = it.error;
      } else if (it.ok && it.witness && Object.keys(it.witness).length) {
        note.textContent = `Witness: ${formatEnv(it.witness)}.`;
      } else if (!it.ok && it.counterexample && Object.keys(it.counterexample).length) {
        note.textContent = `Counterexample: ${formatEnv(it.counterexample)}.`;
      } else {
        note.textContent = it.ok ? 'Holds in this model.' : 'Fails in this model.';
      }
      right.appendChild(note);
      row.appendChild(right);

      els.results.appendChild(row);
    }

    els.perfNote.textContent = perf ? `${perf}` : '';
  }

  // Tokenizer and parser
  function tokenize(input) {
    const s = input.replaceAll('∀', 'forall').replaceAll('∃', 'exists');
    const tokens = [];
    let i = 0;
    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (s.startsWith('<->', i)) {
        tokens.push({ type: 'op', value: '<->' });
        i += 3;
        continue;
      }
      if (s.startsWith('->', i)) {
        tokens.push({ type: 'op', value: '->' });
        i += 2;
        continue;
      }
      if ('()=,.&|!'.includes(c)) {
        const map = { '(': 'lp', ')': 'rp', '=': 'eq', ',': 'comma', '.': 'dot', '&': 'op', '|': 'op', '!': 'op' };
        tokens.push({ type: map[c], value: c });
        i++;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const w = s.slice(i, j);
        const low = w.toLowerCase();
        if (low === 'forall' || low === 'exists') tokens.push({ type: 'quant', value: low });
        else tokens.push({ type: 'id', value: w });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${c}".`);
    }
    tokens.push({ type: 'eof', value: '' });
    return tokens;
  }

  function parseFormula(input) {
    const tokens = tokenize(input);
    let p = 0;
    const peek = () => tokens[p];
    const take = () => tokens[p++];
    const expect = (type, value) => {
      const t = take();
      if (t.type !== type || (value !== undefined && t.value !== value)) {
        const got = t.type === 'eof' ? 'end of input' : `"${t.value}"`;
        throw new Error(`Expected ${value ? `"${value}"` : type}, got ${got}.`);
      }
      return t;
    };

    const isOp = (v) => peek().type === 'op' && peek().value === v;

    function parseExpr() {
      return parseIff();
    }

    function parseIff() {
      let node = parseImpl();
      while (isOp('<->')) {
        take();
        node = { type: 'bin', op: '<->', left: node, right: parseImpl() };
      }
      return node;
    }

    function parseImpl() {
      let node = parseOr();
      while (isOp('->')) {
        take();
        node = { type: 'bin', op: '->', left: node, right: parseOr() };
      }
      return node;
    }

    function parseOr() {
      let node = parseAnd();
      while (isOp('|')) {
        take();
        node = { type: 'bin', op: '|', left: node, right: parseAnd() };
      }
      return node;
    }

    function parseAnd() {
      let node = parseNot();
      while (isOp('&')) {
        take();
        node = { type: 'bin', op: '&', left: node, right: parseNot() };
      }
      return node;
    }

    function parseNot() {
      if (isOp('!')) {
        take();
        return { type: 'not', expr: parseNot() };
      }
      return parseAtom();
    }

    function parseAtom() {
      const t = peek();
      if (t.type === 'quant') {
        const q = take().value;
        const v = expect('id').value;
        expect('dot', '.');
        const body = parseExpr();
        return { type: 'quant', quant: q, var: v, body };
      }
      if (t.type === 'lp') {
        take();
        const inside = parseExpr();
        expect('rp', ')');
        return inside;
      }
      if (t.type === 'id') {
        const id = take().value;
        if (peek().type === 'eq') {
          take();
          const rhs = expect('id').value;
          return { type: 'eq', left: id, right: rhs };
        }
        if (peek().type === 'lp') {
          take();
          const args = [];
          if (peek().type !== 'rp') {
            args.push(expect('id').value);
            while (peek().type === 'comma') {
              take();
              args.push(expect('id').value);
            }
          }
          expect('rp', ')');
          if (args.length < 1 || args.length > 2) throw new Error('Predicates must have 1 or 2 arguments.');
          return { type: 'pred', name: id, args };
        }
        throw new Error(`Unexpected identifier "${id}". Use "${id}(...)" for a predicate, or "${id}=${id}" for equality.`);
      }
      throw new Error(`Unexpected token "${t.value}".`);
    }

    const ast = parseExpr();
    expect('eof');
    return ast;
  }

  // Evaluator with small witness support
  function evalNode(node, env) {
    const dom = state.n;

    const getVar = (name) => {
      const v = env[name];
      if (v === undefined) throw new Error(`Unbound variable "${name}".`);
      return v;
    };

    const evalPred = (name, args) => {
      if (args.length === 1) {
        const v = getVar(args[0]);
        const arr = state.unary[name];
        return Boolean(arr?.[v]);
      }
      const a = getVar(args[0]);
      const b = getVar(args[1]);
      const mat = state.binary[name];
      return Boolean(mat?.[a]?.[b]);
    };

    function cloneEnv(e) {
      return Object.assign({}, e);
    }

    function walk(n) {
      switch (n.type) {
        case 'pred': {
          return { ok: evalPred(n.name, n.args), env: cloneEnv(env) };
        }
        case 'eq': {
          const ok = getVar(n.left) === getVar(n.right);
          return { ok, env: cloneEnv(env) };
        }
        case 'not': {
          const r = walk(n.expr);
          return { ok: !r.ok, env: r.env };
        }
        case 'bin': {
          if (n.op === '&') {
            const l = walk(n.left);
            if (!l.ok) return l;
            return walk(n.right);
          }
          if (n.op === '|') {
            const l = walk(n.left);
            if (l.ok) return l;
            return walk(n.right);
          }
          if (n.op === '->') {
            const l = walk(n.left);
            if (!l.ok) return { ok: true, env: l.env };
            const r = walk(n.right);
            return { ok: r.ok, env: r.env };
          }
          if (n.op === '<->') {
            const l = walk(n.left);
            const lOk = l.ok;
            const r = walk(n.right);
            const ok = lOk === r.ok;
            return { ok, env: ok ? r.env : r.env };
          }
          throw new Error(`Unknown operator "${n.op}".`);
        }
        case 'quant': {
          const prev = env[n.var];
          if (n.quant === 'exists') {
            for (let i = 0; i < dom; i++) {
              env[n.var] = i;
              const r = walk(n.body);
              if (r.ok) return { ok: true, env: cloneEnv(env) };
            }
            if (prev === undefined) delete env[n.var];
            else env[n.var] = prev;
            return { ok: false, env: cloneEnv(env) };
          }
          if (n.quant === 'forall') {
            for (let i = 0; i < dom; i++) {
              env[n.var] = i;
              const r = walk(n.body);
              if (!r.ok) return { ok: false, env: cloneEnv(env) };
            }
            if (prev === undefined) delete env[n.var];
            else env[n.var] = prev;
            return { ok: true, env: cloneEnv(env) };
          }
          throw new Error(`Unknown quantifier "${n.quant}".`);
        }
        default:
          throw new Error('Bad AST node.');
      }
    }

    const r = walk(node);
    return r;
  }

  function evaluateAll(lines) {
    const out = [];
    const t0 = performance.now();
    for (const line of lines) {
      try {
        const ast = parseFormula(line);
        const r = evalNode(ast, {});
        out.push({
          line,
          ok: r.ok,
          witness: r.ok ? r.env : null,
          counterexample: r.ok ? null : r.env,
          error: null,
        });
      } catch (e) {
        out.push({
          line,
          ok: false,
          witness: null,
          counterexample: null,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    const t1 = performance.now();
    const ms = Math.max(0, t1 - t0);
    return { out, perf: `${lines.length} line(s), ${ms.toFixed(1)} ms` };
  }

  // Canvas render
  const canvas = els.canvas;
  const ctx = canvas.getContext('2d');
  let raf = 0;

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(260, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    requestRender();
  }

  function requestRender() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  function drawArrow(x1, y1, x2, y2, color, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const ux = dx / len;
    const uy = dy / len;
    const head = 10;
    const tail = 16;

    const tx1 = x1 + ux * tail;
    const ty1 = y1 + uy * tail;
    const tx2 = x2 - ux * tail;
    const ty2 = y2 - uy * tail;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(tx1, ty1);
    ctx.lineTo(tx2, ty2);
    ctx.stroke();

    const hx = x2 - ux * tail;
    const hy = y2 - uy * tail;
    const lx = hx - ux * head - uy * (head * 0.55);
    const ly = hy - uy * head + ux * (head * 0.55);
    const rx = hx - ux * head + uy * (head * 0.55);
    const ry = hy - uy * head - ux * (head * 0.55);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.closePath();
    ctx.fill();
  }

  function nodeColor(i) {
    const p = Boolean(state.unary.P[i]);
    const q = Boolean(state.unary.Q[i]);
    if (p && q) return 'rgba(160,220,255,0.95)';
    if (p) return 'rgba(85,243,184,0.95)';
    if (q) return 'rgba(178,139,255,0.95)';
    return 'rgba(240,245,255,0.55)';
  }

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.34;

    const pts = [];
    const n = state.n;
    const base = state.rotation;
    for (let i = 0; i < n; i++) {
      const a = base + (i * Math.PI * 2) / n;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }

    // Edges
    ctx.save();
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.binary.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const col = 'rgba(150,190,255,0.65)';
        const width = i === j ? 1.8 : 1.5;
        if (i === j) {
          ctx.strokeStyle = 'rgba(150,190,255,0.65)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(a.x + 14, a.y - 14, 12, 0.2, Math.PI * 1.8);
          ctx.stroke();
        } else {
          drawArrow(a.x, a.y, b.x, b.y, col, width);
        }
      }
    }
    ctx.restore();

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const fill = nodeColor(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();

      const hasP = Boolean(state.unary.P[i]);
      const hasQ = Boolean(state.unary.Q[i]);
      if (hasP) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 19.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(85,243,184,0.70)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (hasQ) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 23, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(178,139,255,0.65)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.90)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(elementName(i), p.x, p.y);
    }

    // Frame note
    ctx.font = '12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.60)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('R edges are arrows. P and Q are rings.', 12, h - 10);
  }

  // Canvas drag to rotate
  let dragging = false;
  let lastX = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    state.rotation += dx * 0.008;
    requestRender();
  });
  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener('pointercancel', () => {
    dragging = false;
  });

  // Wire UI
  els.domainSize.addEventListener('input', () => {
    state.n = clamp(parseInt(els.domainSize.value, 10) || 1, 1, 9);
    ensureShape();
    els.domainSizeValue.textContent = String(state.n);
    buildUnaryTable();
    buildBinaryGrid();
    requestRender();
  });

  els.btnClearR.addEventListener('click', clearRelation);
  els.btnMakeSym.addEventListener('click', makeSymmetric);
  els.btnMakeRef.addEventListener('click', makeReflexive);

  els.btnSurprise.addEventListener('click', () => {
    ensureShape();
    randomize(0.35);
    rebuildModelUI();
  });

  els.btnReset.addEventListener('click', () => {
    resetModel();
    rebuildModelUI();
  });

  els.btnCheck.addEventListener('click', () => {
    const lines = parseLines(els.formulaInput.value);
    if (lines.length === 0) {
      setParseStatus('Nothing to check.', false);
      showResults([], '');
      return;
    }
    setParseStatus('Parsed.', true);
    const { out, perf } = evaluateAll(lines);
    showResults(out, perf);
  });

  // Init
  resetModel();
  els.formulaInput.value = DEFAULT_FORMULAS;
  rebuildModelUI();
  resizeCanvas();
  showResults([], '');

  window.addEventListener('resize', resizeCanvas);
})();
