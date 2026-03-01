(() => {
  const STORAGE_KEY = 'kvp-6l4:pairs:v1';

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById('pond');
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) return;

  /** @type {HTMLInputElement} */
  const keyInput = document.getElementById('keyInput');
  /** @type {HTMLInputElement} */
  const valueInput = document.getElementById('valueInput');
  /** @type {HTMLButtonElement} */
  const addBtn = document.getElementById('addBtn');
  /** @type {HTMLButtonElement} */
  const muteBtn = document.getElementById('muteBtn');
  /** @type {HTMLButtonElement} */
  const clearBtn = document.getElementById('clearBtn');
  /** @type {HTMLElement} */
  const toastRoot = document.getElementById('toast');

  const DPR = () => Math.min(2, window.devicePixelRatio || 1);

  let w = 0;
  let h = 0;
  let dpr = DPR();

  let running = true;
  let time = 0;

  const view = {
    cx: 0,
    cy: 0,
    zoom: 1,
  };

  const pointer = {
    x: 0,
    y: 0,
    down: false,
    id: null,
    dragTokenId: null,
    lastTapAt: 0,
  };

  const audio = {
    ctx: /** @type {AudioContext | null} */ (null),
    muted: false,
  };

  function toast(message, tone = 'info') {
    const el = document.createElement('div');
    el.className = 'toast__item';
    const prefix = tone === 'danger' ? '!' : tone === 'ok' ? '✓' : '•';
    el.textContent = `${prefix} ${message}`;
    toastRoot.appendChild(el);
    const ttl = 1700;
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity 240ms ease, transform 240ms ease';
      window.setTimeout(() => el.remove(), 320);
    }, ttl);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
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

  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hsl(hh, ss, ll, aa = 1) {
    return `hsla(${hh.toFixed(1)}, ${ss.toFixed(1)}%, ${ll.toFixed(1)}%, ${aa.toFixed(3)})`;
  }

  function ensureAudio() {
    if (audio.ctx) return audio.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    return audio.ctx;
  }

  function pluck(seed, intensity = 1) {
    if (audio.muted) return;
    const actx = ensureAudio();
    if (!actx) return;
    if (actx.state === 'suspended') actx.resume().catch(() => {});

    const now = actx.currentTime;
    const rnd = mulberry32(seed);
    const base = 160 + rnd() * 360;
    const detune = (rnd() - 0.5) * 20;

    const o1 = actx.createOscillator();
    const o2 = actx.createOscillator();
    const g = actx.createGain();
    const f = actx.createBiquadFilter();

    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.value = base;
    o2.frequency.value = base * (1.99 + rnd() * 0.02);
    o2.detune.value = detune;

    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400 + rnd() * 1200, now);
    f.Q.value = 1.2 + rnd() * 1.6;

    const peak = 0.09 * intensity;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);

    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(actx.destination);

    o1.start(now);
    o2.start(now);
    o1.stop(now + 0.7);
    o2.stop(now + 0.7);
  }

  function worldFromScreen(sx, sy) {
    const x = (sx - w * 0.5) / view.zoom + view.cx;
    const y = (sy - h * 0.5) / view.zoom + view.cy;
    return { x, y };
  }

  function screenFromWorld(wx, wy) {
    const x = (wx - view.cx) * view.zoom + w * 0.5;
    const y = (wy - view.cy) * view.zoom + h * 0.5;
    return { x, y };
  }

  function resize() {
    dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const state = {
    tokens: /** @type {Array<{id:string, k:string, v:string, x:number, y:number, hue:number, mass:number}>} */ ([]),
    particles: /** @type {Array<{x:number,y:number,vx:number,vy:number,life:number, hue:number}>} */ ([]),
    seed: Math.floor(Math.random() * 1e9),
    pausedAt: 0,
  };

  function tokenMass(k, v) {
    const a = (k || '').trim().length;
    const b = (v || '').trim().length;
    return clamp((a * 0.4 + b * 0.25) / 8, 0.6, 2.6);
  }

  function normalizeText(s) {
    return (s || '').replace(/\s+/g, ' ').trim();
  }

  function newToken(k, v, x, y) {
    const kk = normalizeText(k);
    const vv = normalizeText(v);
    const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    const hs = hashString(`${kk}::${vv}::${state.seed}`);
    const hue = (hs % 360) + (Math.sin(hs * 0.001) * 12);
    const mass = tokenMass(kk, vv);
    return { id, k: kk, v: vv, x, y, hue, mass };
  }

  function save() {
    try {
      const payload = state.tokens.map((t) => ({
        id: t.id,
        k: t.k,
        v: t.v,
        x: t.x,
        y: t.y,
        hue: t.hue,
        mass: t.mass,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      state.tokens = parsed
        .map((t) => {
          if (!t || typeof t !== 'object') return null;
          const id = typeof t.id === 'string' ? t.id : null;
          const k = typeof t.k === 'string' ? t.k : '';
          const v = typeof t.v === 'string' ? t.v : '';
          const x = typeof t.x === 'number' ? t.x : 0;
          const y = typeof t.y === 'number' ? t.y : 0;
          const hue = typeof t.hue === 'number' ? t.hue : (hashString(k + v) % 360);
          const mass = typeof t.mass === 'number' ? t.mass : tokenMass(k, v);
          if (!id) return null;
          return { id, k: normalizeText(k), v: normalizeText(v), x, y, hue, mass };
        })
        .filter(Boolean);
    } catch {
      // ignore
    }
  }

  function resetParticles() {
    const count = clamp(Math.floor((w * h) / 520), 900, 2200);
    const rnd = mulberry32(hashString(`particles:${state.seed}:${count}`));
    state.particles = [];
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * w * 1.25;
      const y = (rnd() - 0.5) * h * 1.25;
      const vx = (rnd() - 0.5) * 0.2;
      const vy = (rnd() - 0.5) * 0.2;
      const life = rnd() * 1;
      const hue = (rnd() * 360) % 360;
      state.particles.push({ x, y, vx, vy, life, hue });
    }
  }

  function tokenRadius(t) {
    const keyLen = (t.k || '').length;
    const valLen = (t.v || '').length;
    return clamp(22 + keyLen * 0.55 + valLen * 0.22 + t.mass * 4, 22, 52);
  }

  function findTokenAtWorld(wx, wy) {
    for (let i = state.tokens.length - 1; i >= 0; i--) {
      const t = state.tokens[i];
      const r = tokenRadius(t);
      const dx = wx - t.x;
      const dy = wy - t.y;
      if (dx * dx + dy * dy <= r * r) return t;
    }
    return null;
  }

  function flow(x, y, t) {
    const s = 0.0032;
    const a = Math.sin((x * s + t * 0.21) + Math.sin(y * s * 0.9 - t * 0.18) * 0.8);
    const b = Math.cos((y * s + t * 0.17) + Math.cos(x * s * 1.1 + t * 0.22) * 0.8);
    let fx = a;
    let fy = b;

    for (let i = 0; i < state.tokens.length; i++) {
      const tok = state.tokens[i];
      const dx = tok.x - x;
      const dy = tok.y - y;
      const d2 = dx * dx + dy * dy + 260;
      const inv = 1 / Math.sqrt(d2);
      const pull = tok.mass * 86 * inv * inv;
      fx += dx * pull;
      fy += dy * pull;
    }

    const m = Math.hypot(fx, fy) || 1;
    fx /= m;
    fy /= m;
    return { fx, fy };
  }

  function mixHue(h1, h2, t) {
    const a = ((h1 % 360) + 360) % 360;
    const b = ((h2 % 360) + 360) % 360;
    const d = ((((b - a) % 360) + 540) % 360) - 180;
    return (a + d * t + 360) % 360;
  }

  function targetHue(x, y) {
    if (state.tokens.length === 0) return (200 + Math.sin(time * 0.2) * 12 + (x + y) * 0.0003) % 360;
    let best = null;
    let bestW = 0;
    for (const tok of state.tokens) {
      const dx = tok.x - x;
      const dy = tok.y - y;
      const d2 = dx * dx + dy * dy + 200;
      const w = tok.mass / d2;
      if (!best || w > bestW) {
        best = tok;
        bestW = w;
      }
    }
    if (!best) return 210;
    return best.hue;
  }

  function drawTokens() {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-view.cx, -view.cy);

    for (const t of state.tokens) {
      const r = tokenRadius(t);
      const grad = ctx.createRadialGradient(t.x - r * 0.25, t.y - r * 0.25, r * 0.2, t.x, t.y, r * 1.3);
      grad.addColorStop(0, hsl(t.hue, 84, 62, 0.72));
      grad.addColorStop(1, hsl((t.hue + 40) % 360, 90, 42, 0.06));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1 / view.zoom;
      ctx.stroke();

      const key = t.k || '(empty)';
      const val = t.v || '';

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = `${Math.max(12, Math.min(16, r * 0.46))}px Inter, system-ui, sans-serif`;
      ctx.fillText(key, t.x, t.y - Math.min(7, r * 0.16));

      if (val) {
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.font = `${Math.max(10, Math.min(13, r * 0.34))}px Inter, system-ui, sans-serif`;
        ctx.fillText(val, t.x, t.y + Math.min(11, r * 0.22));
      }
    }

    ctx.restore();
  }

  function draw() {
    time += 1 / 60;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-view.cx, -view.cy);

    const speed = 0.72;
    const drift = 0.18;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.life += 0.006;
      if (p.life > 1) {
        p.life = 0;
        const r = mulberry32(hashString(`respawn:${state.seed}:${i}:${Math.floor(time)}`));
        p.x = (r() - 0.5) * w * 1.35;
        p.y = (r() - 0.5) * h * 1.35;
        p.vx = (r() - 0.5) * 0.3;
        p.vy = (r() - 0.5) * 0.3;
        p.hue = (r() * 360) % 360;
      }

      const f = flow(p.x, p.y, time);
      p.vx = p.vx * (1 - drift) + f.fx * drift * 1.2;
      p.vy = p.vy * (1 - drift) + f.fy * drift * 1.2;

      p.x += p.vx * speed;
      p.y += p.vy * speed;

      const bound = Math.max(w, h) * 0.75;
      if (p.x < -bound) p.x = bound;
      if (p.x > bound) p.x = -bound;
      if (p.y < -bound) p.y = bound;
      if (p.y > bound) p.y = -bound;

      const th = targetHue(p.x, p.y);
      p.hue = mixHue(p.hue, th, 0.02);

      const a = 0.06 + (1 - Math.abs(p.life - 0.5) * 2) * 0.09;
      ctx.fillStyle = hsl(p.hue, 90, 62, a);
      ctx.fillRect(p.x, p.y, 1.2, 1.2);
    }

    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const vignette = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vignette.addColorStop(0, 'rgba(30, 50, 90, 0.0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    drawTokens();

    if (running) requestAnimationFrame(loop);
  }

  function loop() {
    if (!running) return;
    if (!state.pausedAt) draw();
    else requestAnimationFrame(loop);
  }

  function addPair(k, v) {
    const kk = normalizeText(k);
    const vv = normalizeText(v);
    if (!kk && !vv) {
      toast('Type something first.', 'danger');
      return;
    }
    const center = worldFromScreen(w * 0.5, h * 0.52);
    const jitter = mulberry32(hashString(`${kk}:${vv}:${Date.now()}`));
    const tok = newToken(kk || 'key', vv || 'value', center.x + (jitter() - 0.5) * 120, center.y + (jitter() - 0.5) * 120);
    state.tokens.push(tok);
    save();
    pluck(hashString(tok.id), 1);
    toast('Added.', 'ok');
  }

  function clearAll() {
    state.tokens = [];
    save();
    toast('Cleared.', 'ok');
    pluck(hashString('clear'), 0.55);
  }

  function updateMuteButton() {
    muteBtn.textContent = audio.muted ? 'Sound: off' : 'Sound: on';
    muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    updateMuteButton();
    toast(audio.muted ? 'Sound off.' : 'Sound on.', 'ok');
    if (!audio.muted) pluck(hashString('unmute'), 0.7);
  }

  function onPointerDown(e) {
    pointer.down = true;
    pointer.id = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    const { x, y } = worldFromScreen(pointer.x, pointer.y);
    const tok = findTokenAtWorld(x, y);
    if (tok) {
      pointer.dragTokenId = tok.id;
      pluck(hashString(tok.id) ^ 0x9e3779b9, 0.55);
    } else {
      pointer.dragTokenId = null;
    }
  }

  function onPointerMove(e) {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    const rect = canvas.getBoundingClientRect();
    const nx = e.clientX - rect.left;
    const ny = e.clientY - rect.top;
    const dx = nx - pointer.x;
    const dy = ny - pointer.y;
    pointer.x = nx;
    pointer.y = ny;

    const tokId = pointer.dragTokenId;
    if (tokId) {
      const tok = state.tokens.find((t) => t.id === tokId);
      if (!tok) return;
      tok.x += dx / view.zoom;
      tok.y += dy / view.zoom;
      tok.mass = tokenMass(tok.k, tok.v);
    } else {
      view.cx -= dx / view.zoom;
      view.cy -= dy / view.zoom;
    }
  }

  function onPointerUp(e) {
    if (e.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = null;
    canvas.releasePointerCapture(e.pointerId);
    if (pointer.dragTokenId) save();
    pointer.dragTokenId = null;
  }

  function onDblClick(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { x, y } = worldFromScreen(sx, sy);
    const tok = findTokenAtWorld(x, y);
    if (!tok) return;

    const nk = normalizeText(window.prompt('Rename key:', tok.k) || tok.k);
    const nv = normalizeText(window.prompt('Rename value:', tok.v) || tok.v);
    tok.k = nk.slice(0, 32);
    tok.v = nv.slice(0, 48);
    tok.mass = tokenMass(tok.k, tok.v);
    save();
    pluck(hashString(tok.id) ^ 0x85ebca6b, 0.85);
    toast('Renamed.', 'ok');
  }

  function onWheel(e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = worldFromScreen(sx, sy);

    const delta = -e.deltaY;
    const z = Math.exp(delta * 0.0012);
    view.zoom = clamp(view.zoom * z, 0.55, 2.8);

    const after = worldFromScreen(sx, sy);
    view.cx += before.x - after.x;
    view.cy += before.y - after.y;
  }

  function onKeyDown(e) {
    if (e.key === ' ') {
      e.preventDefault();
      if (!state.pausedAt) {
        state.pausedAt = performance.now();
        toast('Paused.', 'ok');
      } else {
        state.pausedAt = 0;
        toast('Running.', 'ok');
      }
    }

    if (e.key === 'Enter' && (document.activeElement === keyInput || document.activeElement === valueInput)) {
      e.preventDefault();
      addPair(keyInput.value, valueInput.value);
      keyInput.value = '';
      valueInput.value = '';
      keyInput.focus();
    }
  }

  function init() {
    resize();
    view.cx = 0;
    view.cy = 0;
    view.zoom = 1;

    load();
    resetParticles();
    updateMuteButton();

    if (state.tokens.length === 0) {
      const c = worldFromScreen(w * 0.5, h * 0.52);
      state.tokens.push(newToken('north', 'drift', c.x - 120, c.y - 30));
      state.tokens.push(newToken('south', 'pull', c.x + 120, c.y + 30));
      save();
    }

    window.addEventListener('resize', () => {
      resize();
      resetParticles();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);

    addBtn.addEventListener('click', () => {
      addPair(keyInput.value, valueInput.value);
      keyInput.value = '';
      valueInput.value = '';
      keyInput.focus();
    });

    muteBtn.addEventListener('click', () => toggleMute());
    clearBtn.addEventListener('click', () => clearAll());

    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.fillRect(0, 0, w, h);
    running = true;
    requestAnimationFrame(loop);
  }

  init();
})();
