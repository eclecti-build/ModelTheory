(() => {
  const $ = (id) => document.getElementById(id);
  const svg = $('viz');
  const elBad = $('bad');
  const elSteps = $('steps');
  const hint = $('hint');

  const size = $('size');
  const density = $('density');
  const stubborn = $('stubborn');
  const sizeOut = $('sizeOut');
  const densityOut = $('densityOut');
  const stubbornOut = $('stubbornOut');

  const btnRegen = $('regen');
  const btnSound = $('sound');
  const btnPause = $('pause');

  const NS = 'http://www.w3.org/2000/svg';
  const mk = (name) => document.createElementNS(NS, name);

  let seed = (Math.random() * 1e9) >>> 0;
  let paused = false;
  let soundOn = false;
  let audio = null;

  const worker = new Worker('./worker.js');

  /** @type {{n:number, clauses:any[], assign:boolean[], steps:number, unsat:number}|null} */
  let model = null;
  /** @type {{x:number,y:number,vx:number,vy:number, pinned:boolean}[]} */
  let nodes = [];
  /** @type {{i:number,j:number,count:number, clauses:number[], el:SVGLineElement}[]} */
  let edges = [];
  /** @type {{g:SVGGElement, c:SVGCircleElement, t:SVGTextElement}[]} */
  let nodeEls = [];

  const gEdges = mk('g');
  const gNodes = mk('g');
  svg.appendChild(gEdges);
  svg.appendChild(gNodes);

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function viewBox() {
    const vb = svg.viewBox.baseVal;
    return { x: vb.x, y: vb.y, w: vb.width, h: vb.height };
  }

  function litValue(lit, assign) {
    const v = assign[lit.i];
    return lit.s > 0 ? v : !v;
  }

  function clauseSat(c, assign) {
    return litValue(c.a, assign) || litValue(c.b, assign);
  }

  function edgeKey(i, j) {
    return i < j ? `${i}-${j}` : `${j}-${i}`;
  }

  function syncOutputs() {
    sizeOut.textContent = String(size.value);
    densityOut.textContent = String(density.value);
    stubbornOut.textContent = String(stubborn.value);
  }

  function sendConfig(newSeed) {
    seed = (newSeed ?? seed) >>> 0;
    worker.postMessage({
      type: 'config',
      n: Number(size.value) | 0,
      m: Number(density.value) | 0,
      stubborn: clamp(Number(stubborn.value) / 100, 0, 1),
      seed,
    });
  }

  function regen() {
    seed = ((Math.random() * 1e9) >>> 0) || 1;
    worker.postMessage({ type: 'config', n: Number(size.value) | 0, m: Number(density.value) | 0, stubborn: clamp(Number(stubborn.value) / 100, 0, 1), seed });
  }

  function setPaused(v) {
    paused = !!v;
    btnPause.textContent = paused ? 'Resume' : 'Pause';
    worker.postMessage({ type: 'pause', value: paused });
  }

  async function ensureAudio() {
    if (audio) return audio;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    audio = { ctx, master };
    return audio;
  }

  async function setSound(v) {
    soundOn = !!v;
    btnSound.textContent = soundOn ? 'Sound: on' : 'Sound: off';
    if (!soundOn) {
      if (audio) audio.master.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.03);
      return;
    }
    const a = await ensureAudio();
    if (a.ctx.state !== 'running') await a.ctx.resume();
    a.master.gain.setTargetAtTime(0.14, a.ctx.currentTime, 0.05);
  }

  function ping(freq, dur, type) {
    if (!soundOn || !audio) return;
    const { ctx, master } = audio;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.9, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  let lastUnsat = null;
  function updateStats(unsat, steps) {
    elBad.textContent = String(unsat);
    elSteps.textContent = String(steps);
    if (lastUnsat != null && unsat < lastUnsat) {
      const drop = lastUnsat - unsat;
      if (drop >= 2) {
        const f = 220 + 35 * clamp(drop, 0, 12);
        ping(f, 0.09, 'triangle');
      } else if (drop === 1) {
        ping(160 + 10 * (steps % 9), 0.05, 'sine');
      }
    }
    lastUnsat = unsat;
  }

  function clearSvgGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function buildGraph(nVars, clauses) {
    model = { n: nVars, clauses, assign: Array.from({ length: nVars }, () => false), steps: 0, unsat: 0 };
    nodes = [];
    edges = [];
    nodeEls = [];

    clearSvgGroup(gEdges);
    clearSvgGroup(gNodes);

    const vb = viewBox();
    const cx = vb.x + vb.w / 2;
    const cy = vb.y + vb.h / 2;
    const r = Math.min(vb.w, vb.h) * 0.32;

    for (let i = 0; i < nVars; i++) {
      const a = (i / nVars) * Math.PI * 2;
      nodes.push({
        x: cx + r * Math.cos(a) + (Math.random() - 0.5) * 18,
        y: cy + r * Math.sin(a) + (Math.random() - 0.5) * 18,
        vx: 0,
        vy: 0,
        pinned: false,
      });
    }

    const map = new Map();
    for (let c = 0; c < clauses.length; c++) {
      const i = clauses[c].a.i;
      const j = clauses[c].b.i;
      const k = edgeKey(i, j);
      if (!map.has(k)) map.set(k, { i: Math.min(i, j), j: Math.max(i, j), count: 0, clauses: [] });
      const e = map.get(k);
      e.count++;
      e.clauses.push(c);
    }

    for (const e of map.values()) {
      const line = mk('line');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke', '#c8bea7');
      line.setAttribute('stroke-width', String(1 + Math.min(5, e.count * 0.4)));
      line.setAttribute('opacity', '0.55');
      gEdges.appendChild(line);
      edges.push({ ...e, el: line });
    }

    for (let i = 0; i < nVars; i++) {
      const g = mk('g');
      g.setAttribute('cursor', 'pointer');
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-label', `variable p${i + 1}`);

      const c = mk('circle');
      c.setAttribute('r', '14');
      c.setAttribute('fill', '#f5f0e5');
      c.setAttribute('stroke', '#c8bea7');
      c.setAttribute('stroke-width', '1.4');

      const t = mk('text');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dominant-baseline', 'central');
      t.setAttribute('font-size', '12');
      t.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace');
      t.setAttribute('fill', '#1b1c1f');
      t.textContent = `p${i + 1}`;

      g.appendChild(c);
      g.appendChild(t);
      gNodes.appendChild(g);

      const flip = (ev) => {
        ev.preventDefault();
        nodes[i].pinned = true;
        worker.postMessage({ type: 'flip', i });
        hint.style.opacity = '0';
      };

      const unpin = (ev) => {
        ev.preventDefault();
        nodes[i].pinned = false;
        worker.postMessage({ type: 'unpin', i });
        hint.style.opacity = '0';
      };

      g.addEventListener('click', (ev) => {
        if (ev.altKey || ev.shiftKey) unpin(ev);
        else flip(ev);
      });
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') flip(ev);
        if (ev.key === 'Backspace' || ev.key === 'Delete') unpin(ev);
      });

      nodeEls.push({ g, c, t });
    }
  }

  function render(assign) {
    const vb = viewBox();
    const minX = vb.x + 24;
    const maxX = vb.x + vb.w - 24;
    const minY = vb.y + 24;
    const maxY = vb.y + vb.h - 24;

    for (let i = 0; i < nodes.length; i++) {
      nodes[i].x = clamp(nodes[i].x, minX, maxX);
      nodes[i].y = clamp(nodes[i].y, minY, maxY);
    }

    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      const a = nodes[ed.i];
      const b = nodes[ed.j];
      ed.el.setAttribute('x1', String(a.x));
      ed.el.setAttribute('y1', String(a.y));
      ed.el.setAttribute('x2', String(b.x));
      ed.el.setAttribute('y2', String(b.y));

      let bad = 0;
      for (let k = 0; k < ed.clauses.length; k++) {
        const cIdx = ed.clauses[k];
        if (!clauseSat(model.clauses[cIdx], assign)) bad++;
      }
      const frac = ed.clauses.length ? bad / ed.clauses.length : 0;
      const r = Math.floor(180 + 55 * frac);
      const g = Math.floor(155 - 95 * frac);
      const bcol = Math.floor(130 - 80 * frac);
      ed.el.setAttribute('stroke', `rgb(${r},${g},${bcol})`);
      ed.el.setAttribute('opacity', String(0.25 + 0.55 * (1 - frac)));
    }

    for (let i = 0; i < nodeEls.length; i++) {
      const { g, c, t } = nodeEls[i];
      const nd = nodes[i];
      g.setAttribute('transform', `translate(${nd.x} ${nd.y})`);
      const v = !!assign[i];
      c.setAttribute('fill', v ? '#2a7f62' : '#b24d3d');
      c.setAttribute('stroke', nd.pinned ? '#1b1c1f' : '#c8bea7');
      c.setAttribute('stroke-width', nd.pinned ? '2.4' : '1.4');
      t.setAttribute('fill', v ? '#fdf9f1' : '#fdf9f1');
    }
  }

  function physicsTick() {
    if (!model || nodes.length === 0) {
      requestAnimationFrame(physicsTick);
      return;
    }

    const vb = viewBox();
    const cx = vb.x + vb.w / 2;
    const cy = vb.y + vb.h / 2;

    const repK = 8200;
    const springK = 0.006;
    const centerK = 0.0025;
    const damp = 0.86;
    const dt = 1.0;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 0.01;
        const f = repK / d2;
        const inv = 1 / Math.sqrt(d2);
        const fx = f * dx * inv;
        const fy = f * dy * inv;
        a.vx += fx * dt;
        a.vy += fy * dt;
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }

    const ideal = Math.min(vb.w, vb.h) * 0.22;
    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      const a = nodes[ed.i];
      const b = nodes[ed.j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.01;
      const target = ideal - Math.min(0.0, (ed.count - 1) * 4.0);
      const diff = dist - target;
      const f = springK * diff;
      const fx = (f * dx) / dist;
      const fy = (f * dy) / dist;
      a.vx += fx * dt;
      a.vy += fy * dt;
      b.vx -= fx * dt;
      b.vy -= fy * dt;
    }

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.vx += (cx - a.x) * centerK;
      a.vy += (cy - a.y) * centerK;
    }

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.vx *= damp;
      a.vy *= damp;
      a.x += a.vx * dt * 0.016;
      a.y += a.vy * dt * 0.016;
    }

    if (model) render(model.assign);
    requestAnimationFrame(physicsTick);
  }

  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === 'init') {
      buildGraph(msg.n, msg.clauses);
      model.assign = msg.assign;
      model.steps = msg.steps;
      model.unsat = msg.unsat;
      lastUnsat = msg.unsat;
      updateStats(msg.unsat, msg.steps);
      hint.style.opacity = '1';
      return;
    }
    if (msg.type === 'tick' && model) {
      model.assign = msg.assign;
      model.steps = msg.steps;
      model.unsat = msg.unsat;
      updateStats(msg.unsat, msg.steps);
    }
  };

  function wire() {
    syncOutputs();

    size.addEventListener('input', () => {
      syncOutputs();
    });
    density.addEventListener('input', () => {
      syncOutputs();
    });
    stubborn.addEventListener('input', () => {
      syncOutputs();
      worker.postMessage({ type: 'config', n: Number(size.value) | 0, m: Number(density.value) | 0, stubborn: clamp(Number(stubborn.value) / 100, 0, 1), seed });
    });

    size.addEventListener('change', () => sendConfig(seed));
    density.addEventListener('change', () => sendConfig(seed));
    stubborn.addEventListener('change', () => sendConfig(seed));

    btnRegen.addEventListener('click', () => regen());
    btnPause.addEventListener('click', () => setPaused(!paused));
    btnSound.addEventListener('click', async () => {
      await setSound(!soundOn);
    });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'r') regen();
      if (k === 'p') setPaused(!paused);
      if (k === 'm') setSound(!soundOn);
    });
  }

  wire();
  sendConfig(seed);
  physicsTick();
})();

