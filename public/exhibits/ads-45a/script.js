const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const windStrengthInput = document.getElementById('windStrength');
const particleCountInput = document.getElementById('particleCount');
const resetBtn = document.getElementById('resetBtn');

let width, height;
let particles = [];
let windStrength = 50;
let particleCount = 800;
let noiseScale = 0.005;
let zOff = 0;
let animationFrameId;

// --- Simplex Noise Implementation (Simplified) ---
const SimplexNoise = (function() {
    const F3 = 1.0 / 3.0;
    const G3 = 1.0 / 6.0;
    const p = new Uint8Array(256);
    const perm = new Uint8Array(512);
    const permMod12 = new Uint8Array(512);
    const grad3 = new Float32Array([1,1,0, -1,1,0, 1,-1,0, -1,-1,0, 1,0,1, -1,0,1, 1,0,-1, -1,0,-1, 0,1,1, 0,-1,1, 0,1,-1, 0,-1,-1]);

    for (let i = 0; i < 256; i++) {
        p[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < 512; i++) {
        perm[i] = p[i & 255];
        permMod12[i] = perm[i] % 12;
    }

    return {
        noise3D: function(xin, yin, zin) {
            let n0, n1, n2, n3;
            const s = (xin + yin + zin) * F3;
            const i = Math.floor(xin + s);
            const j = Math.floor(yin + s);
            const k = Math.floor(zin + s);
            const t = (i + j + k) * G3;
            const X0 = i - t;
            const Y0 = j - t;
            const Z0 = k - t;
            const x0 = xin - X0;
            const y0 = yin - Y0;
            const z0 = zin - Z0;

            let i1, j1, k1;
            let i2, j2, k2;

            if (x0 >= y0) {
                if (y0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=1; k2=0; }
                else if (x0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=0; k2=1; }
                else { i1=0; j1=0; k1=1; i2=1; j2=0; k2=1; }
            } else {
                if (y0 < z0) { i1=0; j1=0; k1=1; i2=0; j2=1; k2=1; }
                else if (x0 < z0) { i1=0; j1=1; k1=0; i2=0; j2=1; k2=1; }
                else { i1=0; j1=1; k1=0; i2=1; j2=1; k2=0; }
            }

            const x1 = x0 - i1 + G3;
            const y1 = y0 - j1 + G3;
            const z1 = z0 - k1 + G3;
            const x2 = x0 - i2 + 2.0 * G3;
            const y2 = y0 - j2 + 2.0 * G3;
            const z2 = z0 - k2 + 2.0 * G3;
            const x3 = x0 - 1.0 + 3.0 * G3;
            const y3 = y0 - 1.0 + 3.0 * G3;
            const z3 = z0 - 1.0 + 3.0 * G3;

            const ii = i & 255;
            const jj = j & 255;
            const kk = k & 255;

            let t0 = 0.6 - x0*x0 - y0*y0 - z0*z0;
            if (t0 < 0) n0 = 0.0;
            else {
                const gi0 = permMod12[ii+perm[jj+perm[kk]]] * 3;
                t0 *= t0;
                n0 = t0 * t0 * (grad3[gi0]*x0 + grad3[gi0+1]*y0 + grad3[gi0+2]*z0);
            }

            let t1 = 0.6 - x1*x1 - y1*y1 - z1*z1;
            if (t1 < 0) n1 = 0.0;
            else {
                const gi1 = permMod12[ii+i1+perm[jj+j1+perm[kk+k1]]] * 3;
                t1 *= t1;
                n1 = t1 * t1 * (grad3[gi1]*x1 + grad3[gi1+1]*y1 + grad3[gi1+2]*z1);
            }

            let t2 = 0.6 - x2*x2 - y2*y2 - z2*z2;
            if (t2 < 0) n2 = 0.0;
            else {
                const gi2 = permMod12[ii+i2+perm[jj+j2+perm[kk+k2]]] * 3;
                t2 *= t2;
                n2 = t2 * t2 * (grad3[gi2]*x2 + grad3[gi2+1]*y2 + grad3[gi2+2]*z2);
            }

            let t3 = 0.6 - x3*x3 - y3*y3 - z3*z3;
            if (t3 < 0) n3 = 0.0;
            else {
                const gi3 = permMod12[ii+1+perm[jj+1+perm[kk+1]]] * 3;
                t3 *= t3;
                n3 = t3 * t3 * (grad3[gi3]*x3 + grad3[gi3+1]*y3 + grad3[gi3+2]*z3);
            }

            return 32.0 * (n0 + n1 + n2 + n3);
        }
    };
})();


class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.history = [];
        this.maxHistory = 10 + Math.random() * 20;
        this.color = `hsl(${Math.random() * 60 + 180}, 70%, 50%)`;
        this.baseSpeed = Math.random() * 1 + 0.5;
        this.size = Math.random() * 2 + 1;
    }

    update() {
        // Use Simplex Noise
        const angle = SimplexNoise.noise3D(this.x * noiseScale, this.y * noiseScale, zOff) * Math.PI * 4;
        
        // Wind influence
        const windX = Math.cos(angle) * (windStrength / 20);
        const windY = Math.sin(angle) * (windStrength / 20);

        this.vx += windX * 0.1;
        this.vy += windY * 0.1;

        // Friction and speed limit
        this.vx *= 0.95;
        this.vy *= 0.95;
        
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const maxSpeed = this.baseSpeed * (windStrength / 20 + 1);
        
        if (speed > maxSpeed) {
            this.vx = (this.vx / speed) * maxSpeed;
            this.vy = (this.vy / speed) * maxSpeed;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < 0) { this.x = width; this.history = []; }
        if (this.x > width) { this.x = 0; this.history = []; }
        if (this.y < 0) { this.y = height; this.history = []; }
        if (this.y > height) { this.y = 0; this.history = []; }

        // History for trails
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
    }

    draw() {
        ctx.beginPath();
        if (this.history.length > 1) {
            ctx.moveTo(this.history[0].x, this.history[0].y);
            for (let i = 1; i < this.history.length; i++) {
                ctx.lineTo(this.history[i].x, this.history[i].y);
            }
        } else {
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(this.x + 0.5, this.y + 0.5);
        }
        
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.size / 2;
        ctx.stroke();
    }
}

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    // Resize particles array but try to reuse existing ones if possible to avoid GC spike
    // But for simplicity in this exhibit, we'll just rebuild
    const oldParticles = particles;
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        if (i < oldParticles.length) {
            particles.push(oldParticles[i]);
            // Ensure bounds
            if (particles[i].x > width || particles[i].y > height) particles[i].reset();
        } else {
            particles.push(new Particle());
        }
    }
    
    // Trim if count reduced
    if (particles.length > particleCount) {
        particles.length = particleCount;
    }
}

function animate() {
    // Fade out effect
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)'; // Slightly more trail fade
    ctx.fillRect(0, 0, width, height);

    zOff += 0.003; // Time evolution

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    animationFrameId = requestAnimationFrame(animate);
}

window.addEventListener('resize', init);

windStrengthInput.addEventListener('input', (e) => {
    windStrength = parseInt(e.target.value);
});

particleCountInput.addEventListener('input', (e) => {
    particleCount = parseInt(e.target.value);
    init(); // Re-init to update count
});

resetBtn.addEventListener('click', () => {
    windStrength = 50;
    particleCount = 800;
    windStrengthInput.value = 50;
    particleCountInput.value = 800;
    init();
});

// Initial startup
width = canvas.width = window.innerWidth;
height = canvas.height = window.innerHeight;
for (let i = 0; i < particleCount; i++) {
    particles.push(new Particle());
}
animate();
