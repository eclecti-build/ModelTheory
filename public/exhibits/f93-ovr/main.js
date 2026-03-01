(() => {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) return;

  const ui = {
    reset: /** @type {HTMLButtonElement} */ (document.getElementById('reset')),
    undo: /** @type {HTMLButtonElement} */ (document.getElementById('undo')),
    sound: /** @type {HTMLButtonElement} */ (document.getElementById('sound')),
    flow: /** @type {HTMLInputElement} */ (document.getElementById('flow')),
    ink: /** @type {HTMLInputElement} */ (document.getElementById('ink')),
    grain: /** @type {HTMLInputElement} */ (document.getElementById('grain')),
    axioms: /** @type {HTMLDivElement} */ (document.getElementById('axioms')),
  };

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    last: performance.now(),
    flow: 0.62,
    ink: 0.55,
    grain: 0.35,
    down: false,
    pointerId: -1,
    soundOn: false,
  };

  /** @type {{x:number,y:number,str:number,hue:number,spin:number,created:number}[]} */
  const axioms = [];

  const MAX_AXIOMS = 9;

  const particles = {
    n: 0,
    x: /** @type {Float32Array} */ (new Float32Array(0)),
    y: /** @type {Float32Array} */ (new Float32Array(0)),
    px: /** @type {Float32Array} */ (new Float32Array(0)),
    py: /** @type {Float32Array} */ (new Float32Array(0)),
    hue: /** @type {Float32Array} */ (new Float32Array(0)),
  };

  const audio = {
    ctx: /** @type {AudioContext | null} */ (null),
    master: /** @type {GainNode | null} */ (null),
    noise: /** @type {AudioBufferSourceNode | null} */ (null),
    noiseGain: /** @type {GainNode | null} */ (null),
  };

  function setAxiomCount() {
    ui.axioms.textContent = `Axioms: ${axioms.length}`;
  }

  function syncSoundButton() {
    ui.sound.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
    ui.sound.textContent = state.soundOn ? 'Sound: on' : 'Sound: off';
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));

    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    const area = state.w * state.h;
    const target = Math.floor(clamp(area / 950, 7000, 24000));
    if (target !== particles.n) {
      particles.n = target;
      particles.x = new Float32Array(target);
      particles.y = new Float32Array(target);
      particles.px = new Float32Array(target);
      particles.py = new Float32Array(target);
      particles.hue = new Float32Array(target);
      seedParticles();
    }
  }

  function seedParticles() {
    for (let i = 0; i < particles.n; i++) {
      const x = Math.random() * state.w;
      const y = Math.random() * state.h;
      particles.x[i] = x;
      particles.y[i] = y;
      particles.px[i] = x;
      particles.py[i] = y;
      particles.hue[i] = (200 + Math.random() * 140) % 360;
    }
    ctx.fillStyle = '#070912';
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function noise2(x, y, t) {
    const a = Math.sin(x * 0.012 + t * 0.0009);
    const b = Math.cos(y * 0.011 - t * 0.0008);
    const c = Math.sin((x + y) * 0.007 + t * 0.0006);
    return a * 0.55 + b * 0.35 + c * 0.45;
  }

  function flowAt(x, y, t) {
    const nx = (x / state.w - 0.5) * 2;
    const ny = (y / state.h - 0.5) * 2;

    const s = lerp(0.9, 2.6, state.flow);
    const n1 = noise2(x * s, y * s, t);
    const n2 = noise2((x + 19.2) * s, (y - 13.7) * s, t + 777.0);
    const angle = (n1 * 1.45 + n2 * 1.10) * Math.PI;

    let vx = Math.cos(angle);
    let vy = Math.sin(angle);

    const bias = 0.20 + 0.55 * (1 - Math.abs(ny));
    vx += nx * -0.25 * bias;
    vy += (ny * 0.10) * (0.35 + 0.65 * (1 - Math.abs(nx)));

    if (axioms.length) {
      for (let i = 0; i < axioms.length; i++) {
        const a = axioms[i];
        const dx = x - a.x;
        const dy = y - a.y;
        const r2 = dx * dx + dy * dy;
        const sigma = 120 + 210 * (1 - state.flow);
        const g = Math.exp(-r2 / (sigma * sigma));
        const k = a.str * g;

        const inv = 1 / (Math.sqrt(r2 + 28) + 0.001);
        const px = -dy * inv;
        const py = dx * inv;
        vx += px * k * a.spin;
        vy += py * k * a.spin;
      }
    }

    const mag = Math.sqrt(vx * vx + vy * vy) + 1e-6;
    const m = lerp(0.25, 1.45, state.flow);
    vx = (vx / mag) * m;
    vy = (vy / mag) * m;
    return [vx, vy];
  }

  function addAxiom(x, y, strengthBoost = 0) {
    const hue = (190 + Math.random() * 170) % 360;
    const spin = Math.random() < 0.5 ? 1 : -1;
    const str = 0.75 + Math.random() * 0.85 + strengthBoost;
    axioms.push({ x, y, str, hue, spin, created: performance.now() });
    while (axioms.length > MAX_AXIOMS) axioms.shift();
    setAxiomCount();
    if (state.soundOn) ping(hue, str);
  }

  function undoAxiom() {
    axioms.pop();
    setAxiomCount();
  }

  function resetAll() {
    axioms.length = 0;
    setAxiomCount();
    seedParticles();
  }

  function drawAxioms(t) {
    if (!axioms.length) return;
    for (let i = 0; i < axioms.length; i++) {
      const a = axioms[i];
      const age = (t - a.created) / 1000;
      const pulse = 0.5 + 0.5 * Math.sin(age * 2.2);
      const r = 7 + pulse * 10;
      const alpha = 0.12 + 0.08 * pulse;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, TAU);
      ctx.fillStyle = `hsla(${a.hue}, 90%, 70%, ${alpha})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(a.x, a.y, r + 8, 0, TAU);
      ctx.strokeStyle = `hsla(${a.hue}, 95%, 72%, ${0.12})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function step(t) {
    const dt = clamp((t - state.last) / 1000, 0.001, 0.033);
    state.last = t;

    state.flow = clamp(parseInt(ui.flow.value, 10) / 100, 0, 1);
    state.ink = clamp(parseInt(ui.ink.value, 10) / 100, 0, 1);
    state.grain = clamp(parseInt(ui.grain.value, 10) / 100, 0, 1);

    const fade = lerp(0.07, 0.018, state.ink);
    ctx.fillStyle = `rgba(7, 9, 18, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    const lineAlpha = lerp(0.07, 0.19, state.ink);
    const lineW = lerp(0.55, 1.35, state.ink);
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const jitter = lerp(0.0, 0.9, state.grain);
    const speed = lerp(60, 180, state.flow);

    for (let i = 0; i < particles.n; i++) {
      let x = particles.x[i];
      let y = particles.y[i];

      const [vx, vy] = flowAt(x, y, t);

      const jx = (Math.random() - 0.5) * jitter;
      const jy = (Math.random() - 0.5) * jitter;

      const px = x;
      const py = y;

      x += (vx * speed) * dt + jx;
      y += (vy * speed) * dt + jy;

      if (x < 0) x += state.w;
      if (x >= state.w) x -= state.w;
      if (y < 0) y += state.h;
      if (y >= state.h) y -= state.h;

      particles.x[i] = x;
      particles.y[i] = y;

      const hue = (particles.hue[i] + (vx * 9 + vy * 7)) % 360;
      particles.hue[i] = hue;

      ctx.strokeStyle = `hsla(${hue}, 88%, 72%, ${lineAlpha})`;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    drawAxioms(t);
    requestAnimationFrame(step);
  }

  function pointerToCanvas(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    return [x, y];
  }

  function startSoundIfNeeded() {
    if (audio.ctx) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const master = ac.createGain();
      master.gain.value = 0.22;
      master.connect(ac.destination);

      const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const v = (Math.random() * 2 - 1);
        data[i] = v * v * v * 0.33;
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const noiseGain = ac.createGain();
      noiseGain.gain.value = 0.0;
      noise.connect(noiseGain);
      noiseGain.connect(master);
      noise.start();

      audio.ctx = ac;
      audio.master = master;
      audio.noise = noise;
      audio.noiseGain = noiseGain;
      ac.resume().catch(() => {});
    } catch {
      audio.ctx = null;
    }
  }

  function ping(hue, str) {
    if (!audio.ctx || !audio.master) return;
    const ac = audio.ctx;

    const base = lerp(160, 520, ((hue % 360) / 360));
    const freq = base * lerp(0.9, 1.25, Math.random());
    const t = ac.currentTime;
    const dur = lerp(0.08, 0.16, clamp(str / 2, 0, 1));

    const o = ac.createOscillator();
    o.type = Math.random() < 0.6 ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const p = ac.createStereoPanner();
    p.pan.setValueAtTime(lerp(-0.65, 0.65, Math.random()), t);

    o.connect(g);
    g.connect(p);
    p.connect(audio.master);

    o.start(t);
    o.stop(t + dur + 0.02);

    if (audio.noiseGain) {
      const ng = audio.noiseGain.gain;
      const bump = lerp(0.003, 0.014, clamp(str / 2, 0, 1));
      ng.cancelScheduledValues(t);
      ng.setValueAtTime(ng.value, t);
      ng.linearRampToValueAtTime(bump, t + 0.01);
      ng.linearRampToValueAtTime(0.0, t + 0.12);
    }
  }

  function bind() {
    ui.reset.addEventListener('click', resetAll);
    ui.undo.addEventListener('click', undoAxiom);

    ui.sound.addEventListener('click', () => {
      const next = !state.soundOn;
      if (next) startSoundIfNeeded();
      if (audio.ctx) audio.ctx.resume().catch(() => {});
      state.soundOn = next && !!audio.ctx;
      syncSoundButton();
    });

    const onDown = (e) => {
      if (!(e instanceof PointerEvent)) return;
      if (state.down) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      state.down = true;
      state.pointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);

      if (state.soundOn && !audio.ctx) {
        startSoundIfNeeded();
        if (audio.ctx) audio.ctx.resume().catch(() => {});
        if (!audio.ctx) {
          state.soundOn = false;
          syncSoundButton();
        }
      }

      const [x, y] = pointerToCanvas(e);
      addAxiom(x, y, 0.20);
    };

    const onMove = (e) => {
      if (!(e instanceof PointerEvent)) return;
      if (!state.down || e.pointerId !== state.pointerId) return;
      const [x, y] = pointerToCanvas(e);

      const last = axioms[axioms.length - 1];
      if (!last) return;
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy > 26 * 26) addAxiom(x, y, -0.05);
    };

    const onUp = (e) => {
      if (!(e instanceof PointerEvent)) return;
      if (!state.down || e.pointerId !== state.pointerId) return;
      state.down = false;
      state.pointerId = -1;
    };

    canvas.addEventListener('pointerdown', onDown, { passive: true });
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerup', onUp, { passive: true });
    canvas.addEventListener('pointercancel', onUp, { passive: true });

    window.addEventListener('resize', resize, { passive: true });
  }

  function init() {
    bind();
    resize();
    setAxiomCount();
    requestAnimationFrame((t) => {
      state.last = t;
      requestAnimationFrame(step);
    });
  }

  init();
})();
