(() => {
  const svg = document.getElementById('stageSvg');
  const staffG = document.getElementById('staff');
  const notesG = document.getElementById('notes');
  const glintsG = document.getElementById('glints');

  const soundBtn = document.getElementById('soundBtn');
  const shuffleBtn = document.getElementById('shuffleBtn');
  const statusEl = document.getElementById('status');

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    w: 1,
    h: 1,
    seed: (Math.random() * 1e9) | 0,
    t0: performance.now(),
    conductor: { x: 0.5, y: 0.4, vx: 0, vy: 0 },
    energy: 0,
    notes: [],
    glints: [],
    raf: 0,
    audio: null,
    audioOn: false,
    interacted: false,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash(n) {
    let x = n | 0;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  }

  function rand(i) {
    return hash((state.seed + i * 1013904223) | 0);
  }

  function fmt(n) {
    return n.toFixed(2);
  }

  function setStatus(msg) {
    statusEl.textContent = msg || '';
  }

  function updateViewBox() {
    const rect = svg.getBoundingClientRect();
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    svg.setAttribute('viewBox', `0 0 ${state.w} ${state.h}`);
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function drawStaff() {
    clearChildren(staffG);
    const rows = 5;
    const systems = prefersReducedMotion ? 2 : 3;
    const padX = state.w * 0.08;
    const usableW = state.w - padX * 2;
    const top = state.h * 0.16;
    const gapY = state.h * 0.22;

    for (let s = 0; s < systems; s++) {
      const y0 = top + s * gapY;
      const rowGap = state.h * 0.018;
      for (let r = 0; r < rows; r++) {
        const y = y0 + r * rowGap;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', padX);
        line.setAttribute('x2', padX + usableW);
        line.setAttribute('y1', y);
        line.setAttribute('y2', y);
        staffG.appendChild(line);
      }
    }
  }

  function makeCircleNote(i) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.classList.add('note');

    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    halo.setAttribute('class', 'noteHalo');

    const core = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    core.setAttribute('class', 'noteCore');

    g.appendChild(halo);
    g.appendChild(core);
    notesG.appendChild(g);

    const hue = Math.floor(lerp(18, 330, rand(i + 33)));
    const sat = Math.floor(lerp(50, 75, rand(i + 61)));
    const lum = Math.floor(lerp(40, 55, rand(i + 77)));
    const alpha = lerp(0.36, 0.62, rand(i + 89));

    return {
      i,
      g,
      halo,
      core,
      x: lerp(0.08, 0.92, rand(i + 1)),
      y: lerp(0.12, 0.88, rand(i + 2)),
      vx: lerp(-0.03, 0.03, rand(i + 3)),
      vy: lerp(-0.03, 0.03, rand(i + 4)),
      wobbleA: lerp(0.6, 2.2, rand(i + 5)),
      wobbleB: lerp(0.6, 2.2, rand(i + 6)),
      phaseA: rand(i + 7) * Math.PI * 2,
      phaseB: rand(i + 8) * Math.PI * 2,
      r: lerp(6, 18, rand(i + 9)),
      hue,
      color: `hsla(${hue} ${sat}% ${lum}% / ${alpha})`,
      haloColor: `hsla(${hue} ${sat}% ${Math.min(84, lum + 30)}% / ${alpha * 0.55})`,
      weight: lerp(0.6, 1.6, rand(i + 10)),
    };
  }

  function makeGlint(i) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    el.classList.add('glint');
    glintsG.appendChild(el);

    const hue = Math.floor(lerp(190, 40, rand(i + 404)));
    const alpha = lerp(0.12, 0.35, rand(i + 405));
    el.setAttribute('fill', `hsla(${hue} 90% 70% / ${alpha})`);

    return {
      el,
      x: rand(i + 406),
      y: rand(i + 407),
      r: lerp(1.2, 3.6, rand(i + 408)),
      phase: rand(i + 409) * Math.PI * 2,
      speed: lerp(0.1, 0.35, rand(i + 410)),
    };
  }

  function reseed(newSeed) {
    state.seed = (newSeed ?? (Math.random() * 1e9)) | 0;
    clearChildren(notesG);
    clearChildren(glintsG);
    state.notes = [];
    state.glints = [];

    const count = prefersReducedMotion ? 22 : 36;
    for (let i = 0; i < count; i++) state.notes.push(makeCircleNote(i));

    const glintCount = prefersReducedMotion ? 40 : 75;
    for (let i = 0; i < glintCount; i++) state.glints.push(makeGlint(i));

    setStatus(`Seed ${state.seed}`);
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 440;
    filter.Q.value = 1.2;
    filter.connect(master);

    const pan = ctx.createStereoPanner();
    pan.pan.value = 0;
    pan.connect(filter);

    const voices = [];
    const base = 110;
    const ratios = [1, 5 / 4, 3 / 2, 2];

    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';

      const g = ctx.createGain();
      g.gain.value = 0.0;

      osc.connect(g);
      g.connect(pan);

      osc.frequency.value = base * ratios[i];
      osc.start();
      voices.push({ osc, g, ratio: ratios[i] });
    }

    state.audio = { ctx, master, filter, pan, voices };
    return state.audio;
  }

  function setAudioOn(on) {
    state.audioOn = !!on;
    soundBtn.setAttribute('aria-pressed', String(state.audioOn));
    soundBtn.textContent = state.audioOn ? 'Sound on' : 'Sound off';

    const a = ensureAudio();
    if (!a) {
      setStatus('Audio not available in this browser.');
      return;
    }

    if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});

    const now = a.ctx.currentTime;
    const target = state.audioOn ? 0.22 : 0.0;
    a.master.gain.cancelScheduledValues(now);
    a.master.gain.setTargetAtTime(target, now, 0.04);
  }

  function onInteract() {
    if (state.interacted) return;
    state.interacted = true;
    setStatus(`Seed ${state.seed}. Tap sound when you want it.`);
  }

  function eventToNorm(e) {
    const rect = svg.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const y = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return { x, y };
  }

  function updateConductor(e) {
    const p = eventToNorm(e);
    const cx = state.conductor.x;
    const cy = state.conductor.y;
    state.conductor.vx = p.x - cx;
    state.conductor.vy = p.y - cy;
    state.conductor.x = p.x;
    state.conductor.y = p.y;
  }

  function tick(nowMs) {
    const t = (nowMs - state.t0) / 1000;
    const motion = prefersReducedMotion ? 0.35 : 1.0;

    const c = state.conductor;
    const speed = Math.hypot(c.vx, c.vy);
    state.energy = lerp(state.energy, clamp(speed * 7.5, 0, 1), 0.08);

    for (const n of state.notes) {
      const wob =
        Math.sin(t * n.wobbleA + n.phaseA) * 0.55 + Math.sin(t * n.wobbleB + n.phaseB) * 0.35;

      const targetX = c.x + (n.x - c.x) * (0.82 + wob * 0.06);
      const targetY = c.y + (n.y - c.y) * (0.84 + wob * 0.05);

      const dx = targetX - n.x;
      const dy = targetY - n.y;
      const dist = Math.hypot(dx, dy) + 1e-6;

      const pull = (0.0024 + state.energy * 0.01) * n.weight * motion;
      const swirl = (0.0012 + state.energy * 0.006) * motion;

      const ax = (dx / dist) * pull + (-dy / dist) * swirl;
      const ay = (dy / dist) * pull + (dx / dist) * swirl;

      n.vx = (n.vx + ax) * (0.985 - state.energy * 0.02);
      n.vy = (n.vy + ay) * (0.985 - state.energy * 0.02);

      n.x += n.vx;
      n.y += n.vy;

      if (n.x < 0.03 || n.x > 0.97) n.vx *= -0.85;
      if (n.y < 0.05 || n.y > 0.95) n.vy *= -0.85;
      n.x = clamp(n.x, 0.02, 0.98);
      n.y = clamp(n.y, 0.04, 0.96);

      const px = n.x * state.w;
      const py = n.y * state.h;

      const rr = n.r * (0.85 + wob * 0.08 + state.energy * 0.18);
      const haloR = rr * (1.9 + state.energy * 0.7);

      n.core.setAttribute('cx', fmt(px));
      n.core.setAttribute('cy', fmt(py));
      n.core.setAttribute('r', fmt(rr));
      n.core.setAttribute('fill', n.color);

      n.halo.setAttribute('cx', fmt(px));
      n.halo.setAttribute('cy', fmt(py));
      n.halo.setAttribute('r', fmt(haloR));
      n.halo.setAttribute('fill', n.haloColor);
      n.halo.setAttribute('opacity', fmt(0.65 - state.energy * 0.25));

      const rot = (wob * 18 + n.hue * 0.12 + t * 6) % 360;
      n.g.setAttribute('transform', `rotate(${fmt(rot)} ${fmt(px)} ${fmt(py)})`);
    }

    for (const g of state.glints) {
      const drift = Math.sin(t * g.speed + g.phase) * 0.02;
      const x = (g.x + drift + c.x * 0.03) % 1;
      const y = (g.y + drift * 0.6 + c.y * 0.03) % 1;
      const px = x * state.w;
      const py = y * state.h;
      const rr = g.r * (0.8 + state.energy * 1.4);
      g.el.setAttribute('cx', fmt(px));
      g.el.setAttribute('cy', fmt(py));
      g.el.setAttribute('r', fmt(rr));
    }

    if (state.audioOn && state.audio) {
      const a = state.audio;
      const now = a.ctx.currentTime;

      const x = c.x;
      const y = c.y;
      const e = state.energy;

      const base = lerp(86, 180, x) * (1 + e * 0.18);
      const sweep = lerp(260, 1200, 1 - y) * (1 + e * 0.35);

      a.pan.pan.setTargetAtTime(lerp(-0.65, 0.65, x), now, 0.03);
      a.filter.frequency.setTargetAtTime(sweep, now, 0.04);
      a.filter.Q.setTargetAtTime(lerp(0.7, 6.2, e), now, 0.04);

      const tilt = lerp(0.06, 0.12, e);
      for (let i = 0; i < a.voices.length; i++) {
        const v = a.voices[i];
        v.osc.frequency.setTargetAtTime(base * v.ratio, now, 0.05);
        const vol = (0.03 + e * tilt) * (i === 0 ? 1.4 : 1.0);
        v.g.gain.setTargetAtTime(vol, now, 0.06);
      }
    }

    state.raf = requestAnimationFrame(tick);
  }

  function wireEvents() {
    const onMove = (e) => {
      onInteract();
      updateConductor(e);
    };

    svg.addEventListener('pointermove', onMove, { passive: true });
    svg.addEventListener('pointerdown', (e) => {
      onInteract();
      updateConductor(e);
      if (!state.audioOn) setAudioOn(true);
    });

    soundBtn.addEventListener('click', () => {
      onInteract();
      setAudioOn(!state.audioOn);
    });

    shuffleBtn.addEventListener('click', () => {
      onInteract();
      reseed();
    });

    window.addEventListener(
      'resize',
      () => {
        updateViewBox();
        drawStaff();
      },
      { passive: true },
    );

    window.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') setAudioOn(!state.audioOn);
      if (e.key === 'r' || e.key === 'R') reseed();
    });
  }

  function start() {
    updateViewBox();
    drawStaff();
    reseed(state.seed);
    wireEvents();
    setStatus(`Seed ${state.seed}. Move to conduct.`);
    state.raf = requestAnimationFrame(tick);
  }

  start();
})();
