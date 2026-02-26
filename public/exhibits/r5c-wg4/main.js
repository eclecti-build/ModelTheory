const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let flowField = [];
let cols, rows;
let scale = 20;
let time = 0;

const config = {
  particleCount: 800,
  flowScale: 0.003,
  speed: 2,
  fadeRate: 0.02,
  colorCycle: 0.0005
};

class Particle {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.vx = 0;
    this.vy = 0;
    this.life = Math.random() * 100 + 50;
    this.maxLife = this.life;
    this.hue = Math.random() * 60 + 180;
    this.size = Math.random() * 1.5 + 0.5;
  }

  update() {
    const col = Math.floor(this.x / scale);
    const row = Math.floor(this.y / scale);
    const index = col + row * cols;
    
    if (flowField[index] !== undefined) {
      const angle = flowField[index];
      this.vx += Math.cos(angle) * 0.1;
      this.vy += Math.sin(angle) * 0.1;
    }

    this.vx *= 0.95;
    this.vy *= 0.95;

    this.x += this.vx * config.speed;
    this.y += this.vy * config.speed;

    this.life--;
    
    if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
      this.reset();
    }
  }

  draw() {
    const alpha = (this.life / this.maxLife) * 0.6;
    const hue = this.hue + time * 10;
    
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${hue}, 70%, 60%, ${alpha})`;
    ctx.fill();
  }
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  
  cols = Math.ceil(width / scale);
  rows = Math.ceil(height / scale);
  
  initFlowField();
}

function initFlowField() {
  flowField = new Array(cols * rows);
}

function updateFlowField() {
  let yoff = 0;
  
  for (let y = 0; y < rows; y++) {
    let xoff = 0;
    for (let x = 0; x < cols; x++) {
      const index = x + y * cols;
      const angle = noise(xoff, yoff, time * 0.5) * Math.PI * 4;
      flowField[index] = angle;
      xoff += config.flowScale;
    }
    yoff += config.flowScale;
  }
}

function noise(x, y, z) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  
  const u = fade(x);
  const v = fade(y);
  const w = fade(z);
  
  const A = p[X] + Y;
  const AA = p[A] + Z;
  const AB = p[A + 1] + Z;
  const B = p[X + 1] + Y;
  const BA = p[B] + Z;
  const BB = p[B + 1] + Z;
  
  return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z),
    grad(p[BA], x - 1, y, z)),
    lerp(u, grad(p[AB], x, y - 1, z),
    grad(p[BB], x - 1, y - 1, z))),
    lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1),
    grad(p[BA + 1], x - 1, y, z - 1)),
    lerp(u, grad(p[AB + 1], x, y - 1, z - 1),
    grad(p[BB + 1], x - 1, y - 1, z - 1))));
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(t, a, b) {
  return a + t * (b - a);
}

function grad(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

const permutation = [];
for (let i = 0; i < 256; i++) {
  permutation[i] = Math.floor(Math.random() * 256);
}

const p = new Array(512);
for (let i = 0; i < 512; i++) {
  p[i] = permutation[i & 255];
}

function initParticles() {
  particles = [];
  for (let i = 0; i < config.particleCount; i++) {
    particles.push(new Particle());
  }
}

function animate() {
  ctx.fillStyle = `rgba(10, 10, 15, ${config.fadeRate})`;
  ctx.fillRect(0, 0, width, height);
  
  updateFlowField();
  
  particles.forEach(particle => {
    particle.update();
    particle.draw();
  });
  
  time += 0.005;
  requestAnimationFrame(animate);
}

let mouseX = 0;
let mouseY = 0;
let isMouseMoving = false;
let mouseTimeout;

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = e.clientX - rect.left;
  mouseY = e.clientY - rect.top;
  isMouseMoving = true;
  
  clearTimeout(mouseTimeout);
  mouseTimeout = setTimeout(() => {
    isMouseMoving = false;
  }, 100);
  
  const col = Math.floor(mouseX / scale);
  const row = Math.floor(mouseY / scale);
  const index = col + row * cols;
  
  if (flowField[index] !== undefined) {
    flowField[index] += Math.PI;
    
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const ni = (col + dx) + (row + dy) * cols;
        if (flowField[ni] !== undefined) {
          flowField[ni] += Math.PI * 0.3 / (Math.abs(dx) + Math.abs(dy) + 1);
        }
      }
    }
  }
  
  particles.forEach(p => {
    const dx = p.x - mouseX;
    const dy = p.y - mouseY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 100) {
      const force = (100 - dist) / 100;
      p.vx += (dx / dist) * force * 2;
      p.vy += (dy / dist) * force * 2;
    }
  });
});

canvas.addEventListener('click', () => {
  particles.forEach(p => p.reset());
  time = 0;
});

window.addEventListener('resize', () => {
  resize();
  initParticles();
});

resize();
initParticles();
animate();
