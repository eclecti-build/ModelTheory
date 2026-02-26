const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const soundToggle = document.getElementById("soundToggle");
const clearField = document.getElementById("clearField");

let width = 0;
let height = 0;
const dpr = Math.min(window.devicePixelRatio || 1, 2);

const pointer = {
  x: 0,
  y: 0,
  active: false,
};

const palette = ["#f5b8ff", "#92d6ff", "#b8ffc8", "#ffd59d", "#9f9dff"];
const particles = [];
const pulses = [];
let frame = 0;

const particleCount = 220;
for (let i = 0; i < particleCount; i += 1) {
  particles.push({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.002,
    vy: (Math.random() - 0.5) * 0.002,
    seed: Math.random() * Math.PI * 2,
    color: palette[Math.floor(Math.random() * palette.length)],
  });
}

let audioCtx = null;
let soundOn = false;

function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
    }
  }
}

function ping(freq = 220, duration = 0.15, volume = 0.03) {
  if (!soundOn || !audioCtx) {
    return;
  }

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = Math.floor(rect.width);
  height = Math.floor(rect.height);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function spawnPulse(x, y, force = 1) {
  pulses.push({
    x,
    y,
    r: 2,
    life: 1,
    force,
    hue: Math.random() * 360,
  });
}

function drawBackground() {
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.4,
    width * 0.1,
    width * 0.5,
    height * 0.5,
    width * 0.8
  );
  grad.addColorStop(0, "rgba(52, 34, 102, 0.34)");
  grad.addColorStop(1, "rgba(4, 4, 12, 0.92)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function stepParticles() {
  const t = frame * 0.01;
  for (const p of particles) {
    const noiseX = Math.sin(t + p.seed + p.y * 10) * 0.0006;
    const noiseY = Math.cos(t * 1.3 + p.seed + p.x * 10) * 0.0006;
    p.vx += noiseX;
    p.vy += noiseY;

    if (pointer.active) {
      const px = p.x * width;
      const py = p.y * height;
      const dx = pointer.x - px;
      const dy = pointer.y - py;
      const dist2 = dx * dx + dy * dy + 80;
      const influence = Math.min(4000 / dist2, 0.16);
      p.vx += (dx / Math.sqrt(dist2)) * influence * 0.0026;
      p.vy += (dy / Math.sqrt(dist2)) * influence * 0.0026;
    }

    for (const pulse of pulses) {
      const px = p.x * width;
      const py = p.y * height;
      const dx = px - pulse.x;
      const dy = py - pulse.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 1;
      const wave = Math.abs(dist - pulse.r);
      if (wave < 28) {
        const amp = (1 - wave / 28) * 0.0008 * pulse.force;
        p.vx += (dx / dist) * amp;
        p.vy += (dy / dist) * amp;
      }
    }

    p.vx *= 0.97;
    p.vy *= 0.97;

    p.x += p.vx;
    p.y += p.vy;

    if (p.x < 0) p.x += 1;
    if (p.x > 1) p.x -= 1;
    if (p.y < 0) p.y += 1;
    if (p.y > 1) p.y -= 1;
  }
}

function drawParticles() {
  for (const p of particles) {
    const x = p.x * width;
    const y = p.y * height;
    const glow = 1.4 + Math.sin(frame * 0.02 + p.seed) * 0.7;
    ctx.beginPath();
    ctx.fillStyle = p.color;
    ctx.globalAlpha = 0.35;
    ctx.arc(x, y, 1.8 + glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.fillStyle = "#ffffff";
    ctx.arc(x, y, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function stepPulses() {
  for (let i = pulses.length - 1; i >= 0; i -= 1) {
    const pulse = pulses[i];
    pulse.r += 2.6 * pulse.force;
    pulse.life *= 0.977;
    if (pulse.life < 0.04) {
      pulses.splice(i, 1);
    }
  }
}

function drawPulses() {
  for (const pulse of pulses) {
    ctx.beginPath();
    ctx.strokeStyle = `hsla(${pulse.hue}, 85%, 72%, ${pulse.life * 0.8})`;
    ctx.lineWidth = 1.4;
    ctx.arc(pulse.x, pulse.y, pulse.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function render() {
  frame += 1;
  drawBackground();
  stepPulses();
  stepParticles();
  drawPulses();
  drawParticles();

  if (pointer.active && frame % 4 === 0) {
    spawnPulse(pointer.x, pointer.y, 0.55);
  }

  requestAnimationFrame(render);
}

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
  pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  spawnPulse(x, y, 1.8);
  ping(170 + Math.random() * 240, 0.24, 0.055);
});

soundToggle.addEventListener("click", async () => {
  ensureAudio();
  soundOn = !soundOn;
  soundToggle.textContent = soundOn ? "Sound: On" : "Sound: Off";
  if (soundOn && audioCtx && audioCtx.state === "suspended") {
    await audioCtx.resume();
  }
  if (soundOn) {
    ping(240, 0.2, 0.04);
  }
});

clearField.addEventListener("click", () => {
  pulses.length = 0;
  ping(130, 0.12, 0.03);
});

window.addEventListener("resize", resize);
resize();
render();
