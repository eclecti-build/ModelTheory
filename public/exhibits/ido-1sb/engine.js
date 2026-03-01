(function () {
  'use strict';

  const canvas = document.getElementById('main');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H;
  let time = 0;
  let stones = [];
  let foam = [];
  let sedimentData = null; // Float32Array, one value per column
  let traceData = null;    // Float32Array, stores color deposit intensity per column
  let hasClicked = false;

  // Tide parameters
  const TIDE_PERIOD = 45;        // seconds for one full tide cycle
  const TIDE_AMPLITUDE = 0.18;   // fraction of screen height
  const TIDE_BASE = 0.55;        // baseline shoreline position (fraction from top)
  const WAVE_COUNT = 5;          // number of harmonic waves
  const SEDIMENT_DECAY = 0.9992;
  const TRACE_DECAY = 0.9997;
  const FOAM_LIFE = 2.5;         // seconds

  // Color palette
  const DEEP_WATER = [18, 24, 58];
  const SHALLOW_WATER = [40, 70, 110];
  const FOAM_COLOR = [200, 220, 235];
  const SAND_DRY = [60, 55, 50];
  const SAND_WET = [35, 38, 45];
  const TRACE_COLORS = [
    [90, 60, 80],
    [60, 90, 100],
    [100, 85, 55],
    [70, 100, 75],
    [95, 65, 65],
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Reinitialize column data
    const newSediment = new Float32Array(W);
    const newTrace = new Float32Array(W * 3); // r, g, b per column
    if (sedimentData) {
      const copyLen = Math.min(sedimentData.length, W);
      newSediment.set(sedimentData.subarray(0, copyLen));
    }
    if (traceData) {
      const copyLen = Math.min(traceData.length, W * 3);
      newTrace.set(traceData.subarray(0, copyLen));
    }
    sedimentData = newSediment;
    traceData = newTrace;
  }

  function getTideLevel(t) {
    // Composite tide: primary cycle plus slower secondary
    const primary = Math.sin(t * 2 * Math.PI / TIDE_PERIOD);
    const secondary = 0.3 * Math.sin(t * 2 * Math.PI / (TIDE_PERIOD * 3.7));
    return TIDE_BASE + TIDE_AMPLITUDE * (primary + secondary) / 1.3;
  }

  function getWaveY(x, t, tideY) {
    let y = 0;
    for (let i = 0; i < WAVE_COUNT; i++) {
      const freq = 0.008 + i * 0.004;
      const amp = (8 - i * 1.2) * (1 + 0.3 * Math.sin(t * 0.5 + i));
      const phase = t * (0.8 + i * 0.3) + i * 1.7;
      y += amp * Math.sin(x * freq + phase);
    }
    // Smaller ripples
    y += 2 * Math.sin(x * 0.03 + t * 2.1) * Math.sin(t * 0.7);
    return tideY * H + y;
  }

  function stoneInfluence(x, waveY) {
    let offset = 0;
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      const dx = x - s.x;
      const dist = Math.abs(dx);
      if (dist < s.radius * 3) {
        // Waves deflect around stones
        const factor = Math.exp(-dist * dist / (s.radius * s.radius * 2));
        offset -= s.radius * 0.5 * factor;
        // Create ripple effect behind stones
        if (waveY > s.y - s.radius) {
          offset += 3 * Math.sin(dist * 0.2 + time * 3) * factor;
        }
      }
    }
    return offset;
  }

  function spawnFoam(x, y, vx, vy) {
    if (foam.length > 600) return;
    foam.push({
      x, y, vx, vy,
      life: FOAM_LIFE,
      maxLife: FOAM_LIFE,
      size: 1 + Math.random() * 2.5,
    });
  }

  function updateFoam(dt) {
    for (let i = foam.length - 1; i >= 0; i--) {
      const f = foam[i];
      f.life -= dt;
      if (f.life <= 0) {
        foam.splice(i, 1);
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 8 * dt; // gentle gravity
      f.vx *= 0.98;
    }
  }

  function updateSediment(dt, tideY) {
    for (let x = 0; x < W; x++) {
      const wY = getWaveY(x, time, tideY) + stoneInfluence(x, getWaveY(x, time, tideY));
      const shoreY = tideY * H;

      // Water deposits sediment at the wave edge
      const distFromWave = Math.abs(x / W * H - wY) / H;
      if (distFromWave < 0.02) {
        sedimentData[x] += 0.015 * dt * 60;
        // Deposit color traces
        const colorIdx = Math.floor(time * 0.1) % TRACE_COLORS.length;
        const c = TRACE_COLORS[colorIdx];
        const strength = 0.008 * dt * 60;
        traceData[x * 3] += c[0] * strength;
        traceData[x * 3 + 1] += c[1] * strength;
        traceData[x * 3 + 2] += c[2] * strength;
      }

      // Decay
      sedimentData[x] *= SEDIMENT_DECAY;
      traceData[x * 3] *= TRACE_DECAY;
      traceData[x * 3 + 1] *= TRACE_DECAY;
      traceData[x * 3 + 2] *= TRACE_DECAY;

      // Clamp
      sedimentData[x] = Math.min(sedimentData[x], 1);
    }
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(c1, c2, t) {
    return [
      lerp(c1[0], c2[0], t),
      lerp(c1[1], c2[1], t),
      lerp(c1[2], c2[2], t),
    ];
  }

  function drawWater(tideY) {
    const shorePixelY = tideY * H;

    // Draw water column by column for wave shape
    for (let x = 0; x < W; x += 2) {
      const wY = getWaveY(x, time, tideY) + stoneInfluence(x, getWaveY(x, time, tideY));

      // Water gradient from deep to shallow
      const depthFactor = Math.max(0, Math.min(1, (wY - 0) / (shorePixelY)));
      const waterColor = lerpColor(DEEP_WATER, SHALLOW_WATER, depthFactor);

      // Subtle shimmer
      const shimmer = 5 * Math.sin(x * 0.05 + time * 1.5) * Math.sin(time * 0.8 + x * 0.02);

      ctx.fillStyle = `rgb(${waterColor[0] + shimmer | 0}, ${waterColor[1] + shimmer | 0}, ${waterColor[2] + shimmer * 0.5 | 0})`;
      ctx.fillRect(x, 0, 2, wY);

      // Foam at wave edge
      const foamZone = 6;
      if (Math.random() < 0.03) {
        spawnFoam(
          x + Math.random() * 2,
          wY - Math.random() * foamZone,
          (Math.random() - 0.5) * 10,
          -Math.random() * 15
        );
      }
    }
  }

  function drawLand(tideY) {
    const shorePixelY = tideY * H;

    for (let x = 0; x < W; x += 2) {
      const wY = getWaveY(x, time, tideY) + stoneInfluence(x, getWaveY(x, time, tideY));
      const startY = wY;

      // Wet/dry gradient
      const wetness = Math.max(0, 1 - (startY - shorePixelY + 30) / 80);
      const sandBase = lerpColor(SAND_DRY, SAND_WET, wetness);

      // Add sediment/trace coloring
      const sed = Math.min(sedimentData[x], 1);
      const tr = traceData[x * 3];
      const tg = traceData[x * 3 + 1];
      const tb = traceData[x * 3 + 2];
      const traceTotal = Math.min((tr + tg + tb) / 300, 0.6);

      let finalR = sandBase[0] + sed * 15 + tr * 0.05;
      let finalG = sandBase[1] + sed * 10 + tg * 0.05;
      let finalB = sandBase[2] + sed * 8 + tb * 0.05;

      // Subtle grain texture
      const grain = (Math.random() - 0.5) * 4;
      finalR += grain;
      finalG += grain;
      finalB += grain;

      ctx.fillStyle = `rgb(${finalR | 0}, ${finalG | 0}, ${finalB | 0})`;
      ctx.fillRect(x, startY, 2, H - startY);
    }
  }

  function drawStones() {
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      const tideY = getTideLevel(time);
      const wY = getWaveY(s.x, time, tideY);
      const submerged = wY > s.y - s.radius * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.radius, s.radius * 0.7, 0, 0, Math.PI * 2);

      if (submerged) {
        // Underwater shimmer
        const shimmer = 8 * Math.sin(time * 2 + s.x * 0.1);
        ctx.fillStyle = `rgba(${50 + shimmer | 0}, ${55 + shimmer | 0}, ${65 + shimmer | 0}, 0.85)`;
      } else {
        ctx.fillStyle = `rgb(${s.color[0]}, ${s.color[1]}, ${s.color[2]})`;
      }
      ctx.fill();

      // Highlight
      ctx.beginPath();
      ctx.ellipse(s.x - s.radius * 0.2, s.y - s.radius * 0.15, s.radius * 0.3, s.radius * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(180, 190, 200, 0.15)';
      ctx.fill();

      // Shadow beneath
      if (!submerged) {
        ctx.beginPath();
        ctx.ellipse(s.x + 2, s.y + s.radius * 0.6, s.radius * 0.9, s.radius * 0.2, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        ctx.fill();
      }

      // Erosion: stones shrink slowly
      s.radius *= 0.99998;
      if (s.radius < 3) {
        stones.splice(i, 1);
        i--;
      }

      ctx.restore();
    }
  }

  function drawFoam() {
    for (let i = 0; i < foam.length; i++) {
      const f = foam[i];
      const alpha = (f.life / f.maxLife) * 0.6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size * (f.life / f.maxLife), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${FOAM_COLOR[0]}, ${FOAM_COLOR[1]}, ${FOAM_COLOR[2]}, ${alpha})`;
      ctx.fill();
    }
  }

  function drawMoonReflection(tideY) {
    // Faint moon glow in the water
    const moonX = W * 0.72;
    const moonBaseY = tideY * H * 0.3;

    // Moon disk
    ctx.beginPath();
    ctx.arc(moonX, moonBaseY, 18, 0, Math.PI * 2);
    const moonGrad = ctx.createRadialGradient(moonX, moonBaseY, 0, moonX, moonBaseY, 25);
    moonGrad.addColorStop(0, 'rgba(200, 210, 230, 0.25)');
    moonGrad.addColorStop(1, 'rgba(200, 210, 230, 0)');
    ctx.fillStyle = moonGrad;
    ctx.fill();

    // Reflection column on water
    const reflLength = tideY * H - moonBaseY;
    for (let dy = 30; dy < reflLength; dy += 4) {
      const wobble = 6 * Math.sin(dy * 0.05 + time * 1.5);
      const alpha = 0.06 * (1 - dy / reflLength);
      ctx.fillStyle = `rgba(200, 215, 235, ${alpha})`;
      ctx.fillRect(moonX + wobble - 2, moonBaseY + dy, 4, 3);
    }
  }

  function drawTimeIndicator() {
    // Subtle tide indicator in bottom-right
    const cx = W - 30;
    const cy = H - 30;
    const r = 12;
    const tidePhase = (time % TIDE_PERIOD) / TIDE_PERIOD * Math.PI * 2;

    ctx.save();
    ctx.globalAlpha = 0.2;

    // Circle outline
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(180, 200, 220, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Fill level showing tide
    const fillH = r * 2 * (0.5 + 0.5 * Math.sin(tidePhase));
    ctx.beginPath();
    ctx.rect(cx - r, cy + r - fillH, r * 2, fillH);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(80, 120, 170, 0.6)';
    ctx.fill();

    ctx.restore();
  }

  function draw(dt) {
    // Clear
    ctx.fillStyle = '#1a1c2e';
    ctx.fillRect(0, 0, W, H);

    const tideY = getTideLevel(time);

    drawMoonReflection(tideY);
    drawWater(tideY);
    drawLand(tideY);
    drawStones();
    drawFoam();
    drawTimeIndicator();

    updateSediment(dt, tideY);
    updateFoam(dt);
  }

  // Interaction
  function addStone(px, py) {
    if (!hasClicked) {
      hasClicked = true;
      hint.classList.add('hidden');
    }
    stones.push({
      x: px,
      y: py,
      radius: 8 + Math.random() * 14,
      color: [
        45 + Math.random() * 30 | 0,
        45 + Math.random() * 25 | 0,
        50 + Math.random() * 20 | 0,
      ],
    });
  }

  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    addStone(x, y);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < e.touches.length; i++) {
      const x = e.touches[i].clientX - rect.left;
      const y = e.touches[i].clientY - rect.top;
      addStone(x, y);
    }
  }, { passive: false });

  // Main loop
  let lastTime = 0;

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    time += dt;

    draw(dt);
    requestAnimationFrame(loop);
  }

  // Init
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);

  // Hide hint after 8 seconds even without click
  setTimeout(function () {
    if (!hasClicked) {
      hint.classList.add('hidden');
    }
  }, 8000);
})();
