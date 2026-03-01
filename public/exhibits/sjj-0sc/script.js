const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Configuration
const config = {
    particleCount: 1500,
    typeCount: 6,
    interactionRadius: 80,
    velocityDamping: 0.5,
    dt: 0.1,
};

let width = window.innerWidth;
let height = window.innerHeight;
canvas.width = width;
canvas.height = height;

// State
let particles = [];
let rules = []; 
const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22'];

function randomizeRules() {
    rules = [];
    for (let i = 0; i < config.typeCount; i++) {
        rules[i] = [];
        for (let j = 0; j < config.typeCount; j++) {
            rules[i][j] = (Math.random() * 2 - 1);
        }
    }
}

function createParticles() {
    particles = [];
    for (let i = 0; i < config.particleCount; i++) {
        particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: 0,
            vy: 0,
            fx: 0, 
            fy: 0,
            type: Math.floor(Math.random() * config.typeCount)
        });
    }
    document.getElementById('particle-count-val').textContent = config.particleCount;
}

function loop() {
    // 1. Build Grid
    const gridSize = config.interactionRadius;
    const cols = Math.ceil(width / gridSize);
    const rows = Math.ceil(height / gridSize);
    const grid = new Array(cols * rows).fill(null).map(() => []);

    for (const p of particles) {
        let col = Math.floor(p.x / gridSize);
        let row = Math.floor(p.y / gridSize);
        if (col < 0) col = 0; if (col >= cols) col = cols - 1;
        if (row < 0) row = 0; if (row >= rows) row = rows - 1;
        grid[row * cols + col].push(p);
    }

    // 2. Compute Forces
    for (const p1 of particles) {
        p1.fx = 0;
        p1.fy = 0;
        
        const col = Math.floor(p1.x / gridSize);
        const row = Math.floor(p1.y / gridSize);

        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                let neighborCol = col + x;
                let neighborRow = row + y;
                
                let wrapX = 0;
                let wrapY = 0;

                if (neighborCol < 0) { neighborCol = cols - 1; wrapX = -width; }
                else if (neighborCol >= cols) { neighborCol = 0; wrapX = width; }

                if (neighborRow < 0) { neighborRow = rows - 1; wrapY = -height; }
                else if (neighborRow >= rows) { neighborRow = 0; wrapY = height; }

                const index = neighborRow * cols + neighborCol;
                // grid[index] is guaranteed to exist due to init
                if (grid[index]) {
                    for (const p2 of grid[index]) {
                        if (p1 === p2) continue;

                        let dx = p2.x + wrapX - p1.x;
                        let dy = p2.y + wrapY - p1.y;

                        if (Math.abs(dx) > config.interactionRadius || Math.abs(dy) > config.interactionRadius) continue;

                        const distSq = dx * dx + dy * dy;

                        if (distSq > 0 && distSq < config.interactionRadius * config.interactionRadius) {
                            const dist = Math.sqrt(distSq);
                            const forceVal = rules[p1.type][p2.type];
                            
                            let f = 0;
                            if (dist < 20) {
                                f = (dist - 20) * -2; 
                            } else {
                                f = forceVal * (1 - Math.abs(2 * dist - config.interactionRadius - 20) / (config.interactionRadius - 20)); 
                            }

                            p1.fx += (dx / dist) * f;
                            p1.fy += (dy / dist) * f;
                        }
                    }
                }
            }
        }
    }

    // 3. Update Physics
    for (const p of particles) {
        p.vx = (p.vx + p.fx) * config.velocityDamping;
        p.vy = (p.vy + p.fy) * config.velocityDamping;
        
        p.x += p.vx * config.dt;
        p.y += p.vy * config.dt;

        if (p.x < 0) p.x += width;
        if (p.x >= width) p.x -= width;
        if (p.y < 0) p.y += height;
        if (p.y >= height) p.y -= height;
    }

    // 4. Draw
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);

    for (const p of particles) {
        ctx.fillStyle = colors[p.type];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }

    requestAnimationFrame(loop);
}

// Events
window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
});

document.getElementById('reset').addEventListener('click', () => {
    randomizeRules();
    createParticles();
});

document.getElementById('particle-count').addEventListener('input', (e) => {
    config.particleCount = parseInt(e.target.value);
    createParticles();
});

// Init
randomizeRules();
createParticles();
loop();
