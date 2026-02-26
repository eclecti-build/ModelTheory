(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H, dpr;
  let forms = [];
  let mouse = { x: -9999, y: -9999, down: false, active: false };
  let time = 0;
  let hintTimer = null;

  const PALETTE = [
    '#c4a882', '#9b8b73', '#7a6e5d', '#5e5449', '#d4c4a8',
    '#a89070', '#887460', '#6b5c4e', '#e0d0b0', '#b8a488',
    '#948068', '#786454', '#c0b090', '#a09078', '#806850',
  ];

  const FORM_COUNT_BASE = 180;
  const INFLUENCE_RADIUS = 120;
  const DECAY_RATE = 0.00015;
  const ERODE_STRENGTH = 0.008;
  const RESTORE_STRENGTH = 0.004;
  const GRAIN_INTENSITY = 18;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pickColor() {
    return PALETTE[Math.floor(Math.random() * PALETTE.length)];
  }

  function hexToRgb(hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return { r, g, b };
  }

  function rgbString(r, g, b, a) {
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`;
  }

  function createForm(x, y) {
    const type = Math.random();
    let shape;
    if (type < 0.35) shape = 'circle';
    else if (type < 0.65) shape = 'rect';
    else if (type < 0.85) shape = 'triangle';
    else shape = 'line';

    const size = rand(8, 50);
    const color = pickColor();
    const rgb = hexToRgb(color);

    return {
      x: x !== undefined ? x : rand(0, W),
      y: y !== undefined ? y : rand(0, H),
      size,
      shape,
      color,
      rgb,
      coherence: rand(0.85, 1.0),
      rotation: rand(0, Math.PI * 2),
      rotationSpeed: rand(-0.002, 0.002),
      fragments: createFragments(shape, size),
      noisePhase: rand(0, 100),
      opacity: rand(0.5, 0.9),
      thickness: rand(1, 3),
      born: time,
    };
  }

  function createFragments(shape, size) {
    const count = Math.floor(rand(5, 20));
    const frags = [];
    for (let i = 0; i < count; i++) {
      frags.push({
        offsetX: rand(-size * 0.6, size * 0.6),
        offsetY: rand(-size * 0.6, size * 0.6),
        driftX: rand(-0.5, 0.5),
        driftY: rand(-0.5, 0.5),
        size: rand(1, 4),
        delay: rand(0.2, 0.7),
        active: false,
      });
    }
    return frags;
  }

  function init() {
    resize();
    forms = [];
    const count = Math.floor(FORM_COUNT_BASE * (W * H) / (1920 * 1080));
    const clamped = Math.max(80, Math.min(count, 350));
    for (let i = 0; i < clamped; i++) {
      forms.push(createForm());
    }

    hintTimer = setTimeout(() => {
      hint.classList.add('hidden');
    }, 5000);
  }

  function noise2d(x, y) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }

  function drawForm(f) {
    const c = f.coherence;
    if (c <= 0) return;

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rotation);

    const jitterAmount = (1 - c) * 8;
    const jx = (noise2d(f.noisePhase + time * 0.01, 0) - 0.5) * jitterAmount;
    const jy = (noise2d(0, f.noisePhase + time * 0.01) - 0.5) * jitterAmount;
    ctx.translate(jx, jy);

    const noiseR = f.rgb.r + (noise2d(time * 0.005 + f.noisePhase, f.x) - 0.5) * (1 - c) * 100;
    const noiseG = f.rgb.g + (noise2d(f.y, time * 0.005 + f.noisePhase) - 0.5) * (1 - c) * 100;
    const noiseB = f.rgb.b + (noise2d(f.noisePhase, time * 0.005 + f.x) - 0.5) * (1 - c) * 100;

    const alpha = f.opacity * c;
    const col = rgbString(
      Math.max(0, Math.min(255, noiseR)),
      Math.max(0, Math.min(255, noiseG)),
      Math.max(0, Math.min(255, noiseB)),
      alpha
    );

    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = f.thickness * c;

    const sizeScale = c * 0.7 + 0.3;
    const s = f.size * sizeScale;

    if (c > 0.15) {
      drawShape(f.shape, s, c);
    }

    drawFragments(f, c);

    ctx.restore();
  }

  function drawShape(shape, s, c) {
    const breakCount = Math.floor((1 - c) * 6);

    if (shape === 'circle') {
      if (c > 0.5) {
        ctx.beginPath();
        ctx.arc(0, 0, s / 2, 0, Math.PI * 2 * c);
        ctx.stroke();
      } else {
        const segments = Math.max(2, Math.floor(8 * c));
        const gap = Math.PI * 2 / segments;
        for (let i = 0; i < segments; i++) {
          if (i < breakCount) continue;
          ctx.beginPath();
          ctx.arc(0, 0, s / 2, i * gap, i * gap + gap * 0.7);
          ctx.stroke();
        }
      }
    } else if (shape === 'rect') {
      const hs = s / 2;
      if (c > 0.6) {
        ctx.strokeRect(-hs, -hs, s, s);
      } else {
        const sides = [
          [[-hs, -hs], [hs, -hs]],
          [[hs, -hs], [hs, hs]],
          [[hs, hs], [-hs, hs]],
          [[-hs, hs], [-hs, -hs]],
        ];
        sides.forEach((side, i) => {
          if (i < breakCount) return;
          ctx.beginPath();
          ctx.moveTo(side[0][0], side[0][1]);
          ctx.lineTo(side[1][0], side[1][1]);
          ctx.stroke();
        });
      }
    } else if (shape === 'triangle') {
      const r = s / 2;
      const pts = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      if (c > 0.6) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        pts.slice(1).forEach(p => ctx.lineTo(p[0], p[1]));
        ctx.closePath();
        ctx.stroke();
      } else {
        for (let i = 0; i < 3; i++) {
          if (i < breakCount) continue;
          const next = (i + 1) % 3;
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo(pts[next][0], pts[next][1]);
          ctx.stroke();
        }
      }
    } else if (shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(-s / 2, 0);
      ctx.lineTo(s / 2, 0);
      ctx.stroke();
    }
  }

  function drawFragments(f, c) {
    const dissolution = 1 - c;
    if (dissolution < 0.1) return;

    f.fragments.forEach(frag => {
      if (dissolution < frag.delay) return;
      frag.active = true;

      const fragProgress = (dissolution - frag.delay) / (1 - frag.delay);
      const drift = fragProgress * 15;

      const fx = frag.offsetX + frag.driftX * drift;
      const fy = frag.offsetY + frag.driftY * drift;
      const fragAlpha = f.opacity * (1 - fragProgress * 0.8) * 0.6;

      if (fragAlpha <= 0.01) return;

      const gr = f.rgb.r + (Math.random() - 0.5) * GRAIN_INTENSITY;
      const gg = f.rgb.g + (Math.random() - 0.5) * GRAIN_INTENSITY;
      const gb = f.rgb.b + (Math.random() - 0.5) * GRAIN_INTENSITY;

      ctx.fillStyle = rgbString(
        Math.max(0, Math.min(255, gr)),
        Math.max(0, Math.min(255, gg)),
        Math.max(0, Math.min(255, gb)),
        fragAlpha
      );
      ctx.fillRect(fx - frag.size / 2, fy - frag.size / 2, frag.size, frag.size);
    });
  }

  function drawGrain() {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const grainAmount = 6;

    for (let i = 0; i < data.length; i += 16) {
      const noise = (Math.random() - 0.5) * grainAmount;
      data[i] = Math.max(0, Math.min(255, data[i] + noise));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function update() {
    time++;

    forms.forEach(f => {
      f.rotation += f.rotationSpeed * f.coherence;
      f.coherence -= DECAY_RATE;

      if (mouse.active) {
        const dx = f.x - mouse.x;
        const dy = f.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < INFLUENCE_RADIUS) {
          const influence = 1 - dist / INFLUENCE_RADIUS;
          const eased = influence * influence;

          if (mouse.down) {
            f.coherence += RESTORE_STRENGTH * eased;
          } else {
            f.coherence -= ERODE_STRENGTH * eased;
          }
        }
      }

      f.coherence = Math.max(0, Math.min(1, f.coherence));
    });

    const living = forms.filter(f => f.coherence > 0);
    const dead = forms.length - living.length;

    if (dead > 0 && Math.random() < 0.002 * dead) {
      const newForm = createForm();
      newForm.coherence = 0.01;
      living.push(newForm);
    }

    forms = living;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = '#1a1714';
    ctx.fillRect(0, 0, W, H);

    forms.sort((a, b) => a.coherence - b.coherence);

    forms.forEach(drawForm);

    if (time % 3 === 0) {
      drawGrain();
    }
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
  }

  function onPointerDown(e) {
    mouse.down = true;
    onPointerMove(e);

    if (hint && !hint.classList.contains('hidden')) {
      hint.classList.add('hidden');
    }
  }

  function onPointerUp() {
    mouse.down = false;
  }

  function onPointerLeave() {
    mouse.active = false;
    mouse.down = false;
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('resize', () => {
    resize();
  });

  init();
  loop();
})();
