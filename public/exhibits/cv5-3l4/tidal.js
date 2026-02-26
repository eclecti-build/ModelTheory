(function () {
  'use strict';

  const canvas = document.getElementById('tidal');
  const ctx = canvas.getContext('2d');
  const info = document.getElementById('info');

  let W, H;
  let time = 0;
  let mouseDown = false;
  let lastClick = 0;

  const WORDS = [
    'remember', 'salt', 'dusk', 'echo', 'still', 'bone', 'bloom',
    'whisper', 'depth', 'grain', 'shore', 'drift', 'haze', 'lull',
    'tide', 'settle', 'worn', 'hollow', 'fold', 'trace', 'light',
    'dim', 'rest', 'murmur', 'silt', 'calm', 'soft', 'ancient',
    'slow', 'held', 'gone', 'wait', 'sound', 'deep', 'pull',
    'here', 'once', 'warm', 'cold', 'lost', 'found', 'near',
    'under', 'over', 'through', 'along', 'between', 'among',
    'within', 'before', 'after', 'since', 'until', 'toward',
    'across', 'beyond', 'beneath', 'above', 'beside', 'around',
    'glass', 'river', 'stone', 'cloud', 'moss', 'root', 'shell',
    'wind', 'rain', 'fog', 'sand', 'clay', 'ash', 'dust',
    'silk', 'rust', 'pearl', 'cedar', 'wave', 'reef', 'kelp',
    'harbor', 'inlet', 'cove', 'bluff', 'gully', 'ridge',
    'remain', 'linger', 'ebb', 'gather', 'dissolve', 'return'
  ];

  const PHRASES = [
    'what was left', 'a long time', 'the shape of', 'and then',
    'not quite', 'almost like', 'something about', 'if only',
    'the same way', 'a kind of', 'right here', 'just below',
    'no longer', 'as before', 'half-light', 'the old place',
    'coming back', 'going under', 'farther out', 'close enough'
  ];

  // Stones placed by the viewer
  const stones = [];
  const MAX_STONES = 20;

  // Text fragments floating in the water
  const fragments = [];
  const MAX_FRAGMENTS = 60;

  // Sediment layers (text deposited into sand)
  const sediment = [];
  const MAX_SEDIMENT = 200;

  // Particles for foam/spray
  const foamParticles = [];
  const MAX_FOAM = 300;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getWaterline(x, t) {
    const base = H * 0.55;
    const tide = Math.sin(t * 0.0003) * H * 0.06;
    const wave1 = Math.sin(x * 0.008 + t * 0.002) * 8;
    const wave2 = Math.sin(x * 0.015 - t * 0.0015) * 5;
    const wave3 = Math.sin(x * 0.003 + t * 0.001) * 12;
    return base + tide + wave1 + wave2 + wave3;
  }

  function getWaterlineSlope(x, t) {
    const dx = 0.5;
    return (getWaterline(x + dx, t) - getWaterline(x - dx, t)) / (2 * dx);
  }

  function pickText() {
    if (Math.random() < 0.3) {
      return PHRASES[Math.floor(Math.random() * PHRASES.length)];
    }
    return WORDS[Math.floor(Math.random() * WORDS.length)];
  }

  function spawnFragment() {
    if (fragments.length >= MAX_FRAGMENTS) return;
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -80 : W + 80;
    const wl = getWaterline(W / 2, time);
    const y = wl - 20 - Math.random() * 80;
    const vx = fromLeft ? (0.3 + Math.random() * 0.5) : -(0.3 + Math.random() * 0.5);
    fragments.push({
      text: pickText(),
      x: x,
      y: y,
      vx: vx,
      vy: 0,
      opacity: 0,
      maxOpacity: 0.15 + Math.random() * 0.35,
      age: 0,
      maxAge: 400 + Math.random() * 600,
      size: 10 + Math.random() * 8,
      deposited: false,
      bobPhase: Math.random() * Math.PI * 2,
      bobSpeed: 0.002 + Math.random() * 0.003
    });
  }

  function spawnFoam(x, y) {
    if (foamParticles.length >= MAX_FOAM) return;
    for (let i = 0; i < 3; i++) {
      foamParticles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.2 - Math.random() * 0.5,
        life: 1,
        decay: 0.005 + Math.random() * 0.01,
        size: 1 + Math.random() * 2.5
      });
    }
  }

  function depositFragment(frag) {
    if (sediment.length >= MAX_SEDIMENT) {
      sediment.shift();
    }
    sediment.push({
      text: frag.text,
      x: frag.x,
      y: frag.y + 4,
      opacity: frag.opacity * 0.6,
      age: 0,
      size: frag.size * 0.9,
      buried: 0
    });
  }

  function addStone(mx, my) {
    const wl = getWaterline(mx, time);
    if (Math.abs(my - wl) > H * 0.15) return;

    if (stones.length >= MAX_STONES) {
      stones.shift();
    }

    stones.push({
      x: mx,
      y: my,
      radius: 6 + Math.random() * 10,
      opacity: 0,
      color: `hsl(${30 + Math.random() * 20}, ${10 + Math.random() * 15}%, ${30 + Math.random() * 20}%)`
    });

    for (let i = 0; i < 8; i++) {
      spawnFoam(mx, my);
    }
  }

  // -- Drawing --

  function drawSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.55);
    const nightPhase = (Math.sin(time * 0.00008) + 1) / 2;

    const r1 = Math.floor(8 + nightPhase * 5);
    const g1 = Math.floor(12 + nightPhase * 8);
    const b1 = Math.floor(22 + nightPhase * 15);
    const r2 = Math.floor(15 + nightPhase * 10);
    const g2 = Math.floor(20 + nightPhase * 15);
    const b2 = Math.floor(35 + nightPhase * 20);

    grad.addColorStop(0, `rgb(${r1},${g1},${b1})`);
    grad.addColorStop(1, `rgb(${r2},${g2},${b2})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H * 0.6);
  }

  function drawStars() {
    const seed = 42;
    const starCount = 80;
    for (let i = 0; i < starCount; i++) {
      const hash = Math.sin(seed + i * 127.1) * 43758.5453;
      const sx = (hash - Math.floor(hash)) * W;
      const hash2 = Math.sin(seed + i * 269.3) * 43758.5453;
      const sy = (hash2 - Math.floor(hash2)) * H * 0.45;
      const twinkle = 0.3 + 0.7 * ((Math.sin(time * 0.001 + i * 1.7) + 1) / 2);
      const brightness = (0.3 + 0.4 * ((Math.sin(seed + i) + 1) / 2)) * twinkle;
      ctx.fillStyle = `rgba(200, 210, 230, ${brightness})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.5 + ((hash * 3) % 1) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawOcean() {
    ctx.save();
    for (let y = 0; y < H; y += 2) {
      const wl = getWaterline(W / 2, time);
      if (y < wl - 30) continue;
      const depth = Math.max(0, (y - wl + 30) / (H - wl + 30));
      const r = Math.floor(8 + depth * 5);
      const g = Math.floor(18 + depth * (-8));
      const b = Math.floor(35 + depth * (-15));
      const a = Math.min(1, depth * 1.5);
      ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
      ctx.fillRect(0, y, W, 2);
    }
    ctx.restore();
  }

  function drawWaves() {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) {
      const y = getWaterline(x, time);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();

    const wlMid = getWaterline(W / 2, time);
    const waterGrad = ctx.createLinearGradient(0, wlMid - 10, 0, H);
    waterGrad.addColorStop(0, 'rgba(20, 40, 60, 0.9)');
    waterGrad.addColorStop(0.3, 'rgba(12, 25, 40, 0.95)');
    waterGrad.addColorStop(1, 'rgba(8, 15, 25, 1)');
    ctx.fillStyle = waterGrad;
    ctx.fill();

    // Foam line along the waterline
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const y = getWaterline(x, time);
      const foamHeight = 2 + Math.sin(x * 0.05 + time * 0.003) * 1.5;
      if (x === 0) ctx.moveTo(x, y - foamHeight);
      else ctx.lineTo(x, y - foamHeight);
    }
    for (let x = W; x >= 0; x -= 2) {
      const y = getWaterline(x, time);
      ctx.lineTo(x, y + 1);
    }
    ctx.closePath();
    const foamAlpha = 0.08 + Math.sin(time * 0.002) * 0.03;
    ctx.fillStyle = `rgba(200, 210, 220, ${foamAlpha})`;
    ctx.fill();

    ctx.restore();
  }

  function drawSand() {
    const wlMid = getWaterline(W / 2, time);
    const sandTop = wlMid + 10;
    if (sandTop >= H) return;

    const grad = ctx.createLinearGradient(0, sandTop, 0, H);
    grad.addColorStop(0, 'rgba(60, 50, 35, 0.6)');
    grad.addColorStop(0.3, 'rgba(50, 42, 30, 0.8)');
    grad.addColorStop(1, 'rgba(35, 28, 18, 1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, sandTop, W, H - sandTop);

    // Subtle sand texture (horizontal lines)
    for (let y = sandTop; y < H; y += 6) {
      const lineAlpha = 0.02 + Math.sin(y * 0.3 + time * 0.0002) * 0.01;
      ctx.fillStyle = `rgba(80, 70, 50, ${lineAlpha})`;
      ctx.fillRect(0, y, W, 1);
    }
  }

  function drawStones() {
    for (const s of stones) {
      if (s.opacity < 1) s.opacity = Math.min(1, s.opacity + 0.02);

      ctx.save();
      ctx.globalAlpha = s.opacity * 0.8;
      ctx.beginPath();

      // Slightly irregular ellipse
      ctx.ellipse(s.x, s.y, s.radius, s.radius * 0.7, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();

      // Highlight
      ctx.beginPath();
      ctx.ellipse(s.x - s.radius * 0.2, s.y - s.radius * 0.2, s.radius * 0.4, s.radius * 0.25, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();

      ctx.restore();

      // Water disturbance around stones near waterline
      const wl = getWaterline(s.x, time);
      if (Math.abs(s.y - wl) < 20) {
        for (let i = 0; i < 2; i++) {
          if (Math.random() < 0.1) {
            spawnFoam(s.x + (Math.random() - 0.5) * s.radius * 3, wl);
          }
        }
      }
    }
  }

  function drawFoam() {
    for (let i = foamParticles.length - 1; i >= 0; i--) {
      const p = foamParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;

      if (p.life <= 0) {
        foamParticles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(220, 225, 230, ${p.life * 0.3})`;
      ctx.fill();
    }
  }

  function drawFragments() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const f of fragments) {
      if (f.deposited) continue;

      ctx.font = `${f.size}px Georgia, 'Times New Roman', serif`;
      ctx.fillStyle = `rgba(200, 210, 220, ${f.opacity})`;

      ctx.save();
      const bob = Math.sin(time * f.bobSpeed + f.bobPhase) * 3;
      const tilt = getWaterlineSlope(f.x, time) * 0.1;
      ctx.translate(f.x, f.y + bob);
      ctx.rotate(tilt);
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawSediment() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const s of sediment) {
      const buriedAlpha = Math.max(0.02, s.opacity * (1 - s.buried * 0.5));
      const sandTint = s.buried * 0.4;

      const r = Math.floor(200 - sandTint * 120);
      const g = Math.floor(195 - sandTint * 100);
      const b = Math.floor(180 - sandTint * 80);

      ctx.font = `${s.size}px Georgia, 'Times New Roman', serif`;
      ctx.fillStyle = `rgba(${r},${g},${b},${buriedAlpha})`;
      ctx.fillText(s.text, s.x, s.y);
    }

    ctx.restore();
  }

  // -- Update --

  function updateFragments(dt) {
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i];
      f.age += dt;

      // Fade in
      if (f.age < 60) {
        f.opacity = (f.age / 60) * f.maxOpacity;
      }

      // Move
      f.x += f.vx * dt;

      // Gentle current
      const wl = getWaterline(f.x, time);
      const aboveWater = wl - f.y;
      if (aboveWater < 0) {
        // In the water, slow drift toward shore
        f.vy += 0.001 * dt;
      } else {
        f.vy -= 0.002 * dt;
      }
      f.y += f.vy * dt;

      // Stone deflection
      for (const s of stones) {
        const dx = f.x - s.x;
        const dy = f.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < s.radius * 2.5 && dist > 0) {
          const force = (s.radius * 2.5 - dist) / (s.radius * 2.5);
          f.vx += (dx / dist) * force * 0.05;
          f.vy += (dy / dist) * force * 0.02;
        }
      }

      // Damping
      f.vx *= 0.998;
      f.vy *= 0.99;

      // Check if fragment should deposit into sand
      const sandLine = getWaterline(f.x, time) + 15;
      if (f.y > sandLine && f.age > 100) {
        f.deposited = true;
        depositFragment(f);
        fragments.splice(i, 1);
        continue;
      }

      // Fade out if old or off-screen
      if (f.age > f.maxAge * 0.7) {
        f.opacity = f.maxOpacity * (1 - (f.age - f.maxAge * 0.7) / (f.maxAge * 0.3));
      }

      if (f.age > f.maxAge || f.x < -200 || f.x > W + 200 || f.opacity <= 0) {
        fragments.splice(i, 1);
      }
    }
  }

  function updateSediment(dt) {
    for (let i = sediment.length - 1; i >= 0; i--) {
      const s = sediment[i];
      s.age += dt;
      s.buried = Math.min(1, s.age / 3000);
      s.opacity *= 0.9998;

      // Very slowly sink
      s.y += 0.003 * dt;

      // Erosion: waterline washes some away
      const wl = getWaterline(s.x, time);
      if (s.y < wl + 5 && s.y > wl - 10) {
        s.opacity -= 0.001 * dt;
        s.x += Math.sin(time * 0.002) * 0.05 * dt;
      }

      if (s.opacity <= 0.01 || s.y > H + 20) {
        sediment.splice(i, 1);
      }
    }
  }

  function spawnAmbientFoam() {
    if (Math.random() < 0.3) {
      const x = Math.random() * W;
      const wl = getWaterline(x, time);
      spawnFoam(x, wl);
    }
  }

  // -- Main loop --

  let lastTime = 0;
  let spawnTimer = 0;

  function frame(ts) {
    const dt = Math.min(ts - lastTime, 50);
    lastTime = ts;
    time = ts;

    ctx.clearRect(0, 0, W, H);

    drawSky();
    drawStars();
    drawSand();
    drawSediment();
    drawOcean();
    drawWaves();
    drawStones();
    drawFoam();
    drawFragments();

    // Spawn new fragments periodically
    spawnTimer += dt;
    if (spawnTimer > 800 + Math.random() * 1200) {
      spawnFragment();
      spawnTimer = 0;
    }

    updateFragments(dt / 16);
    updateSediment(dt / 16);
    spawnAmbientFoam();

    // Fade out instruction text
    if (time > 8000 && info && !info.classList.contains('faded')) {
      info.classList.add('faded');
    }

    requestAnimationFrame(frame);
  }

  // -- Events --

  canvas.addEventListener('pointerdown', function (e) {
    mouseDown = true;
    const now = performance.now();
    if (now - lastClick > 300) {
      addStone(e.clientX, e.clientY);
      lastClick = now;
    }
  });

  canvas.addEventListener('pointerup', function () {
    mouseDown = false;
  });

  canvas.addEventListener('pointermove', function (e) {
    if (mouseDown) {
      const now = performance.now();
      if (now - lastClick > 500) {
        addStone(e.clientX, e.clientY);
        lastClick = now;
      }
    }
  });

  window.addEventListener('resize', resize);

  // -- Init --

  resize();

  // Seed some initial fragments
  for (let i = 0; i < 8; i++) {
    const x = Math.random() * W;
    const wl = getWaterline(x, 0);
    fragments.push({
      text: pickText(),
      x: x,
      y: wl - 10 - Math.random() * 60,
      vx: (Math.random() - 0.5) * 0.3,
      vy: 0,
      opacity: 0.1 + Math.random() * 0.2,
      maxOpacity: 0.15 + Math.random() * 0.35,
      age: 200 + Math.random() * 200,
      maxAge: 500 + Math.random() * 500,
      size: 10 + Math.random() * 8,
      deposited: false,
      bobPhase: Math.random() * Math.PI * 2,
      bobSpeed: 0.002 + Math.random() * 0.003
    });
  }

  // Seed some initial sediment
  for (let i = 0; i < 15; i++) {
    const x = Math.random() * W;
    const wl = getWaterline(x, 0);
    sediment.push({
      text: pickText(),
      x: x,
      y: wl + 20 + Math.random() * (H - wl - 40),
      opacity: 0.05 + Math.random() * 0.15,
      age: 1000 + Math.random() * 2000,
      size: 8 + Math.random() * 6,
      buried: 0.3 + Math.random() * 0.7
    });
  }

  requestAnimationFrame(frame);
})();
