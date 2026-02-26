const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d", { alpha: false });

const STATE = {
  agents: [],
  count: 220,
  pointer: { x: 0, y: 0, down: false, active: false },
  width: 0,
  height: 0,
  dpr: Math.min(window.devicePixelRatio || 1, 2),
  time: 0,
};

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function createAgent(width, height) {
  const angle = rand(0, Math.PI * 2);
  const speed = rand(0.1, 0.6);
  return {
    x: rand(0, width),
    y: rand(0, height),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    hue: rand(190, 260),
    r: rand(1.1, 2.7),
    drift: rand(0.0008, 0.0038),
    phase: rand(0, Math.PI * 2),
  };
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  STATE.width = Math.max(10, rect.width);
  STATE.height = Math.max(10, rect.height);
  STATE.dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.floor(STATE.width * STATE.dpr);
  canvas.height = Math.floor(STATE.height * STATE.dpr);
  ctx.setTransform(STATE.dpr, 0, 0, STATE.dpr, 0, 0);

  if (!STATE.agents.length) {
    for (let i = 0; i < STATE.count; i += 1) {
      STATE.agents.push(createAgent(STATE.width, STATE.height));
    }
  } else {
    for (const a of STATE.agents) {
      a.x = Math.min(Math.max(a.x, 0), STATE.width);
      a.y = Math.min(Math.max(a.y, 0), STATE.height);
    }
  }
}

function resetAgents() {
  STATE.agents = [];
  for (let i = 0; i < STATE.count; i += 1) {
    STATE.agents.push(createAgent(STATE.width, STATE.height));
  }
}

function setPointer(event) {
  const rect = canvas.getBoundingClientRect();
  STATE.pointer.x = event.clientX - rect.left;
  STATE.pointer.y = event.clientY - rect.top;
  STATE.pointer.active = true;
}

function step() {
  STATE.time += 1;

  const t = STATE.time * 0.005;
  ctx.fillStyle = `hsl(${230 + Math.sin(t * 0.6) * 16} 50% ${6 + Math.sin(t * 0.4) * 1.5}%)`;
  ctx.fillRect(0, 0, STATE.width, STATE.height);

  for (let i = 0; i < STATE.agents.length; i += 1) {
    const a = STATE.agents[i];

    a.vx += Math.cos(t + a.phase) * a.drift;
    a.vy += Math.sin(t * 1.1 + a.phase) * a.drift;

    if (STATE.pointer.active) {
      const dx = STATE.pointer.x - a.x;
      const dy = STATE.pointer.y - a.y;
      const distSq = dx * dx + dy * dy + 0.0001;
      const force = (STATE.pointer.down ? -2200 : 1900) / distSq;
      a.vx += dx * force * 0.008;
      a.vy += dy * force * 0.008;
    }

    a.vx *= 0.986;
    a.vy *= 0.986;
    const maxSpeed = 2.2;
    const speedSq = a.vx * a.vx + a.vy * a.vy;
    if (speedSq > maxSpeed * maxSpeed) {
      const scale = maxSpeed / Math.sqrt(speedSq);
      a.vx *= scale;
      a.vy *= scale;
    }

    a.x += a.vx;
    a.y += a.vy;

    if (a.x < 0) {
      a.x = 0;
      a.vx *= -0.8;
    } else if (a.x > STATE.width) {
      a.x = STATE.width;
      a.vx *= -0.8;
    }

    if (a.y < 0) {
      a.y = 0;
      a.vy *= -0.8;
    } else if (a.y > STATE.height) {
      a.y = STATE.height;
      a.vy *= -0.8;
    }
  }

  for (let i = 0; i < STATE.agents.length; i += 1) {
    const a = STATE.agents[i];
    for (let j = i + 1; j < STATE.agents.length; j += 1) {
      const b = STATE.agents[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0 && distSq < 3500) {
        const alpha = (1 - distSq / 3500) * 0.18;
        ctx.strokeStyle = `hsla(${(a.hue + b.hue) * 0.5} 85% 72% / ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  for (const a of STATE.agents) {
    ctx.fillStyle = `hsl(${a.hue + Math.sin(t + a.phase) * 12} 92% 72%)`;
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
    ctx.fill();
  }

  requestAnimationFrame(step);
}

canvas.addEventListener("pointermove", setPointer);
canvas.addEventListener("pointerdown", (event) => {
  setPointer(event);
  STATE.pointer.down = true;
});
canvas.addEventListener("pointerup", () => {
  STATE.pointer.down = false;
});
canvas.addEventListener("pointerleave", () => {
  STATE.pointer.active = false;
  STATE.pointer.down = false;
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    resetAgents();
  }
});

window.addEventListener("resize", resize);

resize();
requestAnimationFrame(step);
