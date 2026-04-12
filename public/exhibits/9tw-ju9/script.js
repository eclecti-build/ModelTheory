const canvas = document.getElementById('dust-canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, active: false };
let hue = 0;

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
    this.vx = (Math.random() - 0.5) * 1;
    this.vy = (Math.random() - 0.5) * 1;
    this.baseSize = Math.random() * 2 + 0.5;
    this.size = this.baseSize;
    this.colorOffset = Math.random() * 60;
  }

  update() {
    if (mouse.active) {
      const dx = mouse.x - this.x;
      const dy = mouse.y - this.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < 250) {
        const force = (250 - dist) / 250;
        this.vx += (dx / dist) * force * 0.6;
        this.vy += (dy / dist) * force * 0.6;
      }
    }

    this.vx *= 0.98;
    this.vy *= 0.98;

    this.vx += (Math.random() - 0.5) * 0.15;
    this.vy += (Math.random() - 0.5) * 0.15;

    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > 6) {
      this.vx = (this.vx / speed) * 6;
      this.vy = (this.vy / speed) * 6;
    }

    this.x += this.vx;
    this.y += this.vy;

    if (this.x < -10) this.x = width + 10;
    if (this.x > width + 10) this.x = -10;
    if (this.y < -10) this.y = height + 10;
    if (this.y > height + 10) this.y = -10;
  }

  draw() {
    const pColor = `hsl(${(hue + this.colorOffset) % 360}, 80%, 65%)`;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = pColor;
    ctx.fill();
  }
}

const particleCount = Math.min(window.innerWidth > 768 ? 400 : 200, 400);
for (let i = 0; i < particleCount; i++) {
  particles.push(new Particle());
}

function handlePointer(e) {
  let clientX, clientY;
  if (e.touches && e.touches.length > 0) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
  } else {
    clientX = e.clientX;
    clientY = e.clientY;
  }
  
  if (clientX !== undefined && clientY !== undefined) {
    mouse.x = clientX;
    mouse.y = clientY;
    mouse.active = true;
    document.body.classList.add('interacting');
  }
}

function stopPointer() {
  mouse.active = false;
  setTimeout(() => {
    if (!mouse.active) document.body.classList.remove('interacting');
  }, 2000);
}

window.addEventListener('mousemove', handlePointer);
window.addEventListener('touchmove', handlePointer, { passive: true });
window.addEventListener('touchstart', handlePointer, { passive: true });
window.addEventListener('touchend', stopPointer);
window.addEventListener('mouseleave', stopPointer);

function animate() {
  ctx.fillStyle = 'rgba(15, 15, 19, 0.25)';
  ctx.fillRect(0, 0, width, height);
  
  hue += 0.3;

  for (let i = 0; i < particles.length; i++) {
    particles[i].update();
    particles[i].draw();
  }

  requestAnimationFrame(animate);
}

animate();
