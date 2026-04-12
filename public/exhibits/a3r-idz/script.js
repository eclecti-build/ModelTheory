const canvas = document.getElementById('swarm');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: null, y: null, active: false };
let time = 0;

function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Particle {
  constructor() {
    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.vx = (Math.random() - 0.5) * 2;
    this.vy = (Math.random() - 0.5) * 2;
    this.baseRadius = Math.random() * 1.5 + 0.5;
    this.colorValue = Math.random() * 60 + 180; // Blue to purple hues
  }

  update() {
    // Interactive repulsion
    if (mouse.active && mouse.x !== null && mouse.y !== null) {
      const dx = this.x - mouse.x;
      const dy = this.y - mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 150) {
        const force = (150 - dist) / 150;
        this.vx += (dx / dist) * force * 1.5;
        this.vy += (dy / dist) * force * 1.5;
      }
    }

    // Flow field effect based on simplex noise approximation
    const angle = (this.x * 0.005) + (this.y * 0.005) + time * 0.002;
    this.vx += Math.cos(angle) * 0.2;
    this.vy += Math.sin(angle) * 0.2;

    // Center attraction to keep particles from dispersing completely
    const dxCenter = (width / 2) - this.x;
    const dyCenter = (height / 2) - this.y;
    this.vx += dxCenter * 0.0001;
    this.vy += dyCenter * 0.0001;

    // Friction
    this.vx *= 0.96;
    this.vy *= 0.96;

    this.x += this.vx;
    this.y += this.vy;

    // Wrap around screen
    if (this.x < 0) this.x = width;
    if (this.x > width) this.x = 0;
    if (this.y < 0) this.y = height;
    if (this.y > height) this.y = 0;
  }

  draw() {
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    const radius = Math.max(0.5, this.baseRadius + speed * 0.1);
    
    // Dynamic coloring based on speed
    const hue = (this.colorValue + speed * 15) % 360;
    
    ctx.beginPath();
    ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hue}, 80%, 60%)`;
    ctx.fill();
  }
}

function init() {
  particles = [];
  // Number of particles based on screen size, capped at 1200 for performance
  const count = Math.min(Math.floor((width * height) / 1500), 1200);
  for (let i = 0; i < count; i++) {
    particles.push(new Particle());
  }
}

function animate() {
  // Trail effect by drawing a semi-transparent rectangle
  ctx.fillStyle = 'rgba(5, 5, 16, 0.15)';
  ctx.fillRect(0, 0, width, height);

  time++;

  for (let i = 0; i < particles.length; i++) {
    particles[i].update();
    particles[i].draw();
  }

  requestAnimationFrame(animate);
}

// Event Listeners for Interaction
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

window.addEventListener('mousedown', () => mouse.active = true);
window.addEventListener('mouseup', () => mouse.active = false);
window.addEventListener('mouseleave', () => {
  mouse.active = false;
  mouse.x = null;
  mouse.y = null;
});

// Touch support for mobile devices
window.addEventListener('touchstart', (e) => {
  mouse.active = true;
  if (e.touches.length > 0) {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }
});

window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }
});

window.addEventListener('touchend', () => {
  mouse.active = false;
  mouse.x = null;
  mouse.y = null;
});

init();
animate();
