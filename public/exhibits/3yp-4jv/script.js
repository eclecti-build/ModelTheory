// Particle Life Simulation

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const particleCountInput = document.getElementById('particle-count');
const particleCountVal = document.getElementById('particle-count-val');
const resetButton = document.getElementById('reset');

let width, height;
let particles = [];
let rule = [];
const numTypes = 6;
const colors = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];
const rMax = 80;
const friction = 0.5;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function random() {
    return Math.random();
}

function createRule() {
    rule = [];
    for (let i = 0; i < numTypes; i++) {
        rule[i] = [];
        for (let j = 0; j < numTypes; j++) {
            rule[i][j] = (random() * 2 - 1) * 0.5; 
        }
    }
}

function initParticles() {
    const count = parseInt(particleCountInput.value);
    particleCountVal.innerText = count;
    particles = [];
    for (let i = 0; i < count; i++) {
        particles.push({
            x: random() * width,
            y: random() * height,
            vx: 0,
            vy: 0,
            color: Math.floor(random() * numTypes)
        });
    }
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
            
            if (dx > width * 0.5) dx -= width;
            if (dx < -width * 0.5) dx += width;
            if (dy > height * 0.5) dy -= height;
            if (dy < -height * 0.5) dy += height;
            
            const d = Math.sqrt(dx*dx + dy*dy);
            
            if (d > 0 && d < rMax) {
                let F = 0;
                // Repulsion at close range
                if (d < 20) {
                    F = 2 * (1 - d/20); 
                    // Push away: Force is positive relative to direction away from b.
                    // Vector b->a is (dx, dy).
                    // We want to increase distance.
                    // So we add to velocity in direction (dx, dy).
                    fx += (F * dx) / d; // normalized direction * magnitude
                    fy += (F * dy) / d;
                } else {
                    // Interaction
                    const g = rule[a.color][b.color];
                    // g > 0 attraction.
                    // We want force towards b.
                    // Vector a->b is (-dx, -dy).
                    // So we add to velocity in direction (-dx, -dy).
                    // F magnitude = g * (1 - d/rMax).
                    // Wait, standard convention: positive g is attraction.
                    // So we want to pull a towards b.
                    // Force vector = (g * factor) * normalized(b-a)
                    //              = (g * factor) * (-dx/d, -dy/d)
                    
                    // But if g < 0 (repulsion), we want to push away.
                    // Force vector = (g * factor) * normalized(b-a) 
                    //              = (negative) * (towards b) = (away from b)
                    
                    // So F = g * (1 - d/rMax) / d
                    // vx += F * -dx
                    // vy += F * -dy
                    
                    // Let's verify:
                    // If g=1, d=40, rMax=80. Factor = 0.5.
                    // We want to move towards b. (-dx, -dy).
                    // formula: F * -dx = (0.5/40) * -dx. Correct direction.
                    
                    F = g * (1 - Math.abs(2 * d / rMax - 1)) / d; 
                    // Or standard: F = g * 1/d? No, stick to simple linear falloff.
                    F = g * (1 - d/rMax) / d; 
                    
                    fx += (F * -dx);
                    fy += (F * -dy);
                }
            }
        }
        
        a.vx = (a.vx + fx) * 0.5;
        a.vy = (a.vy + fy) * 0.5;
        
        a.x += a.vx;
        a.y += a.vy;
        
        if (a.x <= 0) a.x += width;
        if (a.x >= width) a.x -= width;
        if (a.y <= 0) a.y += height;
        if (a.y >= height) a.y -= height;
    }
}

function draw() {
    // Clear with low opacity for trails
    ctx.fillStyle = 'rgba(13, 13, 13, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.fillStyle = colors[p.color];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

// Controls
particleCountInput.addEventListener('input', (e) => {
    particleCountVal.innerText = e.target.value;
    // Debounce or just re-init? 
    // Re-init is fast enough for 1000 particles usually.
    initParticles();
});

resetButton.addEventListener('click', () => {
    createRule();
    // Maybe verify visuals?
    // Let's re-randomize particles too for fresh start.
    initParticles();
});

// Start
createRule();
initParticles();
loop();
