(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const epochLabel = document.getElementById('epoch-label');
  const eraName = document.getElementById('era-name');
  const infoToggle = document.getElementById('info-toggle');
  const infoPanel = document.getElementById('info-panel');

  let W, H, cols, rows;
  let strata = null;
  let surface = null;
  let time = 0;
  let sedimentClock = 0;
  let windPhase = 0;
  let seismicEvents = [];
  let paused = false;
  let imageData = null;
  let buf32 = null;

  const PALETTE = [
    [20, 12, 24],
    [35, 18, 30],
    [52, 24, 36],
    [72, 30, 28],
    [95, 42, 28],
    [118, 58, 30],
    [138, 75, 35],
    [155, 92, 42],
    [148, 105, 50],
    [135, 112, 58],
    [115, 118, 62],
    [90, 115, 68],
    [68, 105, 78],
    [52, 90, 88],
    [48, 76, 98],
    [56, 72, 108],
    [70, 82, 118],
    [85, 95, 125],
    [102, 108, 132],
    [120, 120, 135],
    [138, 132, 130],
    [152, 142, 125],
    [165, 150, 118],
    [178, 158, 108],
    [188, 168, 125],
    [195, 178, 148],
    [185, 175, 165],
    [175, 180, 175],
    [162, 172, 158],
    [145, 158, 135],
    [125, 142, 112],
    [105, 128, 92],
  ];

  const ERAS = [
    { start: 0, name: 'Hadean' },
    { start: 500, name: 'Archean' },
    { start: 1500, name: 'Proterozoic' },
    { start: 2500, name: 'Paleozoic' },
    { start: 3200, name: 'Mesozoic' },
    { start: 3800, name: 'Cenozoic' },
    { start: 4400, name: 'Anthropocene' },
  ];

  const PX = 3;
  const TIME_RATE = 15;
  const SEDIMENT_INTERVAL = 8;

  function noise1D(x) {
    const i = Math.floor(x);
    const f = x - i;
    const t = f * f * (3 - 2 * f);
    const a = hash1(i);
    const b = hash1(i + 1);
    return a + (b - a) * t;
  }

  function hash1(n) {
    let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function fbm(x, oct, pers) {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < oct; i++) {
      v += noise1D(x * f) * a;
      m += a;
      a *= pers;
      f *= 2;
    }
    return v / m;
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    const nc = Math.ceil(W / PX);
    const nr = Math.ceil(H / PX);

    if (strata && cols && rows) {
      rebuildGrid(nc, nr);
    } else {
      cols = nc;
      rows = nr;
      init();
    }

    imageData = ctx.createImageData(W, H);
    buf32 = new Uint32Array(imageData.data.buffer);
  }

  function rebuildGrid(nc, nr) {
    const os = strata, osurf = surface, oc = cols, or_ = rows;
    cols = nc;
    rows = nr;
    strata = new Array(cols);
    surface = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      const sc = Math.min(Math.floor(c * oc / cols), oc - 1);
      strata[c] = new Uint8Array(rows);
      if (os[sc]) {
        for (let r = 0; r < rows; r++) {
          const sr = Math.min(Math.floor(r * or_ / rows), or_ - 1);
          strata[c][r] = sr < os[sc].length ? os[sc][sr] : 0;
        }
      }
      surface[c] = osurf[sc] * (rows / or_);
    }
  }

  function init() {
    strata = new Array(cols);
    surface = new Float32Array(cols);
    time = 0;
    sedimentClock = 0;
    windPhase = Math.random() * 1000;
    seismicEvents = [];

    for (let c = 0; c < cols; c++) {
      strata[c] = new Uint8Array(rows);
    }

    // Build a rich initial terrain: multiple geological events compressed
    const seed = Math.random() * 1000;
    const layerCount = 14;
    const maxH = Math.floor(rows * 0.55);

    for (let layer = 0; layer < layerCount; layer++) {
      const frac = layer / layerCount;
      const palIdx = Math.min(Math.floor(frac * PALETTE.length * 0.45), PALETTE.length - 1);

      for (let c = 0; c < cols; c++) {
        const baseH = maxH * (0.3 + 0.7 * frac);
        const noise = fbm(c * 0.008 + seed + layer * 7.3, 4, 0.5);
        const faultOffset = Math.sin(c * 0.003 + layer * 1.1) * rows * 0.04;
        const targetH = Math.floor(baseH * noise + faultOffset);

        const h = Math.floor(surface[c]);
        const fillTo = Math.min(targetH, rows - 2);
        if (fillTo > h) {
          for (let r = h; r <= fillTo; r++) {
            const vary = Math.max(0, Math.min(PALETTE.length - 1,
              palIdx + Math.floor((Math.random() - 0.5) * 2.5)
            ));
            strata[c][r] = vary;
          }
          surface[c] = fillTo;
        }
      }
    }

    // Carve some initial valleys
    for (let v = 0; v < 5; v++) {
      const center = Math.floor(Math.random() * cols);
      const width = 30 + Math.floor(Math.random() * 80);
      const depth = 8 + Math.floor(Math.random() * 20);
      for (let c = Math.max(0, center - width); c < Math.min(cols, center + width); c++) {
        const dist = Math.abs(c - center) / width;
        const carve = Math.floor(depth * (1 - dist * dist));
        const h = Math.floor(surface[c]);
        const newH = Math.max(2, h - carve);
        for (let r = newH + 1; r <= h; r++) {
          strata[c][r] = 0;
        }
        surface[c] = newH;
      }
    }
  }

  function depositSediment() {
    const palIdx = Math.min(
      Math.floor((time / 5000) * PALETTE.length),
      PALETTE.length - 1
    );

    const wavePhase = time * 0.0003;

    for (let c = 0; c < cols; c++) {
      const h = Math.floor(surface[c]);
      if (h >= rows - 2) continue;

      const chance = 0.55 + 0.35 * fbm(c * 0.012 + wavePhase, 3, 0.5);
      if (Math.random() < chance) {
        const vary = Math.max(0, Math.min(PALETTE.length - 1,
          palIdx + Math.floor((Math.random() - 0.5) * 3)
        ));
        strata[c][h + 1] = vary;
        surface[c] = h + 1;
      }
    }
  }

  function erodeWind() {
    windPhase += 0.004;
    const dir = Math.sin(windPhase) > 0 ? 1 : -1;
    const str = 0.3 + 0.7 * Math.abs(Math.sin(windPhase * 0.7));
    const count = Math.floor(cols * 0.08);

    for (let i = 0; i < count; i++) {
      const c = Math.floor(Math.random() * cols);
      const h = Math.floor(surface[c]);
      if (h <= 2) continue;

      const l = c > 0 ? surface[c - 1] : surface[c];
      const r = c < cols - 1 ? surface[c + 1] : surface[c];
      if (surface[c] <= l + 0.3 && surface[c] <= r + 0.3) continue;

      if (Math.random() < str * 0.5) {
        const col = strata[c][h];
        strata[c][h] = 0;
        surface[c] = h - 1;

        let dc = c + dir * Math.floor(2 + Math.random() * 8);
        dc = Math.max(0, Math.min(cols - 1, dc));
        const dh = Math.floor(surface[dc]);
        if (dh < rows - 2) {
          strata[dc][dh + 1] = col;
          surface[dc] = dh + 1;
        }
      }
    }
  }

  function erodeWater() {
    const rain = 0.5 + 0.5 * Math.sin(time * 0.0005);
    const count = Math.floor(cols * 0.04);

    for (let i = 0; i < count; i++) {
      let c = Math.floor(Math.random() * cols);
      let energy = 0.8 + rain;

      for (let s = 0; s < 30 && energy > 0.05; s++) {
        const h = surface[c];
        const lh = c > 0 ? surface[c - 1] : h + 99;
        const rh = c < cols - 1 ? surface[c + 1] : h + 99;

        let d = 0;
        if (lh < rh && lh < h) d = -1;
        else if (rh < lh && rh < h) d = 1;
        else if (lh < h) d = -1;
        else if (rh < h) d = 1;
        else break;

        const hi = Math.floor(h);
        if (hi > 2 && Math.random() < energy * 0.35) {
          strata[c][hi] = 0;
          surface[c] = hi - 1;
          energy += 0.08;

          const depC = Math.max(0, Math.min(cols - 1,
            c + d * Math.floor(1 + Math.random() * 4)
          ));
          const depH = Math.floor(surface[depC]);
          if (depH < rows - 2 && surface[depC] < h) {
            const pi = Math.min(
              Math.floor((time / 5000) * PALETTE.length),
              PALETTE.length - 1
            );
            strata[depC][depH + 1] = pi;
            surface[depC] = depH + 1;
          }
        }

        c = Math.max(0, Math.min(cols - 1, c + d));
        energy *= 0.82;
      }
    }
  }

  function processSeismic() {
    for (let i = seismicEvents.length - 1; i >= 0; i--) {
      const ev = seismicEvents[i];
      ev.age++;
      if (ev.age > 50) { seismicEvents.splice(i, 1); continue; }

      const rad = ev.age * 4;
      const str = Math.max(0, 1 - ev.age / 50);

      for (let c = Math.max(0, ev.col - rad); c < Math.min(cols, ev.col + rad); c++) {
        const dist = Math.abs(c - ev.col);
        const fo = 1 - dist / rad;
        if (fo <= 0) continue;

        const shake = Math.sin(dist * 0.4 - ev.age * 0.35) * str * fo * 5;
        const h = Math.floor(surface[c]);

        if (shake > 1.2 && h > 3) {
          const rem = Math.min(Math.floor(shake), h - 2);
          for (let r = h; r > h - rem; r--) strata[c][r] = 0;
          surface[c] = h - rem;
        } else if (shake < -1.2 && h < rows - 4) {
          const add = Math.min(Math.floor(-shake), rows - h - 3);
          const tc = strata[c][h] || 0;
          for (let r = h + 1; r <= h + add; r++) strata[c][r] = tc;
          surface[c] = h + add;
        }
      }
    }
  }

  function render() {
    buf32.fill(0xFF0F0A0A); // ABGR for #0a0a0f

    for (let c = 0; c < cols; c++) {
      const sx = c * PX;
      if (sx >= W) continue;
      const surfH = Math.floor(surface[c]);
      const col = strata[c];
      const pxW = Math.min(PX, W - sx);

      for (let r = 0; r <= surfH && r < rows; r++) {
        const ci = col[r];
        const p = PALETTE[ci] || PALETTE[0];

        const depthFrac = surfH > 0 ? r / surfH : 0;
        const shade = 0.55 + 0.45 * depthFrac;
        const surf = r === surfH ? 1.18 : 1.0;

        const cr = Math.min(255, (p[0] * shade * surf) | 0);
        const cg = Math.min(255, (p[1] * shade * surf) | 0);
        const cb = Math.min(255, (p[2] * shade * surf) | 0);
        const abgr = 0xFF000000 | (cb << 16) | (cg << 8) | cr;

        const syBase = H - 1 - r * PX;
        if (syBase < 0) continue;

        for (let py = 0; py < PX && syBase - py >= 0; py++) {
          const rowOff = (syBase - py) * W + sx;
          for (let px = 0; px < pxW; px++) {
            buf32[rowOff + px] = abgr;
          }
        }
      }
    }

    // Subtle sky gradient at top
    const hazeH = Math.floor(H * 0.12);
    for (let y = 0; y < hazeH; y++) {
      const f = (1 - y / hazeH) * 0.25;
      const rowOff = y * W;
      for (let x = 0; x < W; x++) {
        const v = buf32[rowOff + x];
        const or_ = v & 0xFF;
        const og = (v >> 8) & 0xFF;
        const ob = (v >> 16) & 0xFF;
        const nr = (or_ * (1 - f) + 8 * f) | 0;
        const ng = (og * (1 - f) + 8 * f) | 0;
        const nb = (ob * (1 - f) + 14 * f) | 0;
        buf32[rowOff + x] = 0xFF000000 | (nb << 16) | (ng << 8) | nr;
      }
    }

    ctx.putImageData(imageData, 0, 0);

    // Seismic ripple overlays
    for (const ev of seismicEvents) {
      if (ev.age < 25) {
        const alpha = 0.35 * (1 - ev.age / 25);
        const r = ev.age * 4 * PX;
        const cx = ev.col * PX;
        const cy = H - surface[Math.min(ev.col, cols - 1)] * PX;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,200,100,' + alpha + ')';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function updateUI() {
    epochLabel.textContent = Math.floor(time).toLocaleString() + ' Ma';
    let era = '';
    for (let i = ERAS.length - 1; i >= 0; i--) {
      if (time >= ERAS[i].start) { era = ERAS[i].name; break; }
    }
    eraName.textContent = era;
  }

  let lastFrame = 0;

  function tick(now) {
    requestAnimationFrame(tick);
    if (paused) return;

    const dt = lastFrame ? Math.min(now - lastFrame, 50) : 16;
    lastFrame = now;

    const dtMa = (dt / 1000) * TIME_RATE;
    time += dtMa;
    sedimentClock += dtMa;

    if (sedimentClock >= SEDIMENT_INTERVAL) {
      depositSediment();
      sedimentClock -= SEDIMENT_INTERVAL;
    }

    erodeWind();
    erodeWater();
    processSeismic();

    // Gentle settling
    for (let c = 1; c < cols - 1; c++) {
      const avg = (surface[c - 1] + surface[c] + surface[c + 1]) / 3;
      surface[c] += (avg - surface[c]) * 0.008;
    }

    render();
    updateUI();
  }

  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const col = Math.floor((e.clientX - rect.left) / PX);
    seismicEvents.push({ col: Math.max(0, Math.min(cols - 1, col)), age: 0 });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') init();
    if (e.key === ' ') {
      paused = !paused;
      if (!paused) lastFrame = 0;
      e.preventDefault();
    }
  });

  infoToggle.addEventListener('click', function () {
    infoPanel.classList.toggle('hidden');
  });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);
})();
