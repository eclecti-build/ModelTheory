// Simplex Noise implementation
// Ported from https://github.com/joshforisha/simplex-noise-js
// and optimized for this exhibit.

const fastFloor = (x) => Math.floor(x) | 0;

class SimplexNoise {
    constructor(random = Math.random) {
        this.p = new Uint8Array(256);
        this.perm = new Uint8Array(512);
        this.permMod12 = new Uint8Array(512);

        for (let i = 0; i < 256; i++) {
            this.p[i] = fastFloor(random() * 256);
        }

        for (let i = 0; i < 512; i++) {
            this.perm[i] = this.p[i & 255];
            this.permMod12[i] = this.perm[i] % 12;
        }

        this.grad3 = new Float32Array([
            1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
            1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
            0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1
        ]);
    }

    noise2D(xin, yin) {
        const permMod12 = this.permMod12;
        const perm = this.perm;
        const grad3 = this.grad3;
        let n0 = 0, n1 = 0, n2 = 0; // Noise contributions from the three corners

        // Skew the input space to determine which simplex cell we're in
        const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
        const s = (xin + yin) * F2; // Hairy factor for 2D
        const i = fastFloor(xin + s);
        const j = fastFloor(yin + s);

        const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
        const t = (i + j) * G2;
        const X0 = i - t; // Unskew the cell origin back to (x,y) space
        const Y0 = j - t;
        const x0 = xin - X0; // The x,y distances from the cell origin
        const y0 = yin - Y0;

        // For the 2D case, the simplex shape is an equilateral triangle.
        // Determine which simplex we are in.
        let i1, j1; // Offsets for second (middle) corner of simplex in (i,j) coords
        if (x0 > y0) {
            i1 = 1; j1 = 0;
        } else {
            i1 = 0; j1 = 1;
        }

        // A step of (1,0) in (i,j) means a step of (1-c,-c) in (x,y), and
        // a step of (0,1) in (i,j) means a step of (-c,1-c) in (x,y), where
        // c = (3-sqrt(3))/6

        const x1 = x0 - i1 + G2; // Offsets for middle corner in (x,y) unskewed coords
        const y1 = y0 - j1 + G2;
        const x2 = x0 - 1.0 + 2.0 * G2; // Offsets for last corner in (x,y) unskewed coords
        const y2 = y0 - 1.0 + 2.0 * G2;

        // Work out the hashed gradient indices of the three simplex corners
        const ii = i & 255;
        const jj = j & 255;

        // Calculate the contribution from the three corners
        let t0 = 0.5 - x0 * x0 - y0 * y0;
        if (t0 >= 0) {
            const gi0 = permMod12[ii + perm[jj]] * 3;
            t0 *= t0;
            n0 = t0 * t0 * (grad3[gi0] * x0 + grad3[gi0 + 1] * y0);
        }

        let t1 = 0.5 - x1 * x1 - y1 * y1;
        if (t1 >= 0) {
            const gi1 = permMod12[ii + i1 + perm[jj + j1]] * 3;
            t1 *= t1;
            n1 = t1 * t1 * (grad3[gi1] * x1 + grad3[gi1 + 1] * y1);
        }

        let t2 = 0.5 - x2 * x2 - y2 * y2;
        if (t2 >= 0) {
            const gi2 = permMod12[ii + 1 + perm[jj + 1]] * 3;
            t2 *= t2;
            n2 = t2 * t2 * (grad3[gi2] * x2 + grad3[gi2 + 1] * y2);
        }

        // Add contributions from each corner to get the final noise value.
        // The result is scaled to return values in the interval [-1,1].
        return 70.0 * (n0 + n1 + n2);
    }
}

// -----------------------------------------------------------------------------

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimization: no alpha channel on canvas itself

let width, height;
let particles = [];
let noise = new SimplexNoise();
let time = 0;
const mouse = { x: -1000, y: -1000, active: false };

// Configuration
const PARTICLE_COUNT = 1500;
const NOISE_SCALE = 0.003;
const TIME_SPEED = 0.002;
const MOUSE_RADIUS = 150;
const MOUSE_FORCE = 0.5;

class Particle {
    constructor() {
        this.reset(true);
    }

    reset(randomStart = false) {
        this.x = randomStart ? Math.random() * width : Math.random() * width;
        this.y = randomStart ? Math.random() * height : Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 100 + 50;
        this.age = 0;
        // Generate a color based on position or random
        // Using hsl for easier color manipulation
        // Hue: Blue/Purple range (200-280)
        this.hue = 200 + Math.random() * 80;
        this.lightness = 50 + Math.random() * 30;
        this.size = Math.random() * 2 + 0.5;
    }

    update() {
        // Calculate noise value at current position
        // 3rd dimension is time
        const n = noise.noise2D(this.x * NOISE_SCALE, this.y * NOISE_SCALE + time * 0.1);
        const angle = n * Math.PI * 2;

        // Apply force from flow field
        this.vx += Math.cos(angle) * 0.1;
        this.vy += Math.sin(angle) * 0.1;

        // Apply friction
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Apply mouse interaction
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < MOUSE_RADIUS) {
                // Repel
                const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
                const angleToMouse = Math.atan2(dy, dx);
                this.vx += Math.cos(angleToMouse) * force * MOUSE_FORCE;
                this.vy += Math.sin(angleToMouse) * force * MOUSE_FORCE;
                
                // Change color near mouse
                this.hue = (this.hue + 5) % 360; 
            }
        }

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Age particle
        this.age++;

        // Reset if dead or out of bounds (with some margin)
        if (this.age > this.life || 
            this.x < -50 || this.x > width + 50 || 
            this.y < -50 || this.y > height + 50) {
            this.reset();
        }
    }

    draw(ctx) {
        const alpha = 1 - (this.age / this.life);
        ctx.fillStyle = `hsla(${this.hue}, 80%, ${this.lightness}%, ${alpha})`;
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
    
    // Re-initialize particles if needed, or just let them be
    if (particles.length === 0) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            particles.push(new Particle());
        }
    }
}

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)'; // Matches bg color with low opacity
    ctx.fillRect(0, 0, width, height);

    time += TIME_SPEED;

    particles.forEach(p => {
        p.update();
        p.draw(ctx);
    });

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mouseleave', () => {
    mouse.active = false;
});
window.addEventListener('touchmove', (e) => {
    e.preventDefault(); // Prevent scrolling
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });
window.addEventListener('touchend', () => {
    mouse.active = false;
});

// Init
resize();
animate();
