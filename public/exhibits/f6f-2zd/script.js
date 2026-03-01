// Simple Pseudo-Random Number Generator
class PRNG {
    constructor(seed) {
        this.seed = seed;
    }
    
    // Mulberry32
    next() {
        let t = this.seed += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
}

// Simplex Noise implementation (simplified 2D)
class SimplexNoise {
    constructor(seed = Math.random()) {
        this.prng = new PRNG(Math.floor(seed * 10000));
        this.grad3 = [
            [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
            [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
            [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
        ];
        this.p = [];
        for (let i = 0; i < 256; i++) {
            this.p[i] = Math.floor(this.prng.next() * 256);
        }
        this.perm = [];
        for(let i=0; i<512; i++) {
            this.perm[i] = this.p[i & 255];
        }
    }

    dot(g, x, y) {
        return g[0]*x + g[1]*y;
    }

    noise2D(xin, yin) {
        let n0, n1, n2; 
        const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
        const s = (xin + yin) * F2; 
        const i = Math.floor(xin + s);
        const j = Math.floor(yin + s);
        const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
        const t = (i + j) * G2;
        const X0 = i - t; 
        const Y0 = j - t;
        const x0 = xin - X0; 
        const y0 = yin - Y0;
        
        let i1, j1; 
        if (x0 > y0) { i1 = 1; j1 = 0; } 
        else { i1 = 0; j1 = 1; }      
        
        const x1 = x0 - i1 + G2; 
        const y1 = y0 - j1 + G2;
        const x2 = x0 - 1.0 + 2.0 * G2; 
        const y2 = y0 - 1.0 + 2.0 * G2;
        
        const ii = i & 255;
        const jj = j & 255;
        const gi0 = this.perm[ii+this.perm[jj]] % 12;
        const gi1 = this.perm[ii+i1+this.perm[jj+j1]] % 12;
        const gi2 = this.perm[ii+1+this.perm[jj+1]] % 12;
        
        let t0 = 0.5 - x0*x0 - y0*y0;
        if (t0 < 0) n0 = 0.0;
        else {
            t0 *= t0;
            n0 = t0 * t0 * this.dot(this.grad3[gi0], x0, y0);
        }
        
        let t1 = 0.5 - x1*x1 - y1*y1;
        if (t1 < 0) n1 = 0.0;
        else {
            t1 *= t1;
            n1 = t1 * t1 * this.dot(this.grad3[gi1], x1, y1);
        }
        
        let t2 = 0.5 - x2*x2 - y2*y2;
        if (t2 < 0) n2 = 0.0;
        else {
            t2 *= t2;
            n2 = t2 * t2 * this.dot(this.grad3[gi2], x2, y2);
        }
        
        return 70.0 * (n0 + n1 + n2);
    }
}

const container = document.getElementById('canvas-container');
const canvas = document.createElement('canvas');
container.appendChild(canvas);
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let noise = new SimplexNoise();
let time = 0;
let mouse = { x: -1000, y: -1000, active: false };

// Configuration
const PARTICLE_COUNT = 3000;
const NOISE_SCALE = 0.002;
const SPEED_LIMIT = 2;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.life = Math.random() * 200 + 100;
        this.age = 0;
        this.size = Math.random() * 1.5 + 0.5;
        this.baseHue = Math.random() * 60 + 180; // Blue-ish base
        this.hueOffset = Math.random() * 30;
    }

    update() {
        // Flow field based on noise
        const n = noise.noise2D(this.x * NOISE_SCALE, this.y * NOISE_SCALE + time * 0.0005);
        const angle = n * Math.PI * 4;
        
        // Add velocity from noise
        this.vx += Math.cos(angle) * 0.05;
        this.vy += Math.sin(angle) * 0.05;

        // Mouse interaction - repulsion
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const distSq = dx*dx + dy*dy;
            if (distSq < 20000) { // Radius ~140
                const dist = Math.sqrt(distSq);
                const force = (140 - dist) / 140;
                this.vx += (dx / dist) * force * 0.5;
                this.vy += (dy / dist) * force * 0.5;
            }
        }

        // Drag/Friction
        this.vx *= 0.96;
        this.vy *= 0.96;

        // Limit speed
        const speedSq = this.vx*this.vx + this.vy*this.vy;
        if (speedSq > SPEED_LIMIT*SPEED_LIMIT) {
            const speed = Math.sqrt(speedSq);
            this.vx = (this.vx / speed) * SPEED_LIMIT;
            this.vy = (this.vy / speed) * SPEED_LIMIT;
        }

        this.x += this.vx;
        this.y += this.vy;
        this.age++;

        // Wrap around edges
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Reset if too old
        if (this.age > this.life) {
            this.reset();
        }
    }

    draw() {
        // Fade in and out
        let alpha = 1;
        if (this.age < 20) alpha = this.age / 20;
        else if (this.age > this.life - 20) alpha = (this.life - this.age) / 20;
        
        const speed = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        
        // Color based on speed and position
        const hue = (this.baseHue + this.hueOffset + speed * 50 + this.x/width * 20) % 360;
        
        ctx.fillStyle = `hsla(${hue}, 80%, 60%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Initialize particles if empty
    if (particles.length === 0) {
         for (let i = 0; i < PARTICLE_COUNT; i++) {
            particles.push(new Particle());
        }
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
    });
    
    window.addEventListener('mouseout', () => {
        mouse.active = false;
        mouse.x = -1000;
        mouse.y = -1000;
    });

    window.addEventListener('touchstart', (e) => {
         mouse.x = e.touches[0].clientX;
         mouse.y = e.touches[0].clientY;
         mouse.active = true;
    }, {passive: false});

    window.addEventListener('touchmove', (e) => {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
        e.preventDefault();
    }, { passive: false });
    
    window.addEventListener('touchend', () => {
        mouse.active = false;
    });

    animate();
}

function animate() {
    requestAnimationFrame(animate);
    
    // Trail effect - low opacity rect clears the previous frame slowly
    ctx.fillStyle = 'rgba(5, 5, 5, 0.15)'; 
    ctx.fillRect(0, 0, width, height);
    
    time++;
    
    for(let p of particles) {
        p.update();
        p.draw();
    }
}

init();
