const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const coordsEl = document.getElementById('coords');

let width, height;
let worms = [];
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let idleTime = 0;

const phrases = [
  "SYSTEM_FAULT", "NULL_POINTER", "MEMORY_LEAK", "STACK_OVERFLOW", 
  "SYNTAX_ERR", "VOID_RETURN", "UNDEFINED", "GHOST_PROCESS"
];

function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  idleTime = 0;
  coordsEl.textContent = `X: ${String(mouseX).padStart(3, '0')} Y: ${String(mouseY).padStart(3, '0')}`;
});

window.addEventListener('touchmove', (e) => {
  mouseX = e.touches[0].clientX;
  mouseY = e.touches[0].clientY;
  idleTime = 0;
});

class Worm {
  constructor(x, y, text) {
    this.segments = [];
    this.text = text;
    this.numSegments = text.length * 3;
    this.segmentLength = 8;
    this.target = { x: x, y: y };
    
    // Movement properties
    this.speed = Math.random() * 2 + 3;
    this.turnSpeed = Math.random() * 0.05 + 0.05;
    
    // Noise seeds
    this.seedX = Math.random() * 1000;
    this.seedY = Math.random() * 1000;
    
    // Appearance
    this.hue = Math.random() * 40 + 120; // Greenish
    this.lightness = Math.random() * 30 + 40;

    for (let i = 0; i < this.numSegments; i++) {
      this.segments.push({ x: x, y: y, angle: 0 });
    }
  }

  update(t, isIdle) {
    let tx, ty;

    if (isIdle) {
      // Wander using smooth noise
      let noiseX = Math.sin(t * 0.0005 + this.seedX) + 0.5 * Math.sin(t * 0.001 + this.seedX * 2);
      let noiseY = Math.cos(t * 0.0005 + this.seedY) + 0.5 * Math.cos(t * 0.001 + this.seedY * 2);
      tx = width / 2 + noiseX * width * 0.4;
      ty = height / 2 + noiseY * height * 0.4;
    } else {
      // Chase mouse, but with a slight offset based on seed
      let offsetX = Math.sin(t * 0.002 + this.seedX) * 100;
      let offsetY = Math.cos(t * 0.002 + this.seedY) * 100;
      tx = mouseX + offsetX;
      ty = mouseY + offsetY;
    }

    // Move target towards tx, ty
    let dx = tx - this.target.x;
    let dy = ty - this.target.y;
    let dist = Math.sqrt(dx * dx + dy * dy);
    
    if (dist > 0) {
      this.target.x += (dx / dist) * this.speed;
      this.target.y += (dy / dist) * this.speed;
    }

    // Move head towards target
    let head = this.segments[0];
    let hdx = this.target.x - head.x;
    let hdy = this.target.y - head.y;
    let desiredAngle = Math.atan2(hdy, hdx);
    
    // Smooth rotation
    let angleDiff = desiredAngle - head.angle;
    // Normalize angle difference to -PI to PI
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    
    head.angle += angleDiff * this.turnSpeed;
    head.x += Math.cos(head.angle) * this.speed;
    head.y += Math.sin(head.angle) * this.speed;

    // Kinematics for body
    for (let i = 1; i < this.numSegments; i++) {
      let current = this.segments[i];
      let prev = this.segments[i - 1];
      let bdx = prev.x - current.x;
      let bdy = prev.y - current.y;
      let bdist = Math.sqrt(bdx * bdx + bdy * bdy);
      
      current.angle = Math.atan2(bdy, bdx);
      let diff = bdist - this.segmentLength;
      
      if (bdist > this.segmentLength) {
        current.x += Math.cos(current.angle) * diff;
        current.y += Math.sin(current.angle) * diff;
      }
    }
  }

  draw(ctx) {
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < this.numSegments; i++) {
      let seg = this.segments[i];
      let charIndex = Math.floor((i / this.numSegments) * this.text.length);
      let char = this.text[charIndex];
      
      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.angle);
      
      let alpha = 1 - (i / this.numSegments);
      alpha = Math.pow(alpha, 0.5); // non-linear fade
      
      ctx.fillStyle = `hsla(${this.hue}, 100%, ${this.lightness}%, ${alpha})`;
      ctx.fillText(char, 0, 0);
      ctx.restore();
    }
  }
}

// Initialize worms
for (let i = 0; i < 15; i++) {
  let text = phrases[Math.floor(Math.random() * phrases.length)];
  worms.push(new Worm(Math.random() * width, Math.random() * height, text));
}

let lastTime = 0;

function animate(t) {
  let dt = t - lastTime;
  lastTime = t;
  
  idleTime += dt;
  let isIdle = idleTime > 2000; // 2 seconds of no mouse movement

  // Motion blur / trail effect
  ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
  ctx.fillRect(0, 0, width, height);

  worms.forEach(worm => {
    worm.update(t, isIdle);
    worm.draw(ctx);
  });

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
