(() => {
  const svg = document.getElementById('scene');
  let turb = document.getElementById('turb');
  const soundBtn = document.getElementById('soundBtn');
  const reshuffleBtn = document.getElementById('reshuffleBtn');
  const statusText = document.getElementById('statusText');

  const NS = 'http://www.w3.org/2000/svg';
  const VB = { w: 1000, h: 700 };
  const reduceMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pointer = { x: VB.w * 0.52, y: VB.h * 0.45, has: false };
  const state = { seed: 3, t0: performance.now(), activeNode: -1 };

  const audio = {
    ctx: null,
    master: null,
    delay: null,
    feedback: null,
    muted: true,
    unlocked: false,
    lastPingAt: 0,
  };

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.hypot(dx, dy);
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function field(x, y, t) {
    const a = Math.sin(x * 0.010 + t * 0.75);
    const b = Math.cos(y * 0.013 - t * 0.62);
    const c = Math.sin((x + y) * 0.006 + t * 0.28);
    return a * 0.55 + b * 0.55 + c * 0.35;
  }

  function ptrInfluence(x, y) {
    if (!pointer.has) return 0;
    const d = dist(x, y, pointer.x, pointer.y);
    return Math.exp(-d / 180);
  }

  function svgPointFromClient(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const nx = (clientX - r.left) / r.width;
    const ny = (clientY - r.top) / r.height;
    return {
      x: clamp(nx, 0, 1) * VB.w,
      y: clamp(ny, 0, 1) * VB.h,
    };
  }

  function el(name, attrs = {}) {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  let nodes = [];
  let edges = [];
  let gEdges = null;
  let gNodes = null;

  function clearScene() {
    while (svg.lastChild) svg.removeChild(svg.lastChild);
    const defs = el('defs');
    defs.innerHTML = `
      <filter id="wobble" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence id="turb" type="fractalNoise" baseFrequency="0.008 0.014" numOctaves="2" seed="3"></feTurbulence>
        <feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G"></feDisplacementMap>
      </filter>
      <filter id="bloom" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.5" result="blur"></feGaussianBlur>
        <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.55 0" result="tint"></feColorMatrix>
        <feMerge>
          <feMergeNode in="tint"></feMergeNode>
          <feMergeNode in="SourceGraphic"></feMergeNode>
        </feMerge>
      </filter>
      <linearGradient id="edgeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="var(--edge-a)" stop-opacity="0.85"></stop>
        <stop offset="1" stop-color="var(--edge-b)" stop-opacity="0.85"></stop>
      </linearGradient>
    `;
    svg.appendChild(defs);
    turb = defs.querySelector('#turb');
  }

  function build(seed) {
    state.seed = seed >>> 0;
    const rand = mulberry32(state.seed);

    nodes = [];
    edges = [];
    clearScene();

    gEdges = el('g', { filter: 'url(#wobble)', opacity: '0.94' });
    gNodes = el('g', { filter: 'url(#bloom)' });
    svg.appendChild(gEdges);
    svg.appendChild(gNodes);

    const cols = 11;
    const rows = 7;
    const padX = 80;
    const padY = 70;
    const cellW = (VB.w - padX * 2) / (cols - 1);
    const cellH = (VB.h - padY * 2) / (rows - 1);

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const baseX = padX + i * cellW;
        const baseY = padY + j * cellH;
        const jitter = 22 + rand() * 26;
        const ang = rand() * Math.PI * 2;
        const x = baseX + Math.cos(ang) * jitter * (0.45 + rand());
        const y = baseY + Math.sin(ang) * jitter * (0.45 + rand());
        const wob = 0.45 + rand() * 0.9;
        const r = 3.0 + rand() * 2.5;
        nodes.push({
          i: nodes.length,
          x0: x,
          y0: y,
          wob,
          r,
          hue: rand() * 360,
          circle: null,
        });
      }
    }

    const idx = (i, j) => j * cols + i;
    const connect = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = idx(i, j);
        if (i + 1 < cols) connect.push([a, idx(i + 1, j)]);
        if (j + 1 < rows) connect.push([a, idx(i, j + 1)]);
        if (i + 1 < cols && j + 1 < rows && rand() < 0.55)
          connect.push([a, idx(i + 1, j + 1)]);
        if (i + 1 < cols && j - 1 >= 0 && rand() < 0.35)
          connect.push([a, idx(i + 1, j - 1)]);
      }
    }

    for (const [a, b] of connect) {
      if (rand() < 0.12) continue;
      const w = 1.0 + rand() * 2.1;
      const op = 0.22 + rand() * 0.40;
      const bias = -1 + rand() * 2;
      const path = el('path', {
        d: 'M 0 0 L 0 0',
        fill: 'none',
        stroke: 'url(#edgeGrad)',
        'stroke-width': w.toFixed(2),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity: op.toFixed(3),
      });
      gEdges.appendChild(path);
      edges.push({ a, b, w, op, bias, path });
    }

    for (const n of nodes) {
      const c = el('circle', {
        cx: n.x0.toFixed(2),
        cy: n.y0.toFixed(2),
        r: n.r.toFixed(2),
        fill: 'var(--node)',
        opacity: '0.88',
      });
      n.circle = c;
      gNodes.appendChild(c);
    }

    turb.setAttribute('seed', String(1 + (state.seed % 97)));
    state.activeNode = -1;
  }

  function ensureAudio() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audio.ctx = new AC();

    const master = audio.ctx.createGain();
    master.gain.value = 0.85;

    const comp = audio.ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.16;

    const delay = audio.ctx.createDelay(0.6);
    delay.delayTime.value = 0.17;
    const feedback = audio.ctx.createGain();
    feedback.gain.value = 0.26;
    delay.connect(feedback);
    feedback.connect(delay);

    master.connect(comp);
    comp.connect(audio.ctx.destination);
    master.connect(delay);
    delay.connect(comp);

    audio.master = master;
    audio.delay = delay;
    audio.feedback = feedback;
    return true;
  }

  function setMuted(m) {
    audio.muted = m;
    soundBtn.setAttribute('aria-pressed', String(!audio.muted));
    soundBtn.textContent = `Sound: ${audio.muted ? 'off' : 'on'}`;
    statusText.textContent = audio.muted
      ? 'Sound is off.'
      : 'Sound is on. Hover near a point.';
  }

  function ping(node, t) {
    if (!audio.ctx || audio.muted) return;
    const now = audio.ctx.currentTime;
    if (now - audio.lastPingAt < 0.05) return;
    audio.lastPingAt = now;

    const scale = [0, 2, 3, 5, 7, 10];
    const degree = scale[node.i % scale.length];
    const octave = 3 + ((node.i / scale.length) | 0) % 3;
    const semi = degree + octave * 12;
    const base = 220;
    const freq = base * Math.pow(2, semi / 12);

    const oscA = audio.ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = freq * (0.99 + Math.sin(node.hue) * 0.006);

    const oscB = audio.ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = freq * 2.001;

    const filt = audio.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 520 + 840 * clamp(ptrInfluence(node.x0, node.y0), 0, 1);
    filt.Q.value = 0.45;

    const g = audio.ctx.createGain();
    g.gain.value = 0.0;

    const a = 0.008;
    const d = 0.22;
    const s = 0.12;
    const r = 0.22;
    const peak = 0.22;

    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(peak, now + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), now + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d + r);

    oscA.connect(filt);
    oscB.connect(filt);
    filt.connect(g);
    g.connect(audio.master);

    const bend = 1 + 0.012 * Math.sin(t * 0.001 + node.i * 0.6);
    oscA.frequency.setValueAtTime(oscA.frequency.value * bend, now);
    oscB.frequency.setValueAtTime(oscB.frequency.value * (2 - (bend - 1) * 0.5), now);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + a + d + r + 0.03);
    oscB.stop(now + a + d + r + 0.03);
  }

  function setActiveNode(i, t) {
    if (i === state.activeNode) return;
    const prev = state.activeNode;
    state.activeNode = i;
    if (prev >= 0) nodes[prev].circle.setAttribute('fill', 'var(--node)');
    if (i >= 0) {
      nodes[i].circle.setAttribute('fill', 'var(--nodeHot)');
      ping(nodes[i], t);
    }
  }

  function updateColors(t) {
    const p = (Math.sin(t * 0.00022) + 1) * 0.5;
    const q = (Math.cos(t * 0.00018) + 1) * 0.5;
    const edgeA = `hsl(${Math.round(345 + 35 * p)} 86% 62%)`;
    const edgeB = `hsl(${Math.round(210 + 40 * q)} 84% 58%)`;
    document.documentElement.style.setProperty('--edge-a', edgeA);
    document.documentElement.style.setProperty('--edge-b', edgeB);
  }

  function tick(nowMs) {
    const t = (nowMs - state.t0) * (reduceMotion ? 0.35 : 1.0);

    updateColors(t);

    const bfX = 0.008 + 0.0028 * (0.5 + 0.5 * Math.sin(t * 0.00025));
    const bfY = 0.014 + 0.0040 * (0.5 + 0.5 * Math.cos(t * 0.00021));
    turb.setAttribute('baseFrequency', `${bfX.toFixed(4)} ${bfY.toFixed(4)}`);

    let closest = -1;
    let bestD = 1e9;

    for (const n of nodes) {
      const f = field(n.x0, n.y0, t * 0.0012);
      const p = ptrInfluence(n.x0, n.y0);
      const drift = 10 * n.wob * f + 18 * p * (0.35 + 0.65 * f);
      const dx = Math.cos(0.7 + n.i * 0.21) * drift;
      const dy = Math.sin(0.2 + n.i * 0.24) * drift;
      const x = n.x0 + dx;
      const y = n.y0 + dy;

      n.circle.setAttribute('cx', x.toFixed(2));
      n.circle.setAttribute('cy', y.toFixed(2));

      if (pointer.has) {
        const d = dist(x, y, pointer.x, pointer.y);
        if (d < bestD) {
          bestD = d;
          closest = n.i;
        }
      }
    }

    const threshold = pointer.has ? 34 : 0;
    setActiveNode(bestD < threshold ? closest : -1, t);

    for (const e of edges) {
      const A = nodes[e.a];
      const B = nodes[e.b];
      const mx = (A.x0 + B.x0) * 0.5;
      const my = (A.y0 + B.y0) * 0.5;
      const f = field(mx, my, t * 0.0011) + e.bias * 0.35;
      const p = ptrInfluence(mx, my);

      const ax = parseFloat(A.circle.getAttribute('cx'));
      const ay = parseFloat(A.circle.getAttribute('cy'));
      const bx = parseFloat(B.circle.getAttribute('cx'));
      const by = parseFloat(B.circle.getAttribute('cy'));

      const vx = bx - ax;
      const vy = by - ay;
      const len = Math.max(1, Math.hypot(vx, vy));
      const nx = -vy / len;
      const ny = vx / len;

      const bend = 26 * f + 52 * p * Math.sin(t * 0.00055 + (e.a + e.b) * 0.17);
      const cx1 = lerp(ax, bx, 0.33) + nx * bend;
      const cy1 = lerp(ay, by, 0.33) + ny * bend;
      const cx2 = lerp(ax, bx, 0.66) - nx * bend * 0.92;
      const cy2 = lerp(ay, by, 0.66) - ny * bend * 0.92;

      const hot = pointer.has ? smoothstep(120, 0, bestD) : 0;
      const op = clamp(e.op + 0.16 * p + 0.10 * hot, 0.10, 0.92);
      e.path.setAttribute('opacity', op.toFixed(3));
      e.path.setAttribute(
        'd',
        `M ${ax.toFixed(2)} ${ay.toFixed(2)} C ${cx1.toFixed(2)} ${cy1.toFixed(
          2
        )} ${cx2.toFixed(2)} ${cy2.toFixed(2)} ${bx.toFixed(2)} ${by.toFixed(
          2
        )}`
      );
    }

    requestAnimationFrame(tick);
  }

  function reshuffle() {
    const seed = (Date.now() ^ ((Math.random() * 1e9) | 0)) >>> 0;
    build(seed);
  }

  svg.addEventListener('pointermove', (e) => {
    const p = svgPointFromClient(e.clientX, e.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.has = true;
  });
  svg.addEventListener('pointerleave', () => {
    pointer.has = false;
  });

  function unlockAudioIfNeeded() {
    if (!ensureAudio()) return false;
    if (audio.unlocked) return true;
    const p = audio.ctx.resume();
    audio.unlocked = true;
    if (p && typeof p.catch === 'function') p.catch(() => {});
    return true;
  }

  soundBtn.addEventListener('click', () => {
    const ok = unlockAudioIfNeeded();
    if (!ok) {
      statusText.textContent = 'Sound is not available in this browser.';
      soundBtn.disabled = true;
      return;
    }
    setMuted(!audio.muted ? true : false);
  });

  reshuffleBtn.addEventListener('click', () => {
    reshuffle();
    statusText.textContent = audio.muted
      ? 'Reshuffled. Sound is off.'
      : 'Reshuffled. Sound is on.';
  });

  window.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    if (k === 'r') {
      reshuffle();
      return;
    }
    if (k === 'm') {
      const ok = unlockAudioIfNeeded();
      if (ok) setMuted(!audio.muted ? true : false);
      return;
    }
  });

  build(state.seed);
  setMuted(true);
  requestAnimationFrame(tick);
})();
