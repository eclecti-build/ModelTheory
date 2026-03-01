(() => {
  const svg = document.getElementById('scene');
  const fieldG = document.getElementById('field');
  const sparksG = document.getElementById('sparks');
  const btnSound = document.getElementById('toggleSound');
  const btnReseed = document.getElementById('reseed');
  const btnMotion = document.getElementById('toggleMotion');
  const statusEl = document.getElementById('status');

  if (!svg || !fieldG || !sparksG || !btnSound || !btnReseed || !btnMotion || !statusEl) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  const state = {
    seed: (Math.random() * 1e9) >>> 0,
    running: !prefersReducedMotion,
    pointer: { x: 500, y: 350, down: false, vx: 0, vy: 0 },
    lastPointer: { x: 500, y: 350 },
    lastT: performance.now(),
  };

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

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

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function svgPointFromClient(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: state.pointer.x, y: state.pointer.y };
    const inv = ctm.inverse();
    const p = pt.matrixTransform(inv);
    return { x: p.x, y: p.y };
  }

  class Soundscape {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.filter = null;
      this.oscA = null;
      this.oscB = null;
      this.lfo = null;
      this.lfoGain = null;
      this.on = false;
      this.lastEnergy = 0;
    }

    async enable() {
      if (this.on) return true;
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error('AudioContext not supported');
        this.ctx = new AudioContext();
        await this.ctx.resume();

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0001;

        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 900;
        this.filter.Q.value = 0.7;

        const mix = this.ctx.createGain();
        mix.gain.value = 0.55;

        this.oscA = this.ctx.createOscillator();
        this.oscA.type = 'sine';
        this.oscA.frequency.value = 196;

        this.oscB = this.ctx.createOscillator();
        this.oscB.type = 'triangle';
        this.oscB.frequency.value = 246.94;
        this.oscB.detune.value = -6;

        const aGain = this.ctx.createGain();
        aGain.gain.value = 0.7;
        const bGain = this.ctx.createGain();
        bGain.gain.value = 0.5;

        this.lfo = this.ctx.createOscillator();
        this.lfo.type = 'sine';
        this.lfo.frequency.value = 0.08;
        this.lfoGain = this.ctx.createGain();
        this.lfoGain.gain.value = 520;
        this.lfo.connect(this.lfoGain);
        this.lfoGain.connect(this.filter.frequency);

        this.oscA.connect(aGain);
        this.oscB.connect(bGain);
        aGain.connect(mix);
        bGain.connect(mix);
        mix.connect(this.filter);
        this.filter.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.oscA.start();
        this.oscB.start();
        this.lfo.start();

        this.on = true;
        this.setLevel(0.16);
        return true;
      } catch (err) {
        this.disable();
        setStatus('Sound unavailable in this browser.');
        return false;
      }
    }

    setLevel(level) {
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      const v = clamp(level, 0, 0.35);
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(v, now, 0.05);
    }

    tick({ energy, down }) {
      if (!this.on || !this.ctx || !this.filter) return;
      const e = clamp(energy, 0, 1);
      const now = this.ctx.currentTime;

      const base = 620;
      const extra = 1600 * e;
      const press = down ? 260 : 0;

      this.filter.frequency.cancelScheduledValues(now);
      this.filter.frequency.setTargetAtTime(base + extra + press, now, 0.06);

      const shimmer = 0.12 + 0.12 * e + (down ? 0.05 : 0);
      this.setLevel(shimmer);
      this.lastEnergy = e;
    }

    disable() {
      this.on = false;
      btnSound.textContent = 'Sound: off';
      try {
        this.oscA?.stop();
        this.oscB?.stop();
        this.lfo?.stop();
      } catch {}
      try {
        this.ctx?.close();
      } catch {}
      this.ctx = null;
      this.master = null;
      this.filter = null;
      this.oscA = null;
      this.oscB = null;
      this.lfo = null;
      this.lfoGain = null;
    }
  }

  const sound = new Soundscape();

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function setNoiseSeed(seed) {
    const turb = svg.querySelector('#paperNoise feTurbulence');
    if (turb) turb.setAttribute('seed', String(seed % 9973));
  }

  function makePath() {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    return p;
  }

  function makeCircle(r) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('r', String(r));
    return c;
  }

  function hsl(h, s, l, a) {
    return `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a.toFixed(3)})`;
  }

  let strands = [];
  let sparks = [];

  function reseed() {
    state.seed = (Math.random() * 1e9) >>> 0;
    build(state.seed);
    setStatus('Reseeded.');
  }

  function build(seed) {
    clearNode(fieldG);
    clearNode(sparksG);
    strands = [];
    sparks = [];

    setNoiseSeed(seed);

    const rand = mulberry32(seed);
    const count = Math.floor(70 + rand() * 60);
    const segs = 18;

    fieldG.style.mixBlendMode = 'multiply';

    for (let i = 0; i < count; i++) {
      const p = makePath();

      const x = -120 + rand() * 1240;
      const y = -80 + rand() * 860;

      const angle = (rand() * 2 - 1) * 0.75;
      const len = 320 + rand() * 560;
      const dir = { x: Math.cos(angle), y: Math.sin(angle) };
      const perp = { x: -dir.y, y: dir.x };

      const width = 0.9 + rand() * 2.4;
      const hue = 20 + rand() * 220;
      const sat = 30 + rand() * 26;
      const lig = 26 + rand() * 26;
      const alpha = 0.14 + rand() * 0.25;

      p.setAttribute('stroke', hsl(hue, sat, lig, alpha));
      p.setAttribute('stroke-width', String(width.toFixed(2)));
      p.dataset.phase = String(rand() * Math.PI * 2);
      p.dataset.freq = String(1.2 + rand() * 3.2);
      p.dataset.amp = String(10 + rand() * 46);
      p.dataset.bias = String((rand() * 2 - 1) * 16);

      fieldG.appendChild(p);

      strands.push({
        el: p,
        base: { x, y },
        dir,
        perp,
        len,
        segs,
        hue,
      });
    }

    for (let i = 0; i < 12; i++) {
      const c = makeCircle(3.2 - i * 0.12);
      c.setAttribute('fill', hsl(30 + i * 12, 60, 35 + i * 2, 0.22));
      sparksG.appendChild(c);
      sparks.push({
        el: c,
        x: 500,
        y: 350,
        vx: 0,
        vy: 0,
      });
    }
  }

  function pathFromPoints(pts) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = p0.x.toFixed(2);
      const cy = p0.y.toFixed(2);
      const mx = ((p0.x + p1.x) * 0.5).toFixed(2);
      const my = ((p0.y + p1.y) * 0.5).toFixed(2);
      d += ` Q ${cx} ${cy} ${mx} ${my}`;
    }
    const last = pts[pts.length - 1];
    d += ` T ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
    return d;
  }

  function tick(now) {
    const dt = clamp((now - state.lastT) / 1000, 0, 0.05);
    state.lastT = now;

    const px = state.pointer.x;
    const py = state.pointer.y;

    const dx = px - state.lastPointer.x;
    const dy = py - state.lastPointer.y;
    state.lastPointer.x = px;
    state.lastPointer.y = py;

    const v = Math.hypot(dx, dy) / 28;
    state.pointer.vx = dx / Math.max(dt, 1e-6);
    state.pointer.vy = dy / Math.max(dt, 1e-6);
    const energy = clamp(v, 0, 1);

    if (state.running) {
      const time = now * 0.001;
      const pull = state.pointer.down ? 1.0 : 0.62;
      const radius = 260;

      for (const s of strands) {
        const phase = Number(s.el.dataset.phase) || 0;
        const freq = Number(s.el.dataset.freq) || 2;
        const amp = Number(s.el.dataset.amp) || 30;
        const bias = Number(s.el.dataset.bias) || 0;

        const pts = [];
        for (let i = 0; i <= s.segs; i++) {
          const t = i / s.segs;
          const along = s.len * t;
          const wave = Math.sin(phase + t * freq * 2.2 + time * (0.55 + 0.2 * energy));
          const flutter = Math.sin(phase * 0.7 + t * freq * 4.6 + time * 1.1);
          const baseX = s.base.x + s.dir.x * along;
          const baseY = s.base.y + s.dir.y * along;

          const wobble = bias + amp * (0.68 * wave + 0.32 * flutter);

          const vx = baseX - px;
          const vy = baseY - py;
          const dist = Math.hypot(vx, vy);
          const fall = 1 - smoothstep(0, radius, dist);
          const nudge = pull * fall * (state.pointer.down ? 62 : 34) * (0.25 + 0.75 * (1 - t));

          const nx = dist > 1e-6 ? vx / dist : 0;
          const ny = dist > 1e-6 ? vy / dist : 0;
          const twist = (s.perp.x * nx + s.perp.y * ny) * nudge;

          const x = baseX + s.perp.x * (wobble + twist);
          const y = baseY + s.perp.y * (wobble + twist);
          pts.push({ x, y });
        }
        s.el.setAttribute('d', pathFromPoints(pts));
      }
    }

    const sparkTightness = state.pointer.down ? 0.22 : 0.14;
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const targetX = px + Math.sin(now * 0.0012 + i) * (6 + i * 1.2);
      const targetY = py + Math.cos(now * 0.0011 + i * 1.3) * (6 + i * 1.1);

      const ax = (targetX - sp.x) * (sparkTightness + i * 0.002);
      const ay = (targetY - sp.y) * (sparkTightness + i * 0.002);
      sp.vx = (sp.vx + ax) * 0.78;
      sp.vy = (sp.vy + ay) * 0.78;
      sp.x += sp.vx;
      sp.y += sp.vy;

      sp.el.setAttribute('cx', sp.x.toFixed(2));
      sp.el.setAttribute('cy', sp.y.toFixed(2));
    }

    sound.tick({ energy, down: state.pointer.down });
    requestAnimationFrame(tick);
  }

  function setMotion(on) {
    state.running = !!on && !prefersReducedMotion;
    btnMotion.textContent = `Motion: ${state.running ? 'on' : 'off'}`;
    if (!state.running) setStatus('Motion paused.');
    else setStatus('');
  }

  async function toggleSound() {
    if (sound.on) {
      sound.disable();
      btnSound.textContent = 'Sound: off';
      setStatus('Sound off.');
      return;
    }

    const ok = await sound.enable();
    if (ok) {
      btnSound.textContent = 'Sound: on';
      setStatus('Sound on.');
    }
  }

  function onPointerMove(e) {
    const p = svgPointFromClient(e.clientX, e.clientY);
    state.pointer.x = clamp(p.x, -200, 1200);
    state.pointer.y = clamp(p.y, -200, 900);
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    onPointerMove(e);
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {}
  }

  function onPointerUp(e) {
    state.pointer.down = false;
    try {
      svg.releasePointerCapture(e.pointerId);
    } catch {}
  }

  svg.addEventListener('pointermove', onPointerMove, { passive: true });
  svg.addEventListener('pointerdown', onPointerDown);
  svg.addEventListener('pointerup', onPointerUp);
  svg.addEventListener('pointercancel', onPointerUp);
  svg.addEventListener('pointerleave', () => (state.pointer.down = false));

  btnReseed.addEventListener('click', reseed);
  btnMotion.addEventListener('click', () => setMotion(!state.running));
  btnSound.addEventListener('click', toggleSound);

  window.addEventListener('keydown', (e) => {
    if (e.key === 's' || e.key === 'S') toggleSound();
    if (e.key === 'r' || e.key === 'R') reseed();
    if (e.key === 'm' || e.key === 'M') setMotion(!state.running);
    if (e.key === 'Escape') state.pointer.down = false;
  });

  if (prefersReducedMotion) {
    setStatus('Reduced motion is enabled in your system settings.');
  }

  build(state.seed);
  setMotion(state.running);
  requestAnimationFrame((t) => {
    state.lastT = t;
    requestAnimationFrame(tick);
  });
})();
