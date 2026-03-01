// Constants
const CANVAS = document.getElementById('canvas');
const CTX = CANVAS.getContext('2d');
const CONTROL_COUNT = document.getElementById('particle-count');
const DISPLAY_COUNT = document.getElementById('particle-count-display');
const RESET_BTN = document.getElementById('reset-btn');

let particles = [];
let rules = []; 
const PARTICLE_TYPES = 6; 
const COLORS = ['#F44336', '#9C27B0', '#3F51B5', '#03A9F4', '#009688', '#8BC34A'];
const R_MAX = 80; 

function random(min, max) {
    return Math.random() * (max - min) + min;
}

function createRules() {
    rules = [];
    for (let i = 0; i < PARTICLE_TYPES; i++) {
        rules[i] = [];
        for (let j = 0; j < PARTICLE_TYPES; j++) {
            rules[i][j] = random(-0.5, 0.5);
        }
    }
}

function createParticle(x, y, type) {
    return {
        x: x || random(0, CANVAS.width),
        y: y || random(0, CANVAS.height),
        vx: 0,
        vy: 0,
        color: COLORS[type],
        type: type
    };
}

function update() {
    for (let i = 0; i < particles.length; i++) {
        let fx = 0;
        let fy = 0;
        const a = particles[i];

        for (let j = 0; j < particles.length; j++) {
            if (i === j) continue;
            const b = particles[j];

            let dx = a.x - b.x;
            let dy = a.y - b.y;

            if (dx > CANVAS.width * 0.5) dx -= CANVAS.width;
            if (dx < -CANVAS.width * 0.5) dx += CANVAS.width;
            if (dy > CANVAS.height * 0.5) dy -= CANVAS.height;
            if (dy < -CANVAS.height * 0.5) dy += CANVAS.height;

            const d = Math.sqrt(dx * dx + dy * dy);

            if (d > 0 && d < R_MAX) {
                const force = rules[a.type][b.type]; 
                // Force calculation:
                // If force > 0 (attraction), we want 'a' to move towards 'b'.
                // Vector a->b is (-dx, -dy).
                // So we want fx to be proportional to -dx if force > 0.
                // My code: fx += (dx/d) * F.
                // If dx > 0 (a is right of b), and F > 0, fx > 0 (push right, away from b).
                // So positive force = repulsion.
                // Let's invert F to make positive = attraction.
                
                const F = -force * (1 - d/R_MAX); 
                fx += (dx / d) * F;
                fy += (dy / d) * F;
            }
        }

        a.vx = (a.vx + fx) * 0.5;
        a.vy = (a.vy + fy) * 0.5;
        a.x += a.vx;
        a.y += a.vy;

        if (a.x < 0) a.x += CANVAS.width;
        if (a.x > CANVAS.width) a.x -= CANVAS.width;
        if (a.y < 0) a.y += CANVAS.height;
        if (a.y > CANVAS.height) a.y -= CANVAS.height;
    }
}

function draw() {
    CTX.fillStyle = 'rgba(26, 26, 26, 0.2)';
    CTX.fillRect(0, 0, CANVAS.width, CANVAS.height);

    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        CTX.fillStyle = p.color;
        CTX.beginPath();
        CTX.arc(p.x, p.y, 2, 0, Math.PI * 2);
        CTX.fill();
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', () => {
    CANVAS.width = window.innerWidth;
    CANVAS.height = window.innerHeight;
});

CONTROL_COUNT.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    const current = particles.length;
    if (val > current) {
        for (let i = 0; i < val - current; i++) {
            const type = Math.floor(random(0, PARTICLE_TYPES));
            particles.push(createParticle(null, null, type));
        }
    } else {
        particles.length = val;
    }
    DISPLAY_COUNT.textContent = particles.length;
});

RESET_BTN.addEventListener('click', () => {
    createRules();
    // Scatter slightly
    particles.forEach(p => {
        p.vx += random(-2, 2);
        p.vy += random(-2, 2);
    });
});

// Init
CANVAS.width = window.innerWidth;
CANVAS.height = window.innerHeight;
createRules();

particles = [];
for(let i=0; i<1000; i++) {
    const type = Math.floor(random(0, PARTICLE_TYPES));
    particles.push(createParticle(null, null, type));
}
DISPLAY_COUNT.textContent = particles.length;

loop();
