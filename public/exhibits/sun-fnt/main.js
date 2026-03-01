(() => {
  const editor = document.getElementById('editor');
  const out = document.getElementById('out');
  const textEl = document.getElementById('text');
  const keyChip = document.getElementById('keyChip');
  const btnRandom = document.getElementById('randomize');
  const btnClear = document.getElementById('clear');
  const btnBind = document.getElementById('save');
  const btnSound = document.getElementById('toggleSound');
  const volEl = document.getElementById('vol');

  /** @type {CanvasRenderingContext2D|null} */
  const ectx = editor.getContext('2d', { alpha: false, desynchronized: true });
  /** @type {CanvasRenderingContext2D|null} */
  const octx = out.getContext('2d', { alpha: false, desynchronized: true });
  if (!ectx || !octx) return;

  const STORAGE_KEY = 'sun-fnt:v2:glyphs';
  const RAYS = 12;
  const SPOTS = 9;
  const GRID = 3;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function safeChar(ch) {
    if (!ch) return 'a';
    const c = ch[0];
    if (c === '\n' || c === '\r' || c === '\t') return ' ';
    return c;
  }

  function defaultGlyphForChar(ch) {
    const code = ch.charCodeAt(0) || 32;
    const rng = mulberry32((code * 2654435761) >>> 0);
    let raysMask = 0;
    for (let i = 0; i < RAYS; i++) {
      const on = rng() > 0.55;
      if (on) raysMask |= 1 << i;
    }
    let spotsMask = 0;
    for (let i = 0; i < SPOTS; i++) {
      const on = rng() > 0.68;
      if (on) spotsMask |= 1 << i;
    }
    const hue = Math.floor((20 + rng() * 45 + (code % 17) * 3) % 360);
    return { raysMask, spotsMask, hue };
  }

  /** @type {Record<string, {raysMask:number, spotsMask:number, hue:number}>} */
  let glyphs = {};

  function loadGlyphs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      glyphs = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof k !== 'string' || k.length !== 1) continue;
        if (!v || typeof v !== 'object') continue;
        const raysMask = (v.raysMask >>> 0) & ((1 << RAYS) - 1);
        const spotsMask = (v.spotsMask >>> 0) & ((1 << SPOTS) - 1);
        const hue = clamp(Number(v.hue) || 0, 0, 359);
        glyphs[k] = { raysMask, spotsMask, hue };
      }
    } catch {
      glyphs = {};
    }
  }

  function saveGlyphs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(glyphs));
    } catch {
      // ignore
    }
  }

  function getGlyph(ch) {
    const c = safeChar(ch);
    return glyphs[c] || defaultGlyphForChar(c);
  }

  const state = {
    dpr: 1,
    ew: 1,
    eh: 1,
    ow: 1,
    oh: 1,
    selected: 'a',
    working: defaultGlyphForChar('a'),
    t0: performance.now(),
    soundOn: false,
    volume: 0.35,
    audio: /** @type {AudioContext|null} */ (null),
  };

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.dpr = dpr;
    {
      const r = editor.getBoundingClientRect();
      const w = Math.max(1, Math.floor(r.width * dpr));
      const h = Math.max(1, Math.floor(r.height * dpr));
      if (editor.width !== w || editor.height !== h) {
        editor.width = w;
        editor.height = h;
      }
      state.ew = w;
      state.eh = h;
    }
    {
      const r = out.getBoundingClientRect();
      const w = Math.max(1, Math.floor(r.width * dpr));
      const h = Math.max(1, Math.floor(r.height * dpr));
      if (out.width !== w || out.height !== h) {
        out.width = w;
        out.height = h;
      }
      state.ow = w;
      state.oh = h;
    }
  }

  function editorGeometry() {
    const w = state.ew;
    const h = state.eh;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.34;
    const ringIn = r * 0.72;
    const ringOut = r * 1.05;
    const core = r * 0.62;
    return { cx, cy, r, ringIn, ringOut, core };
  }

  function drawBackground(ctx, w, h, time) {
    ctx.fillStyle = '#08070b';
    ctx.fillRect(0, 0, w, h);
    const v = 0.5 + 0.5 * Math.sin(time * 0.25);
    const g = ctx.createRadialGradient(w * 0.4, h * 0.3, 20, w * 0.5, h * 0.55, Math.max(w, h) * 0.9);
    g.addColorStop(0, `rgba(255, 130, 50, ${0.1 + 0.06 * v})`);
    g.addColorStop(0.35, `rgba(150, 80, 255, ${0.05 + 0.04 * (1 - v)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawGlyph(ctx, x, y, size, glyph, time, glow) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const baseR = size * 0.33;

    const hue = glyph.hue;
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.2 + hue * 0.02);

    const sun = ctx.createRadialGradient(cx, cy, baseR * 0.08, cx, cy, baseR * 1.1);
    sun.addColorStop(0, `hsla(${hue} 95% 70% / ${0.95})`);
    sun.addColorStop(0.5, `hsla(${hue + 10} 95% 55% / ${0.92})`);
    sun.addColorStop(1, `hsla(${hue + 25} 95% 35% / ${0.88})`);

    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.85 + 0.15 * pulse;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, size * 0.02);

    for (let i = 0; i < RAYS; i++) {
      const on = (glyph.raysMask >>> i) & 1;
      if (!on) continue;
      const a = (i / RAYS) * Math.PI * 2 + time * 0.15;
      const len = size * (0.23 + 0.05 * Math.sin(time * 2 + i));
      const r0 = baseR * 0.95;
      const r1 = r0 + len;
      const x0 = cx + Math.cos(a) * r0;
      const y0 = cy + Math.sin(a) * r0;
      const x1 = cx + Math.cos(a) * r1;
      const y1 = cy + Math.sin(a) * r1;
      ctx.strokeStyle = `hsla(${(hue + i * 9) % 360} 95% 62% / ${0.52 + 0.22 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const cell = size * 0.085;
    const g0 = -(GRID * cell) / 2;
    ctx.fillStyle = `hsla(${(hue + 190) % 360} 90% 92% / 0.78)`;
    for (let iy = 0; iy < GRID; iy++) {
      for (let ix = 0; ix < GRID; ix++) {
        const idx = ix + iy * GRID;
        const on = (glyph.spotsMask >>> idx) & 1;
        if (!on) continue;
        const px = cx + g0 + ix * cell + cell * 0.12;
        const py = cy + g0 + iy * cell + cell * 0.12;
        ctx.fillRect(px, py, cell * 0.76, cell * 0.76);
      }
    }

    if (glow) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.06 + 0.08 * pulse;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.9);
      halo.addColorStop(0, `rgba(255, 160, 80, ${0.3 + 0.1 * pulse})`);
      halo.addColorStop(0.4, `rgba(255, 90, 40, ${0.15 + 0.08 * pulse})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function drawEditor(time) {
    const w = state.ew;
    const h = state.eh;
    drawBackground(ectx, w, h, time);
    const { cx, cy, ringIn, ringOut, core } = editorGeometry();

    const g = state.working;

    ectx.globalCompositeOperation = 'source-over';
    drawGlyph(ectx, cx - core * 1.25, cy - core * 1.25, core * 2.5, g, time, true);

    ectx.lineWidth = Math.max(1, core * 0.05);
    ectx.strokeStyle = 'rgba(255,255,255,0.1)';
    ectx.beginPath();
    ectx.arc(cx, cy, ringIn, 0, Math.PI * 2);
    ectx.arc(cx, cy, ringOut, 0, Math.PI * 2);
    ectx.stroke();

    for (let i = 0; i < RAYS; i++) {
      const a0 = (i / RAYS) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / RAYS) * Math.PI * 2 - Math.PI / 2;
      const on = (g.raysMask >>> i) & 1;
      const fill = on ? `hsla(${(g.hue + i * 11) % 360} 95% 58% / 0.22)` : 'rgba(255,255,255,0.03)';
      ectx.fillStyle = fill;
      ectx.beginPath();
      ectx.moveTo(cx + Math.cos(a0) * ringIn, cy + Math.sin(a0) * ringIn);
      ectx.arc(cx, cy, ringIn, a0, a1);
      ectx.lineTo(cx + Math.cos(a1) * ringOut, cy + Math.sin(a1) * ringOut);
      ectx.arc(cx, cy, ringOut, a1, a0, true);
      ectx.closePath();
      ectx.fill();
    }

    ectx.fillStyle = 'rgba(255,255,255,0.08)';
    ectx.font = `${Math.max(12, Math.floor(Math.min(w, h) * 0.04))}px ui-monospace, monospace`;
    ectx.textAlign = 'center';
    ectx.textBaseline = 'alphabetic';
    ectx.fillText('ring = rays', cx, cy - ringOut - 10);
    ectx.fillText('core = spots', cx, cy + ringOut + 30);
  }

  function drawOutput(time) {
    const w = state.ow;
    const h = state.oh;
    drawBackground(octx, w, h, time * 0.8);

    const text = (textEl && textEl.value ? textEl.value : '').slice(0, 600);
    const lines = text.split('\n').slice(0, 18);

    const pad = Math.max(10, Math.floor(Math.min(w, h) * 0.045));
    const cell = Math.max(26, Math.floor(Math.min(w, h) * 0.12));
    const gap = Math.max(8, Math.floor(cell * 0.18));

    let y = pad;
    for (let li = 0; li < lines.length; li++) {
      const line = [...lines[li]];
      let x = pad;
      for (let ci = 0; ci < line.length; ci++) {
        if (x + cell > w - pad) break;
        const ch = safeChar(line[ci]);
        const glyph = getGlyph(ch);
        drawGlyph(octx, x, y, cell, glyph, time + (li * 0.4 + ci * 0.22), false);
        x += cell + gap;
      }
      y += cell + gap;
      if (y + cell > h - pad) break;
    }

    octx.globalCompositeOperation = 'source-over';
    octx.fillStyle = 'rgba(255,255,255,0.08)';
    octx.font = `${Math.max(12, Math.floor(Math.min(w, h) * 0.03))}px ui-monospace, monospace`;
    octx.textAlign = 'right';
    octx.textBaseline = 'bottom';
    octx.fillText('press keys to edit, bind to save', w - pad, h - pad);
  }

  function hitTestEditor(clientX, clientY) {
    const rect = editor.getBoundingClientRect();
    const x = (clientX - rect.left) * state.dpr;
    const y = (clientY - rect.top) * state.dpr;
    const { cx, cy, ringIn, ringOut, core } = editorGeometry();
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const a = (ang + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);

    if (r >= ringIn && r <= ringOut) {
      const idx = Math.floor((a / (Math.PI * 2)) * RAYS) % RAYS;
      return { type: 'ray', idx };
    }
    if (r <= core * 0.82) {
      const cell = (core * 0.9) / GRID;
      const ox = dx + (GRID * cell) / 2;
      const oy = dy + (GRID * cell) / 2;
      const ix = Math.floor(ox / cell);
      const iy = Math.floor(oy / cell);
      if (ix >= 0 && ix < GRID && iy >= 0 && iy < GRID) {
        const idx = ix + iy * GRID;
        return { type: 'spot', idx };
      }
      return { type: 'core', idx: -1 };
    }
    return { type: 'none', idx: -1 };
  }

  function toggleRay(i) {
    state.working.raysMask ^= 1 << i;
    playGlyphPreview();
  }

  function toggleSpot(i) {
    state.working.spotsMask ^= 1 << i;
    playGlyphPreview();
  }

  function clearWorking() {
    state.working = { raysMask: 0, spotsMask: 0, hue: state.working.hue };
    playGlyphPreview();
  }

  function randomizeWorking() {
    const rng = mulberry32(((Math.random() * 1e9) | 0) >>> 0);
    let raysMask = 0;
    for (let i = 0; i < RAYS; i++) if (rng() > 0.5) raysMask |= 1 << i;
    let spotsMask = 0;
    for (let i = 0; i < SPOTS; i++) if (rng() > 0.65) spotsMask |= 1 << i;
    const hue = (state.working.hue + 20 + Math.floor(rng() * 80)) % 360;
    state.working = { raysMask, spotsMask, hue };
    playGlyphPreview();
  }

  function bindWorking() {
    const k = state.selected;
    glyphs[k] = { ...state.working };
    saveGlyphs();
    keyChip.textContent = k === ' ' ? 'space' : k;
    keyChip.classList.remove('flash');
    void keyChip.offsetWidth;
    keyChip.classList.add('flash');
  }

  function setSelected(ch) {
    const c = safeChar(ch).toLowerCase();
    state.selected = c;
    keyChip.textContent = c === ' ' ? 'space' : c;
    const g = glyphs[c] || defaultGlyphForChar(c);
    state.working = { ...g };
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      state.audio = ac;
      return ac;
    } catch {
      return null;
    }
  }

  function playTone(freq, dur, gain) {
    const ac = ensureAudio();
    if (!ac) return;
    const t0 = ac.currentTime;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(ac.destination);

    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t0);
    o.connect(g);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function glyphEnergy(g) {
    const rays = popcount(g.raysMask);
    const spots = popcount(g.spotsMask);
    return clamp((rays / RAYS) * 0.65 + (spots / SPOTS) * 0.35, 0, 1);
  }

  function popcount(x) {
    x >>>= 0;
    let c = 0;
    while (x) {
      x &= x - 1;
      c++;
    }
    return c;
  }

  function playGlyphPreview() {
    if (!state.soundOn) return;
    const v = state.volume;
    const g = state.working;
    const e = glyphEnergy(g);
    const base = 180 + (g.hue % 60) * 4;
    const rays = popcount(g.raysMask);
    const spots = popcount(g.spotsMask);
    playTone(base, 0.12, v * 0.06 * (0.2 + e));
    if (rays > 0) playTone(base * (3 / 2), 0.1, v * 0.035 * (0.2 + rays / RAYS));
    if (spots > 0) playTone(base * 2, 0.08, v * 0.02 * (0.2 + spots / SPOTS));
  }

  function playTypedChar(ch) {
    if (!state.soundOn) return;
    const v = state.volume;
    const g = getGlyph(ch);
    const e = glyphEnergy(g);
    const base = 160 + (g.hue % 70) * 3.2;
    const det = 0.98 + (popcount(g.raysMask) / RAYS) * 0.05;
    playTone(base * det, 0.08, v * 0.05 * (0.2 + e));
    if ((g.raysMask & 1) || (g.raysMask & (1 << 6))) playTone(base * 2.01, 0.06, v * 0.02);
  }

  function tick(now) {
    resize();
    const time = (now - state.t0) / 1000;
    drawEditor(time);
    drawOutput(time);
    requestAnimationFrame(tick);
  }

  function setSound(on) {
    state.soundOn = on;
    btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
    btnSound.textContent = on ? 'Sound on' : 'Sound off';
    if (on) {
      const ac = ensureAudio();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
      playGlyphPreview();
    }
  }

  editor.addEventListener('pointerdown', (e) => {
    const hit = hitTestEditor(e.clientX, e.clientY);
    if (hit.type === 'ray') toggleRay(hit.idx);
    if (hit.type === 'spot') toggleSpot(hit.idx);
    if (hit.type === 'core' && hit.idx === -1) {
      state.working.hue = (state.working.hue + 18) % 360;
      playGlyphPreview();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length === 1) {
      setSelected(e.key);
      playGlyphPreview();
    }
    if (e.key === ' ') setSelected(' ');
  });

  if (btnRandom) btnRandom.addEventListener('click', randomizeWorking);
  if (btnClear) btnClear.addEventListener('click', clearWorking);
  if (btnBind) btnBind.addEventListener('click', bindWorking);
  if (btnSound)
    btnSound.addEventListener('click', () => {
      setSound(!state.soundOn);
    });
  if (volEl)
    volEl.addEventListener('input', () => {
      state.volume = clamp(Number(volEl.value) || 0, 0, 1);
    });

  if (textEl) {
    textEl.addEventListener('keydown', (e) => {
      if (e.key && e.key.length === 1) playTypedChar(e.key);
      if (e.key === 'Enter') playTypedChar('\n');
      if (e.key === 'Backspace') playTypedChar('\b');
    });
  }

  const style = document.createElement('style');
  style.textContent = `
    .flash { animation: flash 280ms ease; }
    @keyframes flash { 0% { filter: brightness(1.8); } 100% { filter: brightness(1); } }
  `;
  document.head.appendChild(style);

  loadGlyphs();
  setSelected('a');
  setSound(false);
  requestAnimationFrame(tick);
})();

