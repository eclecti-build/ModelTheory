const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const particleCountInput = document.getElementById('particleCount');
const resetBtn = document.getElementById('resetBtn');

let width, height;
let particles = [];
let flowField = [];
let resolution = 20;
let cols, rows;
let zoff = 0;

// Simple seeded PRNG
function mulberry32(a) {
    return function() {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
}
let random = mulberry32(12345);

// Value Noise 2D
function lerp(a, b, t) {
    return a + t * (b - a);
}

function smoothstep(t) {
    return t * t * (3 - 2 * t);
}

function hash2d(x, y) {
    let seed = 12345 + x * 374761393 + y * 668265263;
    seed = (seed ^ (seed >> 13)) * 1274126177;
    return (seed ^ (seed >> 16)) / 4294967296.0;
}

function noise2d(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    const v00 = hash2d(ix, iy);
    const v10 = hash2d(ix + 1, iy);
    const v01 = hash2d(ix, iy + 1);
    const v11 = hash2d(ix + 1, iy + 1);

    const sx = smoothstep(fx);
    const sy = smoothstep(fy);

    const nx0 = lerp(v00, v10, sx);
    const nx1 = lerp(v01, v11, sx);

    return lerp(nx0, nx1, sy);
}

class Particle {
    constructor() {
        this.reset();
        this.history = [];
    }

    reset() {
        this.pos = { x: Math.random() * width, y: Math.random() * height };
        this.vel = { x: 0, y: 0 };
        this.speed = Math.random() * 2 + 1;
        this.color = `hsl(${Math.random() * 60 + 180}, 80%, 60%)`;
        this.history = [];
        this.life = Math.random() * 100 + 50;
    }

    update() {
        let x = Math.floor(this.pos.x / resolution);
        let y = Math.floor(this.pos.y / resolution);

        if (x >= 0 && x < cols && y >= 0 && y < rows) {
            let index = x + y * cols;
            let angle = flowField[index];
            this.vel.x = Math.cos(angle) * this.speed;
            this.vel.y = Math.sin(angle) * this.speed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;

        this.history.push({ x: this.pos.x, y: this.pos.y });
        if (this.history.length > 10) {
            this.history.shift();
        }

        this.life--;

        if (this.pos.x < 0 || this.pos.x > width || 
            this.pos.y < 0 || this.pos.y > height || this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        ctx.beginPath();
        if (this.history.length > 0) {
            ctx.moveTo(this.history[0].x, this.history[0].y);
            for (let i = 1; i < this.history.length; i++) {
                ctx.lineTo(this.history[i].x, this.history[i].y);
            }
            ctx.lineTo(this.pos.x, this.pos.y);
        } else {
            ctx.moveTo(this.pos.x, this.pos.y);
            ctx.lineTo(this.pos.x, this.pos.y);
        }
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.floor(width / resolution) + 1;
    rows = Math.floor(height / resolution) + 1;
    initParticles();
}

function initParticles() {
    particles = [];
    const count = parseInt(particleCountInput.value);
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function updateFlowField() {
    flowField = [];
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            // Map x, y to a noise value, map to angle
            let angle = noise2d(x * 0.05, y * 0.05 + zoff) * Math.PI * 4;
            flowField.push(angle);
        }
    }
    zoff += 0.005;
}

function animate() {
    ctx.fillStyle = 'rgba(17, 17, 17, 0.1)';
    ctx.fillRect(0, 0, width, height);

    updateFlowField();

    for (let particle of particles) {
        particle.update();
        particle.draw();
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
particleCountInput.addEventListener('change', initParticles);
resetBtn.addEventListener('click', initParticles);

resize();
animate();