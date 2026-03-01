(function () {
  'use strict';

  const oceanCanvas = document.getElementById('ocean');
  const textCanvas = document.getElementById('text-layer');
  const oceanCtx = oceanCanvas.getContext('2d');
  const textCtx = textCanvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let time = 0;
  let interacted = false;

  // Fragments: small phrases that the tide carries
  const fragments = [
    'the shape of it',
    'before the rain',
    'almost remembered',
    'a door left open',
    'the sound of leaving',
    'salt on the windowsill',
    'what the light did',
    'still warm',
    'the name escapes',
    'three steps down',
    'between the hours',
    'where it was kept',
    'the weight of keys',
    'unfinished letters',
    'a held breath',
    'the color of four am',
    'what was promised',
    'the last one standing',
    'dust in the hall',
    'that particular silence',
    'the chair by the window',
    'half a conversation',
    'someone was singing',
    'the glass was blue',
    'it looked like home',
    'a fold in the map',
    'the wrong platform',
    'already gone',
    'the gap between',
    'smaller than expected',
    'where the wall was',
    'an old frequency',
    'the latch clicks',
    'ink on the thumb',
    'one degree warmer',
    'the creek behind',
    'your handwriting',
  ];

  // Ripples from user interaction
  const ripples = [];
  // Text traces left by the tide
  const traces = [];
  // Wave particles for the ocean surface
  const waveRows = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    oceanCanvas.width = W * dpr;
    oceanCanvas.height = H * dpr;
    textCanvas.width = W * dpr;
    textCanvas.height = H * dpr;
    oceanCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    textCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildWaveRows();
  }

  function buildWaveRows() {
    waveRows.length = 0;
    const rowCount = Math.floor(H / 3);
    for (let i = 0; i < rowCount; i++) {
      waveRows.push({
        y: (i / rowCount) * H,
        speed: 0.3 + Math.random() * 0.4,
        amplitude: 1.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        freq: 0.003 + Math.random() * 0.004,
      });
    }
  }

  // Shore line position oscillates with the tide
  function tideLevel(t) {
    const slow = Math.sin(t * 0.00008) * 0.12;
    const mid = Math.sin(t * 0.0003) * 0.06;
    const fast = Math.sin(t * 0.0012) * 0.02;
    return 0.45 + slow + mid + fast;
  }

  // Wave height at a given x, for a given row
  function waveDisplacement(row, x, t) {
    let d = Math.sin(x * row.freq + t * 0.001 * row.speed + row.phase) * row.amplitude;
    // Add ripple contributions
    for (let r = 0; r < ripples.length; r++) {
      const rp = ripples[r];
      const dx = x - rp.x;
      const dy = row.y - rp.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxR = rp.radius;
      if (dist < maxR) {
        const wave = Math.sin(dist * 0.08 - t * 0.004) * rp.strength;
        const falloff = 1 - dist / maxR;
        d += wave * falloff * falloff;
      }
    }
    return d;
  }

  // Color mixing based on depth
  function oceanColor(normalizedY, waveVal) {
    // Deep: dark blue-black. Shallow/shore: lighter blue-green with foam.
    const depth = normalizedY;
    const r = Math.floor(8 + depth * 15 + waveVal * 2);
    const g = Math.floor(14 + depth * 40 + waveVal * 4);
    const b = Math.floor(30 + depth * 60 + waveVal * 3);
    return `rgb(${clamp(r, 0, 255)},${clamp(g, 0, 255)},${clamp(b, 0, 255)})`;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function drawOcean(t) {
    oceanCtx.fillStyle = '#0a0e1a';
    oceanCtx.fillRect(0, 0, W, H);

    const shore = tideLevel(t) * H;

    // Draw sky gradient (subtle)
    const skyGrad = oceanCtx.createLinearGradient(0, 0, 0, shore);
    skyGrad.addColorStop(0, '#0a0e1a');
    skyGrad.addColorStop(0.6, '#0d1225');
    skyGrad.addColorStop(1, '#111a30');
    oceanCtx.fillStyle = skyGrad;
    oceanCtx.fillRect(0, 0, W, shore);

    // Stars in the sky
    drawStars(t, shore);

    // Moon
    drawMoon(t, shore);

    // Water rows
    for (let i = 0; i < waveRows.length; i++) {
      const row = waveRows[i];
      const worldY = row.y;
      if (worldY < shore * 0.7) continue; // skip rows far above water

      const normalizedY = (worldY - shore) / (H - shore);
      if (normalizedY < -0.05) continue;

      const baseAlpha = normalizedY < 0 ? 0.1 + normalizedY * 2 : 0.25 + normalizedY * 0.35;

      // Draw a horizontal line of water with displacement
      oceanCtx.beginPath();
      for (let x = 0; x < W; x += 2) {
        const d = waveDisplacement(row, x, t);
        const py = worldY + d;
        if (x === 0) {
          oceanCtx.moveTo(x, py);
        } else {
          oceanCtx.lineTo(x, py);
        }
      }

      const waveVal = waveDisplacement(row, W * 0.5, t);
      const depth = clamp(normalizedY, 0, 1);
      const r = Math.floor(10 + depth * 18 + waveVal * 1.5);
      const g = Math.floor(20 + depth * 50 + waveVal * 3);
      const b = Math.floor(40 + depth * 80 + waveVal * 2);
      const alpha = clamp(baseAlpha, 0.05, 0.6);

      oceanCtx.strokeStyle = `rgba(${clamp(r, 0, 255)},${clamp(g, 0, 255)},${clamp(b, 0, 255)},${alpha})`;
      oceanCtx.lineWidth = 1.5;
      oceanCtx.stroke();

      // Foam near the shoreline
      if (normalizedY > -0.02 && normalizedY < 0.08) {
        const foamAlpha = (1 - Math.abs(normalizedY - 0.03) / 0.05) * 0.3;
        const foamWave = Math.sin(t * 0.002 + row.phase) * 0.5 + 0.5;
        oceanCtx.strokeStyle = `rgba(200, 220, 240, ${clamp(foamAlpha * foamWave, 0, 0.35)})`;
        oceanCtx.lineWidth = 1;
        oceanCtx.stroke();
      }
    }

    // Subtle moonlight reflection on water
    drawMoonReflection(t, shore);
  }

  let stars = null;
  function drawStars(t, shore) {
    if (!stars) {
      stars = [];
      for (let i = 0; i < 120; i++) {
        stars.push({
          x: Math.random(),
          y: Math.random() * 0.5,
          size: 0.5 + Math.random() * 1.5,
          twinkleSpeed: 0.001 + Math.random() * 0.003,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }
    }

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const sy = s.y * shore;
      if (sy > shore - 10) continue;
      const brightness = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.twinklePhase));
      oceanCtx.fillStyle = `rgba(200, 210, 230, ${brightness * 0.6})`;
      oceanCtx.beginPath();
      oceanCtx.arc(s.x * W, sy, s.size, 0, Math.PI * 2);
      oceanCtx.fill();
    }
  }

  function drawMoon(t, shore) {
    const mx = W * 0.72;
    const my = shore * 0.22;
    const radius = Math.min(W, H) * 0.035;

    const glow = oceanCtx.createRadialGradient(mx, my, radius * 0.2, mx, my, radius * 4);
    glow.addColorStop(0, 'rgba(200, 210, 230, 0.12)');
    glow.addColorStop(0.5, 'rgba(160, 180, 210, 0.04)');
    glow.addColorStop(1, 'rgba(160, 180, 210, 0)');
    oceanCtx.fillStyle = glow;
    oceanCtx.fillRect(mx - radius * 4, my - radius * 4, radius * 8, radius * 8);

    oceanCtx.fillStyle = 'rgba(210, 220, 235, 0.85)';
    oceanCtx.beginPath();
    oceanCtx.arc(mx, my, radius, 0, Math.PI * 2);
    oceanCtx.fill();

    // Crescent shadow
    oceanCtx.fillStyle = '#0d1225';
    oceanCtx.beginPath();
    oceanCtx.arc(mx + radius * 0.35, my - radius * 0.1, radius * 0.85, 0, Math.PI * 2);
    oceanCtx.fill();
  }

  function drawMoonReflection(t, shore) {
    const mx = W * 0.72;
    const reflY = shore + 20;
    const reflH = (H - shore) * 0.6;

    for (let i = 0; i < 25; i++) {
      const y = reflY + (i / 25) * reflH;
      const wobble = Math.sin(y * 0.05 + t * 0.002) * (3 + i * 0.8);
      const alpha = 0.08 * (1 - i / 25);
      const width = 15 + Math.random() * 10 + i * 2;
      oceanCtx.fillStyle = `rgba(180, 200, 220, ${alpha})`;
      oceanCtx.fillRect(mx - width / 2 + wobble, y, width, 1.5);
    }
  }

  // Text traces management
  function spawnTrace(t) {
    const shore = tideLevel(t) * H;
    const fragment = fragments[Math.floor(Math.random() * fragments.length)];
    const x = W * 0.1 + Math.random() * W * 0.8;
    const y = shore - 10 + Math.random() * 50;

    traces.push({
      text: fragment,
      x: x,
      y: y,
      born: t,
      lifetime: 6000 + Math.random() * 8000,
      maxAlpha: 0.15 + Math.random() * 0.35,
      size: 11 + Math.random() * 6,
      drift: (Math.random() - 0.5) * 0.02,
      riseDrift: -0.01 - Math.random() * 0.02,
    });
  }

  function drawTraces(t) {
    textCtx.clearRect(0, 0, W, H);

    for (let i = traces.length - 1; i >= 0; i--) {
      const tr = traces[i];
      const age = t - tr.born;
      if (age > tr.lifetime) {
        traces.splice(i, 1);
        continue;
      }

      const progress = age / tr.lifetime;
      // Fade in, hold, fade out
      let alpha;
      if (progress < 0.1) {
        alpha = (progress / 0.1) * tr.maxAlpha;
      } else if (progress < 0.6) {
        alpha = tr.maxAlpha;
      } else {
        alpha = tr.maxAlpha * (1 - (progress - 0.6) / 0.4);
      }

      // Drift
      tr.x += tr.drift;
      tr.y += tr.riseDrift;

      // Ripple disturbance
      let disturbX = 0;
      for (let r = 0; r < ripples.length; r++) {
        const rp = ripples[r];
        const dx = tr.x - rp.x;
        const dy = tr.y - rp.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < rp.radius && dist > 0) {
          disturbX += (dx / dist) * rp.strength * 0.3 * (1 - dist / rp.radius);
        }
      }

      const finalAlpha = clamp(alpha, 0, 1);
      if (finalAlpha < 0.005) continue;

      textCtx.save();
      textCtx.globalAlpha = finalAlpha;
      textCtx.font = `${tr.size}px Georgia, 'Times New Roman', serif`;
      textCtx.fillStyle = `rgb(${150 + Math.floor(progress * 40)}, ${190 + Math.floor(progress * 20)}, ${220 + Math.floor(progress * 15)})`;
      textCtx.textAlign = 'center';
      textCtx.fillText(tr.text, tr.x + disturbX, tr.y);
      textCtx.restore();
    }
  }

  function updateRipples(t) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.radius += rp.growSpeed;
      rp.strength *= 0.985;
      if (rp.strength < 0.1 || rp.radius > Math.max(W, H)) {
        ripples.splice(i, 1);
      }
    }
  }

  function addRipple(x, y) {
    ripples.push({
      x: x,
      y: y,
      radius: 5,
      growSpeed: 1.2 + Math.random() * 0.8,
      strength: 8 + Math.random() * 6,
    });
  }

  // Interaction
  function onInteract(e) {
    e.preventDefault();
    if (!interacted) {
      interacted = true;
      hint.classList.add('hidden');
    }

    let x, y;
    if (e.touches) {
      x = e.touches[0].clientX;
      y = e.touches[0].clientY;
    } else {
      x = e.clientX;
      y = e.clientY;
    }

    addRipple(x, y);

    // Touching the water near the shore spawns a text trace
    const shore = tideLevel(time) * H;
    if (y > shore - 40) {
      spawnTrace(time);
    }
  }

  oceanCanvas.addEventListener('mousedown', onInteract);
  oceanCanvas.addEventListener('touchstart', onInteract, { passive: false });

  // On mouse move, gentle ripples
  let lastMoveRipple = 0;
  oceanCanvas.addEventListener('mousemove', function (e) {
    if (time - lastMoveRipple < 200) return;
    const shore = tideLevel(time) * H;
    if (e.clientY > shore - 20) {
      lastMoveRipple = time;
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 3,
        growSpeed: 0.6,
        strength: 2 + Math.random() * 2,
      });
    }
  });

  // Automatic trace spawning (tide brings words)
  let lastAutoSpawn = 0;
  function autoSpawn(t) {
    const interval = 2500 + Math.sin(t * 0.0001) * 1000;
    if (t - lastAutoSpawn > interval) {
      lastAutoSpawn = t;
      spawnTrace(t);
    }
  }

  // Main loop
  function frame(timestamp) {
    time = timestamp;
    drawOcean(time);
    updateRipples(time);
    autoSpawn(time);
    drawTraces(time);
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
})();
