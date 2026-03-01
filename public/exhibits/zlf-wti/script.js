const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
const noiseScale = 0.005;
const timeScale = 0.0002;
let zOff = 0;

let mouse = { x: -1000, y: -1000 };
let isMouseDown = false;

// Simple Simplex Noise implementation
// Based on https://gist.github.com/jwagner/1199346
const perm = new Uint8Array(512);
const p = new Uint8Array(256);
for (let i = 0; i < 256; i++) p[i] = i;
for (let i = 0; i < 256; i++) {
    const r = (Math.random() * (256 - i)) | 0;
    const t = p[i]; p[i] = p[i + r]; p[i + r] = t;
    perm[i] = perm[i + 256] = p[i];
}

const grad3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
               [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
               [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];

function dot(g, x, y, z) {
    return g[0]*x + g[1]*y + g[2]*z;
}

function noise(xin, yin, zin) {
    let n0, n1, n2, n3;
    const F3 = 1.0/3.0;
    const s = (xin+yin+zin)*F3;
    const i = Math.floor(xin+s);
    const j = Math.floor(yin+s);
    const k = Math.floor(zin+s);
    const G3 = 1.0/6.0;
    const t = (i+j+k)*G3;
    const X0 = i-t;
    const Y0 = j-t;
    const Z0 = k-t;
    const x0 = xin-X0;
    const y0 = yin-Y0;
    const z0 = zin-Z0;
    let i1, j1, k1;
    let i2, j2, k2;
    if(x0>=y0) {
        if(y0>=z0) { i1=1; j1=0; k1=0; i2=1; j2=1; k2=0; }
        else if(x0>=z0) { i1=1; j1=0; k1=0; i2=1; j2=0; k2=1; }
        else { i1=0; j1=0; k1=1; i2=1; j2=0; k2=1; }
    } else {
        if(y0<z0) { i1=0; j1=0; k1=1; i2=0; j2=1; k2=1; }
        else if(x0<z0) { i1=0; j1=1; k1=0; i2=0; j2=1; k2=1; }
        else { i1=0; j1=1; k1=0; i2=1; j2=1; k2=0; }
    }
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2.0*G3;
    const y2 = y0 - j2 + 2.0*G3;
    const z2 = z0 - k2 + 2.0*G3;
    const x3 = x0 - 1.0 + 3.0*G3;
    const y3 = y0 - 1.0 + 3.0*G3;
    const z3 = z0 - 1.0 + 3.0*G3;
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    const gi0 = perm[ii+perm[jj+perm[kk]]] % 12;
    const gi1 = perm[ii+i1+perm[jj+j1+perm[kk+k1]]] % 12;
    const gi2 = perm[ii+i2+perm[jj+j2+perm[kk+k2]]] % 12;
    const gi3 = perm[ii+1+perm[jj+1+perm[kk+1]]] % 12;
    let t0 = 0.6 - x0*x0 - y0*y0 - z0*z0;
    if(t0<0) n0 = 0.0;
    else {
        t0 *= t0;
        n0 = t0 * t0 * dot(grad3[gi0], x0, y0, z0);
    }
    let t1 = 0.6 - x1*x1 - y1*y1 - z1*z1;
    if(t1<0) n1 = 0.0;
    else {
        t1 *= t1;
        n1 = t1 * t1 * dot(grad3[gi1], x1, y1, z1);
    }
    let t2 = 0.6 - x2*x2 - y2*y2 - z2*z2;
    if(t2<0) n2 = 0.0;
    else {
        t2 *= t2;
        n2 = t2 * t2 * dot(grad3[gi2], x2, y2, z2);
    }
    let t3 = 0.6 - x3*x3 - y3*y3 - z3*z3;
    if(t3<0) n3 = 0.0;
    else {
        t3 *= t3;
        n3 = t3 * t3 * dot(grad3[gi3], x3, y3, z3);
    }
    return 32.0*(n0 + n1 + n2 + n3);
}

class Particle {
    constructor() {
        this.reset();
        this.pos.x = Math.random() * width;
        this.pos.y = Math.random() * height;
    }

    reset() {
        this.pos = { x: Math.random() * width, y: Math.random() * height };
        this.prevPos = { x: this.pos.x, y: this.pos.y };
        this.vel = { x: 0, y: 0 };
        this.acc = { x: 0, y: 0 };
        this.maxSpeed = 2;
        this.hue = Math.random() * 60 + 200; // Blue-purple range
        this.alpha = 0;
        this.life = Math.random() * 200 + 100;
        this.age = 0;
    }

    update() {
        this.prevPos.x = this.pos.x;
        this.prevPos.y = this.pos.y;

        // Flow field
        const angle = noise(this.pos.x * noiseScale, this.pos.y * noiseScale, zOff) * Math.PI * 4;
        this.acc.x += Math.cos(angle) * 0.1;
        this.acc.y += Math.sin(angle) * 0.1;

        // Mouse interaction
        const dx = this.pos.x - mouse.x;
        const dy = this.pos.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 200) {
            const force = (200 - dist) / 200;
            this.acc.x += (dx / dist) * force * 0.5;
            this.acc.y += (dy / dist) * force * 0.5;
        }

        this.vel.x += this.acc.x;
        this.vel.y += this.acc.y;
        
        // Limit speed
        const speed = Math.sqrt(this.vel.x * this.vel.x + this.vel.y * this.vel.y);
        if (speed > this.maxSpeed) {
            this.vel.x = (this.vel.x / speed) * this.maxSpeed;
            this.vel.y = (this.vel.y / speed) * this.maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
        this.acc.x = 0;
        this.acc.y = 0;

        // Wrap around
        if (this.pos.x > width) { this.pos.x = 0; this.prevPos.x = 0; }
        if (this.pos.x < 0) { this.pos.x = width; this.prevPos.x = width; }
        if (this.pos.y > height) { this.pos.y = 0; this.prevPos.y = 0; }
        if (this.pos.y < 0) { this.pos.y = height; this.prevPos.y = height; }

        // Fade in/out
        this.age++;
        if (this.age < 50) this.alpha = this.age / 50;
        else if (this.age > this.life - 50) this.alpha = (this.life - this.age) / 50;
        
        if (this.age >= this.life) this.reset();
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.prevPos.x, this.prevPos.y);
        ctx.lineTo(this.pos.x, this.pos.y);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, ${this.alpha * 0.5})`;
        ctx.stroke();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#0f0f11';
    ctx.fillRect(0, 0, width, height);
}

function init() {
    resize();
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    animate();
}

function animate() {
    requestAnimationFrame(animate);
    
    // Trail effect
    ctx.fillStyle = 'rgba(15, 15, 17, 0.05)';
    ctx.fillRect(0, 0, width, height);

    zOff += timeScale;

    particles.forEach(p => {
        p.update();
        p.draw();
    });
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mousedown', () => {
    isMouseDown = true;
    particles.forEach(p => p.reset());
});
window.addEventListener('mouseup', () => {
    isMouseDown = false;
});
window.addEventListener('touchstart', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    isMouseDown = true;
});
window.addEventListener('touchend', () => {
    isMouseDown = false;
});

init();
