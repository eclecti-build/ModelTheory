(function () {
  'use strict';

  const canvas = document.getElementById('ocean');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H;
  let time = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let mouseDown = false;
  let lastInteraction = 0;
  let hintDismissed = false;

  const memories = [];
  const MAX_MEMORIES = 200;

  const SHORE_RATIO = 0.78;
  const WAVE_BANDS = 12;
  const FOAM_PARTICLES = [];
  const MAX_FOAM = 600;

  const MEMORY_COLORS = [
    [255, 180, 120],
    [120, 200, 255],
    [200, 160, 255],
    [255, 140, 160],
    [160, 255, 200],
    [255, 220, 140],
    [180, 180, 255],
    [255, 160, 200],
    [140, 220, 200],
    [220, 200, 160],
  ];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Wave physics ---

  function waveHeight(x, y, t) {
    const nx = x / W;
    const ny = y / H;
    let h = 0;

    h += Math.sin(nx * 3.0 + t * 0.4) * 0.3;
    h += Math.sin(nx * 7.0 - t * 0.6 + ny * 2.0) * 0.15;
    h += Math.sin(nx * 1.5 + t * 0.25 + ny * 5.0) * 0.2;
    h += Math.sin(ny * 4.0 + t * 0.35 + nx * 3.0) * 0.1;
    h += Math.sin((nx + ny) * 10.0 - t * 0.8) * 0.08;
    h += Math.sin(nx * 15.0 + t * 1.2) * 0.04;

    const shoreProximity = Math.max(0, (ny - SHORE_RATIO) / (1 - SHORE_RATIO));
    const shoreAmplify = 1 + shoreProximity * 2.5;
    h *= shoreAmplify;

    const breakingWave = Math.sin(nx * 2.0 + t * 0.3) * 0.5 + 0.5;
    if (shoreProximity > 0.1) {
      h += breakingWave * shoreProximity * 0.4 * Math.sin(t * 0.5 + nx * 4.0);
    }

    return h;
  }

  function tideLevel(t) {
    return Math.sin(t * 0.03) * 0.04 + Math.sin(t * 0.007) * 0.02;
  }

  // --- Shore gradient ---

  function drawOcean(t) {
    const deepColor = [10, 22, 40];
    const midColor = [15, 35, 60];
    const shallowColor = [25, 55, 80];
    const sandWet = [60, 55, 45];
    const sandDry = [90, 82, 68];

    const tide = tideLevel(t);
    const shoreY = (SHORE_RATIO + tide) * H;

    for (let y = 0; y < H; y += 3) {
      const ny = y / H;
      let r, g, b;

      if (y < shoreY) {
        const oceanDepth = ny / (SHORE_RATIO + tide);
        if (oceanDepth < 0.5) {
          const f = oceanDepth / 0.5;
          r = deepColor[0] + (midColor[0] - deepColor[0]) * f;
          g = deepColor[1] + (midColor[1] - deepColor[1]) * f;
          b = deepColor[2] + (midColor[2] - deepColor[2]) * f;
        } else {
          const f = (oceanDepth - 0.5) / 0.5;
          r = midColor[0] + (shallowColor[0] - midColor[0]) * f;
          g = midColor[1] + (shallowColor[1] - midColor[1]) * f;
          b = midColor[2] + (shallowColor[2] - midColor[2]) * f;
        }

        const wh = waveHeight(W / 2, y, t);
        const waveBright = Math.max(0, wh) * 15;
        r = Math.min(255, r + waveBright);
        g = Math.min(255, g + waveBright);
        b = Math.min(255, b + waveBright * 1.2);
      } else {
        const sandDepth = (y - shoreY) / (H - shoreY);
        const f = Math.min(1, sandDepth * 2);
        r = sandWet[0] + (sandDry[0] - sandWet[0]) * f;
        g = sandWet[1] + (sandDry[1] - sandWet[1]) * f;
        b = sandWet[2] + (sandDry[2] - sandWet[2]) * f;

        const wh = waveHeight(W / 2, y, t);
        if (sandDepth < 0.3 && wh > 0.2) {
          const wash = Math.min(1, (wh - 0.2) * 3) * (1 - sandDepth / 0.3);
          r = r + (shallowColor[0] - r) * wash * 0.5;
          g = g + (shallowColor[1] - g) * wash * 0.5;
          b = b + (shallowColor[2] - b) * wash * 0.5;
        }
      }

      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(0, y, W, 4);
    }
  }

  // --- Wave lines ---

  function drawWaveLines(t) {
    const tide = tideLevel(t);
    const shoreY = (SHORE_RATIO + tide) * H;

    ctx.lineWidth = 1;

    for (let band = 0; band < WAVE_BANDS; band++) {
      const bandY = (band / WAVE_BANDS) * shoreY;
      const bandNy = bandY / H;

      const wh = waveHeight(W * 0.5, bandY, t);
      const brightness = Math.max(0, wh) * 0.6;
      if (brightness < 0.05) continue;

      const alpha = brightness * (0.15 + bandNy * 0.3);
      ctx.strokeStyle = `rgba(140, 180, 220, ${Math.min(1, alpha)})`;

      ctx.beginPath();
      for (let x = 0; x < W; x += 4) {
        const localWh = waveHeight(x, bandY, t);
        const yOff = localWh * 8;
        if (x === 0) {
          ctx.moveTo(x, bandY + yOff);
        } else {
          ctx.lineTo(x, bandY + yOff);
        }
      }
      ctx.stroke();
    }

    const foamBands = 5;
    for (let fb = 0; fb < foamBands; fb++) {
      const baseY = shoreY - 20 + fb * 8;
      const wh = waveHeight(W * 0.5, baseY, t);

      if (wh < 0.15) continue;

      const foamAlpha = Math.min(0.7, (wh - 0.15) * 2);
      ctx.strokeStyle = `rgba(200, 220, 235, ${foamAlpha})`;
      ctx.lineWidth = 1.5 - fb * 0.2;

      ctx.beginPath();
      for (let x = 0; x < W; x += 3) {
        const localWh = waveHeight(x, baseY, t);
        const yOff = localWh * 12;
        const foam = Math.sin(x * 0.05 + t * 2 + fb) * 2;
        if (x === 0) {
          ctx.moveTo(x, baseY + yOff + foam);
        } else {
          ctx.lineTo(x, baseY + yOff + foam);
        }
      }
      ctx.stroke();
    }
  }

  // --- Foam particles ---

  function spawnFoam(t) {
    if (FOAM_PARTICLES.length >= MAX_FOAM) return;

    const tide = tideLevel(t);
    const shoreY = (SHORE_RATIO + tide) * H;

    if (Math.random() < 0.3) {
      FOAM_PARTICLES.push({
        x: Math.random() * W,
        y: shoreY - 30 + Math.random() * 60,
        vx: (Math.random() - 0.5) * 0.5,
        vy: Math.random() * 0.3,
        life: 1,
        decay: 0.003 + Math.random() * 0.005,
        size: 1 + Math.random() * 2,
      });
    }
  }

  function updateFoam(dt) {
    for (let i = FOAM_PARTICLES.length - 1; i >= 0; i--) {
      const p = FOAM_PARTICLES[i];
      const wh = waveHeight(p.x, p.y, time);
      p.x += p.vx + wh * 2;
      p.y += p.vy + wh * 0.5;
      p.life -= p.decay;
      if (p.life <= 0 || p.x < -10 || p.x > W + 10 || p.y > H + 10) {
        FOAM_PARTICLES.splice(i, 1);
      }
    }
  }

  function drawFoam() {
    for (const p of FOAM_PARTICLES) {
      const alpha = p.life * 0.6;
      ctx.fillStyle = `rgba(220, 235, 245, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Light caustics on water surface ---

  function drawCaustics(t) {
    ctx.globalCompositeOperation = 'screen';

    const cellSize = 60;
    const cols = Math.ceil(W / cellSize) + 1;
    const rows = Math.ceil(H * SHORE_RATIO / cellSize) + 1;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cx = col * cellSize + Math.sin(t * 0.3 + row * 0.7) * 10;
        const cy = row * cellSize + Math.cos(t * 0.25 + col * 0.5) * 8;

        const wh = waveHeight(cx, cy, t);
        const intensity = Math.max(0, wh) * 0.08;

        if (intensity < 0.01) continue;

        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, cellSize * 0.4);
        gradient.addColorStop(0, `rgba(80, 140, 200, ${intensity})`);
        gradient.addColorStop(1, 'rgba(80, 140, 200, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(cx - cellSize * 0.5, cy - cellSize * 0.5, cellSize, cellSize);
      }
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  // --- Moon / sky reflection ---

  function drawMoonReflection(t) {
    const moonX = W * 0.7 + Math.sin(t * 0.01) * 30;
    const moonY = H * 0.08;

    ctx.globalCompositeOperation = 'screen';

    const moonGrad = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 40);
    moonGrad.addColorStop(0, 'rgba(200, 210, 230, 0.3)');
    moonGrad.addColorStop(0.5, 'rgba(150, 170, 200, 0.1)');
    moonGrad.addColorStop(1, 'rgba(100, 130, 170, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 40, 0, Math.PI * 2);
    ctx.fill();

    const reflEnd = H * SHORE_RATIO;
    for (let y = moonY + 40; y < reflEnd; y += 6) {
      const f = (y - moonY) / (reflEnd - moonY);
      const wobble = Math.sin(y * 0.03 + t * 0.5) * (10 + f * 30);
      const alpha = 0.08 * (1 - f * f);
      const width = 2 + f * 15;

      ctx.fillStyle = `rgba(180, 200, 220, ${alpha})`;
      ctx.fillRect(moonX + wobble - width / 2, y, width, 3);
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  // --- Memory stones ---

  function createMemory(x, y) {
    if (memories.length >= MAX_MEMORIES) {
      memories.shift();
    }

    const color = MEMORY_COLORS[Math.floor(Math.random() * MEMORY_COLORS.length)];
    const tide = tideLevel(time);
    const shoreY = (SHORE_RATIO + tide) * H;
    const inWater = y < shoreY;

    memories.push({
      x: x,
      y: y,
      originX: x,
      originY: y,
      vx: 0,
      vy: inWater ? 0.3 : 0,
      color: color,
      size: 3 + Math.random() * 4,
      glow: 1.0,
      glowDecay: 0.001 + Math.random() * 0.002,
      buried: 0,
      age: 0,
      settled: false,
      angle: Math.random() * Math.PI * 2,
      angularVel: (Math.random() - 0.5) * 0.02,
      shape: Math.random() < 0.5 ? 'round' : 'oblong',
      aspectRatio: 0.6 + Math.random() * 0.4,
    });
  }

  function updateMemories(dt) {
    const tide = tideLevel(time);
    const shoreY = (SHORE_RATIO + tide) * H;

    for (let i = memories.length - 1; i >= 0; i--) {
      const m = memories[i];
      m.age += dt;

      const wh = waveHeight(m.x, m.y, time);

      if (!m.settled) {
        m.vx += wh * 0.3;
        m.vy += 0.02;

        if (m.y > shoreY - 10) {
          m.vy *= 0.85;
          m.vx *= 0.92;

          if (wh > 0.2) {
            m.vx += (Math.random() - 0.5) * wh * 2;
            m.vy -= wh * 0.5;
          }

          if (Math.abs(m.vx) < 0.05 && Math.abs(m.vy) < 0.05 && m.y > shoreY) {
            m.settled = true;
          }
        }

        m.x += m.vx;
        m.y += m.vy;
        m.angle += m.angularVel;
      } else {
        if (wh > 0.35 && m.y < shoreY + 30) {
          m.settled = false;
          m.vx = wh * (Math.random() - 0.3) * 3;
          m.vy = -wh * 1.5;
        }

        m.buried = Math.min(1, m.buried + 0.0002);

        if (wh > 0.4 && Math.random() < 0.01) {
          m.buried = Math.max(0, m.buried - 0.2);
        }
      }

      m.glow = Math.max(0.1, m.glow - m.glowDecay);

      m.x = Math.max(-20, Math.min(W + 20, m.x));
      m.y = Math.max(0, Math.min(H + 20, m.y));
    }
  }

  function drawMemories() {
    for (const m of memories) {
      if (m.buried > 0.9) continue;

      const visibleSize = m.size * (1 - m.buried * 0.7);
      const alpha = (1 - m.buried * 0.8) * Math.min(1, m.age * 2);

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);

      if (m.glow > 0.15) {
        const glowRadius = visibleSize * (2 + m.glow * 3);
        const glowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRadius);
        glowGrad.addColorStop(0, `rgba(${m.color[0]}, ${m.color[1]}, ${m.color[2]}, ${m.glow * 0.4 * alpha})`);
        glowGrad.addColorStop(1, `rgba(${m.color[0]}, ${m.color[1]}, ${m.color[2]}, 0)`);
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(${m.color[0]}, ${m.color[1]}, ${m.color[2]}, ${alpha * 0.9})`;
      ctx.beginPath();
      if (m.shape === 'round') {
        ctx.arc(0, 0, visibleSize, 0, Math.PI * 2);
      } else {
        ctx.ellipse(0, 0, visibleSize, visibleSize * m.aspectRatio, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.3 * m.glow})`;
      ctx.beginPath();
      ctx.arc(-visibleSize * 0.3, -visibleSize * 0.3, visibleSize * 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // --- Ambient audio ---

  let audioCtx = null;
  let audioStarted = false;

  function initAudio() {
    if (audioStarted) return;
    audioStarted = true;

    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      return;
    }

    createWaveSound();
  }

  function createWaveSound() {
    if (!audioCtx) return;

    const bufferSize = audioCtx.sampleRate * 4;
    const buffer = audioCtx.createBuffer(2, bufferSize, audioCtx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / audioCtx.sampleRate;

        let sample = 0;
        sample += Math.sin(t * 0.5 * Math.PI * 2) * 0.1;
        sample += Math.sin(t * 0.23 * Math.PI * 2) * 0.08;
        sample += Math.sin(t * 1.1 * Math.PI * 2 + ch * 0.5) * 0.03;
        sample += (Math.random() * 2 - 1) * 0.04;

        const envelope = Math.sin(t / 4 * Math.PI);
        sample *= envelope * envelope;

        data[i] = sample;
      }
    }

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;

    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.15, audioCtx.currentTime + 3);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    source.start();

    createSecondLayer();
  }

  function createSecondLayer() {
    if (!audioCtx) return;

    const bufferSize = audioCtx.sampleRate * 6;
    const buffer = audioCtx.createBuffer(2, bufferSize, audioCtx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / audioCtx.sampleRate;

        let sample = 0;
        sample += Math.sin(t * 0.15 * Math.PI * 2 + ch * 1.2) * 0.06;
        sample += Math.sin(t * 0.37 * Math.PI * 2) * 0.04;

        const burst = Math.pow(Math.max(0, Math.sin(t * 0.25 * Math.PI * 2)), 8);
        sample += (Math.random() * 2 - 1) * burst * 0.15;

        const envelope = 0.5 + 0.5 * Math.sin(t / 6 * Math.PI);
        data[i] = sample * envelope;
      }
    }

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;

    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.08, audioCtx.currentTime + 5);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    source.start(audioCtx.currentTime + 1);
  }

  // --- Stars ---

  const stars = [];
  function initStars() {
    const count = Math.floor(W * H * SHORE_RATIO * 0.00015);
    stars.length = 0;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H * SHORE_RATIO * 0.4,
        size: 0.5 + Math.random() * 1.5,
        twinkleSpeed: 0.5 + Math.random() * 2,
        twinkleOffset: Math.random() * Math.PI * 2,
        brightness: 0.3 + Math.random() * 0.7,
      });
    }
  }

  function drawStars(t) {
    for (const s of stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.twinkleOffset);
      const alpha = s.brightness * twinkle * 0.5;
      ctx.fillStyle = `rgba(200, 210, 230, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Interaction ---

  function onPointerDown(e) {
    e.preventDefault();
    mouseDown = true;
    lastInteraction = time;

    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }

    initAudio();

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX || 0) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY || 0) - rect.top;
    createMemory(x, y);
  }

  function onPointerMove(e) {
    if (!mouseDown) return;
    e.preventDefault();

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX || 0) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY || 0) - rect.top;

    if (Math.random() < 0.3) {
      createMemory(
        x + (Math.random() - 0.5) * 20,
        y + (Math.random() - 0.5) * 20
      );
    }
  }

  function onPointerUp() {
    mouseDown = false;
  }

  canvas.addEventListener('mousedown', onPointerDown);
  canvas.addEventListener('mousemove', onPointerMove);
  canvas.addEventListener('mouseup', onPointerUp);
  canvas.addEventListener('mouseleave', onPointerUp);
  canvas.addEventListener('touchstart', onPointerDown, { passive: false });
  canvas.addEventListener('touchmove', onPointerMove, { passive: false });
  canvas.addEventListener('touchend', onPointerUp);

  // --- Main loop ---

  let lastTime = performance.now();

  initStars();

  window.addEventListener('resize', () => {
    resize();
    initStars();
  });

  function frame(now) {
    const dt = Math.min(50, now - lastTime) / 1000;
    lastTime = now;
    time += dt;

    ctx.clearRect(0, 0, W, H);

    drawOcean(time);
    drawStars(time);
    drawMoonReflection(time);
    drawCaustics(time);
    drawWaveLines(time);

    spawnFoam(time);
    updateFoam(dt);
    drawFoam();

    updateMemories(dt);
    drawMemories();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
