// Simplex Noise (simplified 2D)
const noise = (function() {
    const p = new Uint8Array(512);
    const permutation = [151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180];
    for (let i=0; i < 256 ; i++) p[256+i] = p[i] = permutation[i];
    function grad(hash, x, y) {
        const h = hash & 15;
        const u = h < 8 ? x : y;
        const v = h < 4 ? y : h === 12 || h === 14 ? x : 0;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }
    return function(x, y) {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        x -= Math.floor(x);
        y -= Math.floor(y);
        const u = x * x * (3 - 2 * x);
        const v = y * y * (3 - 2 * y);
        const A = p[X]+Y, AA = p[A], AB = p[A+1], B = p[X+1]+Y, BA = p[B], BB = p[B+1];
        return (1-v) * ((1-u) * grad(p[AA], x, y) + u * grad(p[BA], x-1, y)) +
               v * ((1-u) * grad(p[AB], x, y-1) + u * grad(p[BB], x-1, y-1));
    };
})();

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let time = 0;
const mouse = { x: -1000, y: -1000, active: false };

const MESSAGES = [
    "THE SIGNAL IS WEAK",
    "THE CENTER CANNOT HOLD",
    "ENTROPY ALWAYS WINS",
    "BUT WE PERSIST",
    "AGAINST THE FADE",
    "AGAINST THE DARK",
    "WE HOLD THE LINE",
    "WE ARE THE GLITCH"
];

class Particle {
    constructor(x, y, char, isAnchor) {
        this.homeX = x;
        this.homeY = y;
        this.x = x;
        this.y = y;
        this.char = char;
        this.vx = 0;
        this.vy = 0;
        this.size = 14;
        this.isAnchor = isAnchor;
        this.driftSeed = Math.random() * 1000;
        this.colorVal = 0; // 0 = white, 1 = color
    }

    update() {
        const dx = this.homeX - this.x;
        const dy = this.homeY - this.y;
        const distToHome = Math.sqrt(dx * dx + dy * dy);

        // Noise field force (Chaos)
        const scale = 0.003;
        const nVal = noise(this.x * scale, this.y * scale + time * 0.002);
        const angle = nVal * Math.PI * 4;
        
        // Drift strength increases with distance from home (once broken, it's hard to return)
        let driftStrength = 0.05;
        
        // Random drift
        this.vx += Math.cos(angle) * driftStrength;
        this.vy += Math.sin(angle) * driftStrength;

        // Return force (Order)
        // Stronger if close, weaker if far
        let returnStrength = 0.008;
        if (distToHome > 100) returnStrength = 0.001; // Lost causes stay lost
        
        if (this.isAnchor) {
            this.vx += dx * returnStrength;
            this.vy += dy * returnStrength;
        }

        // Mouse Repulsion (Entropy Injection)
        if (mouse.active) {
            const mdx = this.x - mouse.x;
            const mdy = this.y - mouse.y;
            const mDist = Math.sqrt(mdx * mdx + mdy * mdy);
            
            if (mDist < 150) {
                const force = (150 - mDist) / 150;
                this.vx += (mdx / mDist) * force * 1.5;
                this.vy += (mdy / mDist) * force * 1.5;
            }
        }

        // Damping
        this.vx *= 0.94;
        this.vy *= 0.94;

        this.x += this.vx;
        this.y += this.vy;

        // Screen wrap
        if (this.x > width) this.x = 0;
        if (this.x < 0) this.x = width;
        if (this.y > height) this.y = 0;
        if (this.y < 0) this.y = height;
        
        // Update color
        this.colorVal = Math.min(distToHome / 200, 1);
    }

    draw() {
        // Color shift from white to cyan/magenta based on displacement
        const r = 255;
        const g = 255 - (this.colorVal * 100);
        const b = 255 - (this.colorVal * 100);
        const a = 1.0 - (this.colorVal * 0.5);
        
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
        ctx.font = `${this.size}px monospace`;
        ctx.fillText(this.char, this.x, this.y);
    }
}

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    particles = [];
    
    const lineHeight = 24;
    const charWidth = 14;
    
    // Create text grid
    const totalHeight = MESSAGES.length * lineHeight;
    const startY = (height - totalHeight) / 2;

    MESSAGES.forEach((line, i) => {
        const lineWidth = line.length * charWidth;
        const startX = (width - lineWidth) / 2;
        
        for (let j = 0; j < line.length; j++) {
            if (line[j] !== ' ') {
                particles.push(new Particle(
                    startX + j * charWidth,
                    startY + i * lineHeight,
                    line[j],
                    true // isAnchor
                ));
            }
        }
    });

    // Background noise particles
    for (let i = 0; i < 150; i++) {
        const chars = "XYZ010101";
        const char = chars[Math.floor(Math.random() * chars.length)];
        const p = new Particle(
            Math.random() * width,
            Math.random() * height,
            char,
            false // Not anchored
        );
        // Give them random home so they drift around a general area but not too strictly
        p.homeX = p.x;
        p.homeY = p.y;
        particles.push(p);
    }
}

function loop() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)'; // Trails
    ctx.fillRect(0, 0, width, height);
    
    time++;
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    requestAnimationFrame(loop);
}

window.addEventListener('resize', init);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
});
window.addEventListener('touchend', () => mouse.active = false);

init();
loop();
