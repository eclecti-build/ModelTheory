const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d", { alpha: false });

let width = 0;
let height = 0;
let dpr = 1;
let rafId = 0;

const pointer = {
  x: 0,
  y: 0,
  active: false,
};

const particles = [];
const ripples = [];
const particleCount = 180;

function resize() {
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  width = Math.floor(canvas.clientWidth);
  height = Math.floor(canvas.clientHeight);
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function initParticles() {
  particles.length = 0;
  for (let i = 0; i < particleCount; i += 1) {
    const x = rand(0, width);
    const y = rand(0, height);
    particles.push({
      x,
      y,
      vx: rand(-0.35, 0.35),
      vy: rand(-0.35, 0.35),
      homeX: x,
      homeY: y,
      size: rand(1.2, 3.1),
      hue: rand(190, 265),
    });
  }
}

function plantPulse(x, y, force = 1) {
  ripples.push({
    x,
    y,
    radius: 2,
    maxRadius: rand(100, 320) * force,
    speed: rand(1.4, 3.8),
    strength: rand(0.8, 2.2) * force,
    life: 1,
  });
}

function updateRipples() {
  for (let i = ripples.length - 1; i >= 0; i -= 1) {
    const r = ripples[i];
    r.radius += r.speed;
    r.life = 1 - r.radius / r.maxRadius;
    if (r.life <= 0) {
      ripples.splice(i, 1);
    }
  }
}

function updateParticles() {
  const friction = 0.965;
  const spring = 0.0085;

  for (const p of particles) {
    p.vx += (p.homeX - p.x) * spring;
    p.vy += (p.homeY - p.y) * spring;

    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const dist2 = dx * dx + dy * dy + 0.001;
      const push = Math.min(1400 / dist2, 0.45);
      p.vx += dx * push;
      p.vy += dy * push;
    }

    for (const r of ripples) {
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const edge = Math.abs(dist - r.radius);
      if (edge < 20) {
        const wave = (1 - edge / 20) * r.life * r.strength * 0.45;
        p.vx += (dx / dist) * wave;
        p.vy += (dy / dist) * wave;
      }
    }

    p.vx *= friction;
    p.vy *= friction;
    p.x += p.vx;
    p.y += p.vy;

    if (p.x < -40) p.x = width + 40;
    if (p.x > width + 40) p.x = -40;
    if (p.y < -40) p.y = height + 40;
    if (p.y > height + 40) p.y = -40;
  }
}

function drawBackground(time) {
  const t = time * 0.00008;
  const g1x = width * (0.5 + Math.cos(t) * 0.2);
  const g1y = height * (0.5 + Math.sin(t * 1.2) * 0.2);

  const grad = ctx.createRadialGradient(g1x, g1y, 20, width / 2, height / 2, width * 0.9);
  grad.addColorStop(0, "hsl(230 65% 16%)");
  grad.addColorStop(0.5, "hsl(244 55% 10%)");
  grad.addColorStop(1, "hsl(228 45% 6%)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function drawNetwork() {
  ctx.lineWidth = 1;

  for (let i = 0; i < particles.length; i += 1) {
    const a = particles[i];
    for (let j = i + 1; j < particles.length; j += 1) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 4200) {
        const alpha = 1 - d2 / 4200;
        ctx.strokeStyle = `hsla(${(a.hue + b.hue) * 0.5}, 95%, 72%, ${alpha * 0.12})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.fillStyle = `hsla(${p.hue}, 95%, 70%, 0.85)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRipples() {
  for (const r of ripples) {
    ctx.strokeStyle = `hsla(182, 95%, 72%, ${r.life * 0.6})`;
    ctx.lineWidth = 1.5 + r.life * 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function frame(time) {
  drawBackground(time);
  updateRipples();
  updateParticles();
  drawNetwork();
  drawParticles();
  drawRipples();
  rafId = requestAnimationFrame(frame);
}

function localPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

canvas.addEventListener("pointermove", (event) => {
  const p = localPoint(event);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.active = true;
});

canvas.addEventListener("pointerdown", (event) => {
  const p = localPoint(event);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.active = true;
  plantPulse(p.x, p.y, 1.25);
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    ripples.length = 0;
    initParticles();
  }
});

window.addEventListener("resize", () => {
  resize();
  initParticles();
});

resize();
initParticles();
cancelAnimationFrame(rafId);
rafId = requestAnimationFrame(frame);
