const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");

const pointer = {
  x: 0,
  y: 0,
  active: false,
};

const pulses = [];
const motes = [];
const stars = [];

let width = 0;
let height = 0;
let dpr = 1;
let last = performance.now();

const random = (min, max) => min + Math.random() * (max - min);

function resize() {
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const targetMotes = Math.floor((width * height) / 10000);
  const targetStars = Math.floor((width * height) / 15000);

  motes.length = 0;
  stars.length = 0;

  for (let i = 0; i < targetMotes; i += 1) {
    motes.push({
      x: random(0, width),
      y: random(0, height),
      vx: random(-0.22, 0.22),
      vy: random(-0.12, 0.12),
      glow: random(0.2, 1),
      size: random(1.2, 3.8),
      hue: random(190, 250),
    });
  }

  for (let i = 0; i < targetStars; i += 1) {
    stars.push({
      x: random(0, width),
      y: random(0, height),
      twinkle: random(0.2, 1),
      speed: random(0.2, 1.1),
      size: random(0.6, 1.8),
    });
  }
}

function spawnPulse(x, y) {
  pulses.push({
    x,
    y,
    r: 2,
    life: 1,
    speed: random(90, 180),
  });
}

function updateMotes(dt) {
  const flow = 0.08;
  const driftY = 0.04;
  const pointerRadius = 180;

  for (const m of motes) {
    m.vx += Math.sin((m.y + performance.now() * 0.02) * 0.01) * flow * dt;
    m.vy += driftY * dt;

    if (pointer.active) {
      const dx = m.x - pointer.x;
      const dy = m.y - pointer.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 < pointerRadius * pointerRadius) {
        const dist = Math.sqrt(dist2) || 1;
        const push = (pointerRadius - dist) * 0.0028 * dt;
        m.vx += (dx / dist) * push;
        m.vy += (dy / dist) * push;
      }
    }

    for (const p of pulses) {
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ringDistance = Math.abs(dist - p.r);
      if (ringDistance < 16) {
        const n = (16 - ringDistance) / 16;
        m.vx += (dx / dist) * n * 0.5 * dt;
        m.vy += (dy / dist) * n * 0.5 * dt;
      }
    }

    m.vx *= 0.985;
    m.vy *= 0.985;
    m.x += m.vx;
    m.y += m.vy;

    if (m.x < -20) m.x = width + 20;
    if (m.x > width + 20) m.x = -20;
    if (m.y < -20) m.y = height + 20;
    if (m.y > height + 20) m.y = -20;
  }
}

function updatePulses(dt) {
  for (let i = pulses.length - 1; i >= 0; i -= 1) {
    const p = pulses[i];
    p.r += p.speed * dt;
    p.life -= 0.5 * dt;
    if (p.life <= 0) {
      pulses.splice(i, 1);
    }
  }
}

function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, "#050914");
  g.addColorStop(0.45, "#061328");
  g.addColorStop(1, "#030711");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  for (const s of stars) {
    const flicker = 0.4 + 0.6 * Math.sin(t * 0.001 * s.speed + s.x * 0.05);
    ctx.fillStyle = `rgba(170, 200, 255, ${0.08 + s.twinkle * 0.22 * flicker})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMotes() {
  for (const m of motes) {
    const alpha = 0.24 + m.glow * 0.56;
    const radius = m.size * (0.9 + m.glow * 0.4);
    const glow = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, radius * 3.4);
    glow.addColorStop(0, `hsla(${m.hue}, 95%, 74%, ${alpha})`);
    glow.addColorStop(1, `hsla(${m.hue}, 95%, 45%, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(m.x, m.y, radius * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPulses() {
  for (const p of pulses) {
    ctx.strokeStyle = `rgba(146, 196, 255, ${p.life * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  updateMotes(dt * 60);
  updatePulses(dt * 60);
  drawBackground(now);
  drawPulses();
  drawMotes();
  requestAnimationFrame(frame);
}

canvas.addEventListener("pointermove", (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

canvas.addEventListener("pointerdown", (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.active = true;
  spawnPulse(pointer.x, pointer.y);
});

window.addEventListener("resize", resize);

resize();
requestAnimationFrame(frame);
