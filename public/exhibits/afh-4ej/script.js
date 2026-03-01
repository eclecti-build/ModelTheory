// Emergent Flow
// A generative art piece simulating fluid dynamics and particle systems.
// No external libraries used.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
let zOff = 0; // Z-offset for 3D noise (time)
let interactionActive = false;
let mouseX = 0, mouseY = 0;

// --- Perlin Noise Implementation ---
const perm = new Uint8Array(512);
const p = new Uint8Array(256);
for(let i=0; i<256; i++) p[i] = i;
for(let i=255; i>0; i--) {
    let n = Math.floor(Math.random() * (i+1));
    [p[i], p[n]] = [p[n], p[i]];
}
for(let i=0; i<512; i++) perm[i] = p[i & 255];

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }
function grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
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
    const A = perm[X]+Y, AA = perm[A]+Z, AB = perm[A+1]+Z;
    const B = perm[X+1]+Y, BA = perm[B]+Z, BB = perm[B+1]+Z;
    
    return lerp(w, lerp(v, lerp(u, grad(perm[AA], x, y, z),
                                   grad(perm[BA], x-1, y, z)),
                           lerp(u, grad(perm[AB], x, y-1, z),
                                   grad(perm[BB], x-1, y-1, z))),
                   lerp(v, lerp(u, grad(perm[AA+1], x, y, z-1),
                                   grad(perm[BA+1], x-1, y, z-1)),
                           lerp(u, grad(perm[AB+1], x, y-1, z-1),
                                   grad(perm[BB+1], x-1, y-1, z-1))));
}
// -----------------------------------

class Particle {
    constructor() {
        this.reset();
        this.vel = { x: 0, y: 0 };
        this.acc = { x: 0, y: 0 };
        this.maxSpeed = 2 + Math.random();
        this.prevPos = { x: this.pos.x, y: this.pos.y };
        this.hue = Math.random() * 60 + 180; // 180-240 (Cyan-Blue)
    }

    reset() {
        this.pos = { x: Math.random() * width, y: Math.random() * height };
        this.prevPos = { x: this.pos.x, y: this.pos.y };
    }

    update() {
        this.prevPos.x = this.pos.x;
        this.prevPos.y = this.pos.y;

        // Calculate flow directly from noise
        // Scale factor: 0.005 works well for screen pixel coordinates
        const angle = noise(this.pos.x * 0.005, this.pos.y * 0.005, zOff) * Math.PI * 4;
        
        // Force vector from angle
        this.acc.x += Math.cos(angle) * 0.1;
        this.acc.y += Math.sin(angle) * 0.1;

        // Mouse interaction (repel)
        if (interactionActive) {
            const dx = this.pos.x - mouseX;
            const dy = this.pos.y - mouseY;
            const distSq = dx * dx + dy * dy;
            if (distSq < 40000) { // 200px radius
                const dist = Math.sqrt(distSq);
                const force = 5 / (dist + 1);
                this.acc.x += (dx / dist) * force;
                this.acc.y += (dy / dist) * force;
                this.hue = (this.hue + 2) % 360; // Shift color on interact
            }
        }

        this.vel.x += this.acc.x;
        this.vel.y += this.acc.y;
        
        // Limit velocity
        const speedSq = this.vel.x * this.vel.x + this.vel.y * this.vel.y;
        if (speedSq > this.maxSpeed * this.maxSpeed) {
            const speed = Math.sqrt(speedSq);
            this.vel.x = (this.vel.x / speed) * this.maxSpeed;
            this.vel.y = (this.vel.y / speed) * this.maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;

        this.acc.x = 0;
        this.acc.y = 0;

        this.edges();
    }

    edges() {
        let wrapped = false;
        if (this.pos.x > width) { this.pos.x = 0; wrapped = true; }
        if (this.pos.x < 0) { this.pos.x = width; wrapped = true; }
        if (this.pos.y > height) { this.pos.y = 0; wrapped = true; }
        if (this.pos.y < 0) { this.pos.y = height; wrapped = true; }
        
        if (wrapped) {
            this.prevPos.x = this.pos.x;
            this.prevPos.y = this.pos.y;
        }
    }

    show() {
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 60%, 0.15)`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(this.prevPos.x, this.prevPos.y);
        ctx.lineTo(this.pos.x, this.pos.y);
        ctx.stroke();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
    
    if (particles.length === 0) {
        for (let i = 0; i < particleCount; i++) {
            particles.push(new Particle());
        }
    } else {
        // Just let them be, or maybe re-distribute?
        // Keep them to avoid jarring reset
    }
}

function animate() {
    // Fade trail effect
    // 'source-over' with low opacity creates trails
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(5, 5, 5, 0.05)'; 
    ctx.fillRect(0, 0, width, height);
    
    // Additive blending for glowing particles?
    // ctx.globalCompositeOperation = 'lighter'; 
    // 'lighter' can be expensive and wash out to white quickly on black.
    // Let's stick to normal blending for now, maybe try lighter if it's too dark.
    
    zOff += 0.002;

    for (let p of particles) {
        p.update();
        p.show();
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});
window.addEventListener('mousedown', () => { interactionActive = true; document.body.classList.add('interacting'); });
window.addEventListener('mouseup', () => { interactionActive = false; });

window.addEventListener('touchstart', (e) => {
    interactionActive = true;
    document.body.classList.add('interacting');
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
}, {passive: false});

window.addEventListener('touchend', () => { interactionActive = false; });
window.addEventListener('touchmove', (e) => {
    if(interactionActive) {
        mouseX = e.touches[0].clientX;
        mouseY = e.touches[0].clientY;
        e.preventDefault();
    }
}, {passive: false});

resize();
animate();
