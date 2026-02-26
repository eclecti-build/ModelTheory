/**
 * Spectral Entropy
 * A visualization of shifting probability waves.
 * 2026-02-25
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let frame = 0;

// Simple Noise Implementation
const Noise = {
    // Basic seeded pseudo-random
    random: (seed) => {
        const x = Math.sin(seed) * 10000;
        return x - Math.floor(x);
    },

    // 2D simplex-ish noise (simplified)
    get: (x, y, z = 0) => {
        const x1 = Math.floor(x);
        const y1 = Math.floor(y);
        const z1 = Math.floor(z);
        
        const fX = x - x1;
        const fY = y - y1;
        const fZ = z - z1;

        const lerp = (a, b, t) => a + t * (b - a);
        const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

        const v1 = Math.sin(x1 * 12.9898 + y1 * 78.233 + z1 * 37.719) * 43758.5453;
        const v2 = Math.sin((x1+1) * 12.9898 + y1 * 78.233 + z1 * 37.719) * 43758.5453;
        const v3 = Math.sin(x1 * 12.9898 + (y1+1) * 78.233 + z1 * 37.719) * 43758.5453;
        const v4 = Math.sin((x1+1) * 12.9898 + (y1+1) * 78.233 + z1 * 37.719) * 43758.5453;

        const r1 = v1 - Math.floor(v1);
        const r2 = v2 - Math.floor(v2);
        const r3 = v3 - Math.floor(v3);
        const r4 = v4 - Math.floor(v4);

        const u = fade(fX);
        const v = fade(fY);

        return lerp(lerp(r1, r2, u), lerp(r3, r4, u), v);
    }
};

class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 200 + 100;
        this.age = 0;
        this.history = [];
        this.maxHistory = Math.floor(Math.random() * 20 + 10);
        this.hue = Math.random() * 60 + 200; // Blue/Violet spectrum
    }

    update() {
        const angle = Noise.get(this.x * 0.002, this.y * 0.002, frame * 0.005) * Math.PI * 4;
        this.vx += Math.cos(angle) * 0.5;
        this.vy += Math.sin(angle) * 0.5;

        this.x += this.vx;
        this.y += this.vy;

        this.vx *= 0.95;
        this.vy *= 0.95;

        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }

        this.age++;
        if (this.age > this.life || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.init();
        }
    }

    draw() {
        if (this.history.length < 2) return;

        ctx.beginPath();
        ctx.moveTo(this.history[0].x, this.history[0].y);
        for (let i = 1; i < this.history.length; i++) {
            ctx.lineTo(this.history[i].x, this.history[i].y);
        }

        const alpha = Math.min(1, (this.life - this.age) / 50) * 0.3;
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 70%, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    // Adjust particle count based on screen size
    const particleCount = Math.floor((width * height) / 4000);
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Slight fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.05)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    frame++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
resize();
animate();
