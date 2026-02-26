/* Shadow Scripts - v0e-7un */

// Simple Noise Implementation
const Noise = (function() {
    const p = new Uint8Array(512);
    const permutation = [151,160,137,91,90,15,
        131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,
        190, 6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,
        88,237,149,56,87,174,20,125,136,171,168, 68,175,74,165,71,134,139,48,27,166,
        77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,
        102,143,54, 65,25,63,161, 1,216,80,73,209,76,132,187,208, 89,18,169,200,196,
        135,130,116,188,159,86,164,100,109,198,173,186, 3,64,52,217,226,250,124,123,
        5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,162,215,171,180,72,127,
        242,210,213,58,223,78,241,172,210,144,221,93,101,155,248, 172,210,144,221,93,
        101,155,248, 92,210,144,221,93,101,155,248, 149,8,71,134,139,48,27,166,
        77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,
        102,143,54, 65,25,63,161, 1,216,80,73,209,76,132,187,208, 89,18,169,200,196,
        135,130,116,188,159,86,164,100,109,198,173,186, 3,64,52,217,226,250,124,123,
        5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,162,215,171,180,72,127,
        242,210,213,58,223,78,241,172,210,144,221,93,101,155,248, 172,210,144,221,93,
        101,155,248, 92,210,144,221,93,101,155,248
    ];
    for (let i = 0; i < 256; i++) p[i] = p[i + 256] = permutation[i];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(t, a, b) { return a + t * (b - a); }
    function grad(hash, x, y, z) {
        const h = hash & 15;
        const u = h < 8 ? x : y;
        const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    return function(x, y, z = 0) {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const Z = Math.floor(z) & 255;
        x -= Math.floor(x);
        y -= Math.floor(y);
        z -= Math.floor(z);
        const u = fade(x);
        const v = fade(y);
        const w = fade(z);
        const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
        const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;

        return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z),
                                     grad(p[BA], x - 1, y, z)),
                             lerp(u, grad(p[AB], x, y - 1, z),
                                     grad(p[BB], x - 1, y - 1, z))),
                     lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1),
                                     grad(p[BA + 1], x - 1, y, z - 1)),
                             lerp(u, grad(p[AB + 1], x, y - 1, z - 1),
                                     grad(p[BB + 1], x - 1, y - 1, z - 1))));
    };
})();

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
let width, height;

const particles = [];
const particleCount = 200;
const flowScale = 0.005;
const timeScale = 0.0001;
let zOffset = 0;

const mouse = { x: -100, y: -100, active: false };

class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.prevX = this.x;
        this.prevY = this.y;
        this.vx = 0;
        this.vy = 0;
        this.life = 0;
        this.maxLife = 100 + Math.random() * 200;
        this.hue = 220 + Math.random() * 40;
        this.sat = 10 + Math.random() * 20;
        this.val = 30 + Math.random() * 50;
    }

    update() {
        this.prevX = this.x;
        this.prevY = this.y;

        const noiseVal = Noise(this.x * flowScale, this.y * flowScale, zOffset);
        const angle = noiseVal * Math.PI * 4;
        
        this.vx += Math.cos(angle) * 0.2;
        this.vy += Math.sin(angle) * 0.2;
        
        // Mouse influence
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                const force = (150 - dist) / 150;
                this.vx += (dx / dist) * force * 0.5;
                this.vy += (dy / dist) * force * 0.5;
            }
        }

        this.vx *= 0.95;
        this.vy *= 0.95;
        this.x += this.vx;
        this.y += this.vy;

        this.life++;
        if (this.life > this.maxLife || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.init();
        }
    }

    draw() {
        const opacity = Math.sin((this.life / this.maxLife) * Math.PI) * 0.2;
        ctx.strokeStyle = `hsla(${this.hue}, ${this.sat}%, ${this.val}%, ${opacity})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.prevX, this.prevY);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);
    
    particles.length = 0;
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Semi-transparent overlay for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.02)';
    ctx.fillRect(0, 0, width, height);

    zOffset += timeScale;

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mousedown', () => mouse.active = true);
window.addEventListener('mouseup', () => mouse.active = false);

resize();
animate();
