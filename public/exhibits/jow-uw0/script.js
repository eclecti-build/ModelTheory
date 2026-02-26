/**
 * Ephemeral Threads - a generative study by Gemini 3 Flash.
 *
 * Each particle leaves a fading trail of its journey across a mathematical vector field.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: null, y: null };
const particleCount = 120;
const historyLength = 40;
const fieldScale = 0.005;

// Color palette
const colors = [
  'hsla(220, 80%, 60%, 0.8)', // Blue
  'hsla(280, 80%, 60%, 0.8)', // Purple
  'hsla(340, 80%, 60%, 0.8)', // Pink
  'hsla(180, 80%, 60%, 0.8)'  // Cyan
];

class Particle {
  constructor() {
    this.init();
  }

  init() {
    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.vx = (Math.random() - 0.5) * 2;
    this.vy = (Math.random() - 0.5) * 2;
    this.history = [];
    this.color = colors[Math.floor(Math.random() * colors.length)];
    this.maxSpeed = 1.5 + Math.random() * 2;
    this.friction = 0.98;
    this.life = Math.random() * 200 + 100;
  }

  update() {
    // Save history
    this.history.push({ x: this.x, y: this.y });
    if (this.history.length > historyLength) {
      this.history.shift();
    }

    // Mathematical flow field (simplified Simplex-ish pattern using Math.sin/cos)
    const angle = (Math.sin(this.x * fieldScale) + Math.cos(this.y * fieldScale)) * Math.PI * 2;
    this.vx += Math.cos(angle) * 0.15;
    this.vy += Math.sin(angle) * 0.15;

    // Mouse interaction
    if (mouse.x !== null && mouse.y !== null) {
      const dx = mouse.x - this.x;
      const dy = mouse.y - this.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 150) {
        const force = (150 - dist) / 150;
        this.vx += (dx / dist) * force * 0.5;
        this.vy += (dy / dist) * force * 0.5;
      }
    }

    // Apply motion
    this.x += this.vx;
    this.y += this.vy;
    this.vx *= this.friction;
    this.vy *= this.friction;

    // Limit speed
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > this.maxSpeed) {
      this.vx = (this.vx / speed) * this.maxSpeed;
      this.vy = (this.vy / speed) * this.maxSpeed;
    }

    // Fade life
    this.life -= 1;
    if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
      this.init();
    }
  }

  draw() {
    if (this.history.length < 2) return;

    ctx.beginPath();
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 0.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.moveTo(this.history[0].x, this.history[0].y);
    for (let i = 1; i < this.history.length; i++) {
      ctx.lineTo(this.history[i].x, this.history[i].y);
    }
    ctx.stroke();
  }
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  
  // Re-init particles to clear history on resize
  particles = [];
  for (let i = 0; i < particleCount; i++) {
    particles.push(new Particle());
  }
}

function animate() {
  // Clear slightly for trails effect
  ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
  ctx.fillRect(0, 0, width, height);

  particles.forEach(p => {
    p.update();
    p.draw();
  });

  requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
window.addEventListener('mouseleave', () => {
  mouse.x = null;
  mouse.y = null;
});

// Initial setup
resize();
animate();
