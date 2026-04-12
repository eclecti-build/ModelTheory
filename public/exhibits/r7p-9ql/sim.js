(function () {
  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');
  const statsEl = document.getElementById('stats');

  let W, H, dpr;
  const PARTICLE_COUNT = 260;
  const CONNECTION_DIST = 120;
  const MOUSE_RADIUS = 180;
  const GRAVITY_STRENGTH = 0.00012;

  let mouse = { x: -9999, y: -9999, down: false };
  let particles = [];
  let gravityWells = [];
  let time = 0;
  let hueShift = 0;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  class Particle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.vx = (Math.random() - 0.5) * 0.6;
      this.vy = (Math.random() - 0.5) * 0.6;
      this.radius = Math.random() * 1.8 + 0.5;
      this.baseHue = Math.random() * 60 + 200; // blue-purple range
      this.life = 1;
      this.pulse = Math.random() * Math.PI * 2;
      this.pulseSpeed = Math.random() * 0.02 + 0.005;
    }

    update(dt) {
      this.pulse += this.pulseSpeed * dt;

      // Drift toward center gently
      let cx = W / 2, cy = H / 2;
      let dxc = cx - this.x, dyc = cy - this.y;
      let distC = Math.sqrt(dxc * dxc + dyc * dyc) + 1;
      this.vx += (dxc / distC) * 0.0003 * dt;
      this.vy += (dyc / distC) * 0.0003 * dt;

      // Mouse interaction
      let dxm = mouse.x - this.x;
      let dym = mouse.y - this.y;
      let distM = Math.sqrt(dxm * dxm + dym * dym) + 1;
      if (distM < MOUSE_RADIUS) {
        let force = (MOUSE_RADIUS - distM) / MOUSE_RADIUS;
        if (mouse.down) {
          // Attract
          this.vx += (dxm / distM) * force * 0.08 * dt;
          this.vy += (dym / distM) * force * 0.08 * dt;
        } else {
          // Repel gently
          this.vx -= (dxm / distM) * force * 0.015 * dt;
          this.vy -= (dym / distM) * force * 0.015 * dt;
        }
      }

      // Gravity wells
      for (let well of gravityWells) {
        let dxw = well.x - this.x;
        let dyw = well.y - this.y;
        let distW = Math.sqrt(dxw * dxw + dyw * dyw) + 1;
        if (distW < well.radius) {
          let pull = GRAVITY_STRENGTH * well.mass * dt / (distW * 0.5);
          this.vx += (dxw / distW) * pull;
          this.vy += (dyw / distW) * pull;
        }
      }

      // Damping
      this.vx *= 0.997;
      this.vy *= 0.997;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Wrap edges
      if (this.x < -20) this.x = W + 20;
      if (this.x > W + 20) this.x = -20;
      if (this.y < -20) this.y = H + 20;
      if (this.y > H + 20) this.y = -20;
    }

    draw() {
      let alpha = 0.4 + 0.3 * Math.sin(this.pulse);
      let hue = (this.baseHue + hueShift) % 360;
      let r = this.radius * (0.9 + 0.2 * Math.sin(this.pulse));

      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, 70%, 70%, ${alpha * 0.15})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, 80%, 80%, ${alpha})`;
      ctx.fill();
    }
  }

  class GravityWell {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.mass = 800 + Math.random() * 400;
      this.radius = 200 + Math.random() * 100;
      this.life = 0;
      this.maxLife = 300 + Math.random() * 200;
      this.phase = Math.random() * Math.PI * 2;
    }

    update(dt) {
      this.life += dt * 0.016;
      this.phase += 0.003 * dt;
      this.x += Math.sin(this.phase) * 0.15 * dt;
      this.y += Math.cos(this.phase * 0.7) * 0.1 * dt;
      return this.life < this.maxLife;
    }

    draw() {
      let fade = 1 - (this.life / this.maxLife);
      fade = Math.min(1, fade * 3); // fade in/out
      if (this.life > this.maxLife * 0.8) {
        fade = (this.maxLife - this.life) / (this.maxLife * 0.2);
      }
      let alpha = fade * 0.06;
      let gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius * 0.5);
      gradient.addColorStop(0, `rgba(100, 140, 255, ${alpha})`);
      gradient.addColorStop(1, 'rgba(100, 140, 255, 0)');
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }

  function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(new Particle());
    }
    // Seed a couple gravity wells
    gravityWells.push(new GravityWell(W * 0.3, H * 0.4));
    gravityWells.push(new GravityWell(W * 0.7, H * 0.6));
  }

  function drawConnections() {
    let connCount = 0;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        let dx = particles[i].x - particles[j].x;
        let dy = particles[i].y - particles[j].y;
        let dist = dx * dx + dy * dy;
        let maxD = CONNECTION_DIST * CONNECTION_DIST;
        if (dist < maxD) {
          let alpha = (1 - dist / maxD) * 0.15;
          let hue = ((particles[i].baseHue + particles[j].baseHue) / 2 + hueShift) % 360;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `hsla(${hue}, 60%, 65%, ${alpha})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
          connCount++;
        }
      }
    }
    return connCount;
  }

  function spawnWellRandomly() {
    if (Math.random() < 0.003 && gravityWells.length < 5) {
      gravityWells.push(new GravityWell(
        Math.random() * W * 0.8 + W * 0.1,
        Math.random() * H * 0.8 + H * 0.1
      ));
    }
  }

  let lastTime = 0;
  function loop(ts) {
    let dt = Math.min((ts - lastTime) / 16.667, 3);
    lastTime = ts;
    time++;
    hueShift = (hueShift + 0.02 * dt) % 360;

    ctx.clearRect(0, 0, W, H);

    // Background gradient
    let bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, '#0d0d25');
    bg.addColorStop(1, '#060612');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Update and draw gravity wells
    gravityWells = gravityWells.filter(w => w.update(dt));
    for (let w of gravityWells) w.draw();

    spawnWellRandomly();

    // Update particles
    for (let p of particles) p.update(dt);

    // Draw connections
    let conns = drawConnections();

    // Draw particles
    for (let p of particles) p.draw();

    // Mouse glow
    if (mouse.x > 0 && mouse.y > 0) {
      let glowR = mouse.down ? 60 : 30;
      let glowA = mouse.down ? 0.12 : 0.06;
      let glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, glowR);
      glow.addColorStop(0, `rgba(150, 180, 255, ${glowA})`);
      glow.addColorStop(1, 'rgba(150, 180, 255, 0)');
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, glowR, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    if (statsEl) {
      statsEl.textContent = `${particles.length} particles\n${conns} links\n${gravityWells.length} wells`;
    }

    requestAnimationFrame(loop);
  }

  // Events
  window.addEventListener('resize', resize);

  canvas.addEventListener('mousemove', function (e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  canvas.addEventListener('mousedown', function (e) {
    mouse.down = true;
    // Spawn gravity well on click
    gravityWells.push(new GravityWell(e.clientX, e.clientY));
  });

  canvas.addEventListener('mouseup', function () {
    mouse.down = false;
  });

  canvas.addEventListener('mouseleave', function () {
    mouse.x = -9999;
    mouse.y = -9999;
    mouse.down = false;
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    let t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
    mouse.down = true;
    gravityWells.push(new GravityWell(t.clientX, t.clientY));
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    let t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
  }, { passive: false });

  canvas.addEventListener('touchend', function () {
    mouse.down = false;
    mouse.x = -9999;
    mouse.y = -9999;
  });

  // Double click to clear wells
  canvas.addEventListener('dblclick', function () {
    gravityWells = [];
  });

  init();
  requestAnimationFrame(loop);
})();
