const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const statsEl = document.getElementById("stats");
const clearBtn = document.getElementById("clearBtn");

const dpr = Math.min(window.devicePixelRatio || 1, 2);
const pulses = [];
const particles = [];
let width = 0;
let height = 0;
let lastPlant = 0;

const PARTICLE_COUNT = 140;
const MAX_PULSES = 120;

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (particles.length === 0) {
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
}

function plantPulse(x, y, power = 1) {
  pulses.push({
    x,
    y,
    radius: 3,
    life: 1,
    power,
    hue: 210 + Math.random() * 80,
  });
  if (pulses.length > MAX_PULSES) {
    pulses.shift();
  }
  statsEl.textContent = `${pulses.length} pulses`;
}

function pointerToCanvas(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

canvas.addEventListener("pointermove", (event) => {
  const now = performance.now();
  if (now - lastPlant < 26) return;
  lastPlant = now;
  const p = pointerToCanvas(event);
  plantPulse(p.x, p.y, 0.8);
});

canvas.addEventListener("pointerdown", (event) => {
  const p = pointerToCanvas(event);
  for (let i = 0; i < 4; i += 1) {
    plantPulse(p.x, p.y, 1 + i * 0.16);
  }
});

clearBtn.addEventListener("click", () => {
  pulses.length = 0;
  statsEl.textContent = "0 pulses";
});

function drawBackground(time) {
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#090b1a");
  g.addColorStop(1, "#05060d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  const wave = 0.5 + Math.sin(time * 0.0003) * 0.5;
  ctx.globalAlpha = 0.12 + wave * 0.06;
  for (let i = 0; i < 8; i += 1) {
    const y = (height / 8) * i + Math.sin(time * 0.001 + i) * 14;
    ctx.strokeStyle = `hsl(${220 + i * 7} 75% 70%)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(width * 0.5, y + Math.sin(time * 0.001 + i * 2) * 22, width, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function updatePulses() {
  for (let i = pulses.length - 1; i >= 0; i -= 1) {
    const pulse = pulses[i];
    pulse.radius += 1.9 * pulse.power;
    pulse.life -= 0.012;
    if (pulse.life <= 0) {
      pulses.splice(i, 1);
    }
  }
}

function drawPulses() {
  for (const pulse of pulses) {
    ctx.strokeStyle = `hsla(${pulse.hue} 95% 70% / ${pulse.life * 0.7})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function updateParticles(time) {
  for (const dot of particles) {
    let fx = 0;
    let fy = 0;

    for (const pulse of pulses) {
      const dx = dot.x - pulse.x;
      const dy = dot.y - pulse.y;
      const dist = Math.hypot(dx, dy) + 0.001;
      const ringDist = Math.abs(dist - pulse.radius);
      if (ringDist < 18) {
        const push = ((18 - ringDist) / 18) * pulse.life * 0.45;
        fx += (dx / dist) * push;
        fy += (dy / dist) * push;
      }
    }

    dot.vx = (dot.vx + fx) * 0.992;
    dot.vy = (dot.vy + fy) * 0.992;

    dot.x += dot.vx + Math.sin(time * 0.001 + dot.phase) * 0.04;
    dot.y += dot.vy + Math.cos(time * 0.0012 + dot.phase) * 0.04;

    if (dot.x < 0) dot.x += width;
    if (dot.x > width) dot.x -= width;
    if (dot.y < 0) dot.y += height;
    if (dot.y > height) dot.y -= height;
  }
}

function drawParticles(time) {
  for (const dot of particles) {
    const sparkle = 0.45 + 0.55 * Math.sin(time * 0.003 + dot.phase);
    ctx.fillStyle = `hsla(${205 + sparkle * 90} 100% 80% / ${0.35 + sparkle * 0.45})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, 1.4 + sparkle * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConnections() {
  ctx.lineWidth = 1;
  for (let i = 0; i < particles.length; i += 1) {
    const a = particles[i];
    for (let j = i + 1; j < particles.length; j += 1) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 5200) {
        const alpha = 1 - d2 / 5200;
        ctx.strokeStyle = `hsla(230 100% 78% / ${alpha * 0.12})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
}

function animate(time) {
  drawBackground(time);
  updatePulses();
  updateParticles(time);
  drawConnections();
  drawPulses();
  drawParticles(time);
  requestAnimationFrame(animate);
}

window.addEventListener("resize", resize);
resize();
animate(0);
