const canvas = document.getElementById('simulation');
const ctx = canvas.getContext('2d');
const rulesDisplay = document.getElementById('rules-display');
const resetButton = document.getElementById('reset');

const CONFIG = {
    particleCount: 1000,
    typeCount: 4,
    interactionRadius: 80,
    friction: 0.9,
    timeScale: 1.0,
    colors: ['#EF476F', '#FFD166', '#06D6A0', '#118AB2'] // Nice palette
};

let particles = [];
let rules = []; 

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

function generateRules() {
    rules = [];
    rulesDisplay.innerHTML = '';
    
    // Generate interaction matrix
    for (let i = 0; i < CONFIG.typeCount; i++) {
        rules[i] = [];
        for (let j = 0; j < CONFIG.typeCount; j++) {
            rules[i][j] = randomRange(-1, 1);
        }
    }
    
    // Visualize rules
    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `20px repeat(${CONFIG.typeCount}, 1fr)`;
    grid.style.gap = '2px';
    grid.style.marginTop = '10px';
    
    // Header
    grid.appendChild(document.createElement('div'));
    CONFIG.colors.forEach(c => {
        const d = document.createElement('div');
        d.className = 'color-dot';
        d.style.backgroundColor = c;
        d.style.width = '12px';
        d.style.height = '12px';
        d.style.borderRadius = '50%';
        d.style.margin = 'auto';
        grid.appendChild(d);
    });

    // Rows
    for (let i = 0; i < CONFIG.typeCount; i++) {
        const rowHeader = document.createElement('div');
        rowHeader.className = 'color-dot';
        rowHeader.style.backgroundColor = CONFIG.colors[i];
        rowHeader.style.width = '12px';
        rowHeader.style.height = '12px';
        rowHeader.style.borderRadius = '50%';
        rowHeader.style.margin = 'auto';
        grid.appendChild(rowHeader);

        for (let j = 0; j < CONFIG.typeCount; j++) {
            const cell = document.createElement('div');
            const val = rules[i][j];
            cell.style.height = '15px';
            cell.style.backgroundColor = val > 0 
                ? `rgba(6, 214, 160, ${Math.abs(val)})` 
                : `rgba(239, 71, 111, ${Math.abs(val)})`;
            cell.title = `Force: ${val.toFixed(2)}`;
            grid.appendChild(cell);
        }
    }
    rulesDisplay.appendChild(grid);
}

function initParticles() {
    particles = [];
    for (let i = 0; i < CONFIG.particleCount; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            vx: 0,
            vy: 0,
            type: Math.floor(Math.random() * CONFIG.typeCount)
        });
    }
}

// Force function
function getForce(r, g) {
    const beta = 0.3;
    if (r < beta) {
        return 1 - (r / beta); // Repulsion at close range
    } else if (beta < r && r < 1) {
        return g * (1 - Math.abs(2 * r - 1 - beta) / (1 - beta));
    }
    return 0;
}

function update() {
    // Trails
    ctx.fillStyle = 'rgba(17, 17, 17, 0.2)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        let fx = 0; 
        let fy = 0;

        for (let j = 0; j < particles.length; j++) {
            if (i === j) continue;
            const b = particles[j];
            
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            
            // Toroidal wrap
            if (dx > canvas.width * 0.5) dx -= canvas.width;
            if (dx < -canvas.width * 0.5) dx += canvas.width;
            if (dy > canvas.height * 0.5) dy -= canvas.height;
            if (dy < -canvas.height * 0.5) dy += canvas.height;
            
            const d2 = dx*dx + dy*dy;
            
            if (d2 > 0 && d2 < CONFIG.interactionRadius * CONFIG.interactionRadius) {
                const d = Math.sqrt(d2);
                const g = rules[a.type][b.type];
                
                const f = getForce(d / CONFIG.interactionRadius, g);
                
                fx += (f * dx / d);
                fy += (f * dy / d);
            }
        }

        a.vx = (a.vx * CONFIG.friction) + fx * 0.05;
        a.vy = (a.vy * CONFIG.friction) + fy * 0.05;
        
        a.x += a.vx * CONFIG.timeScale;
        a.y += a.vy * CONFIG.timeScale;
        
        // Wrap positions
        if (a.x <= 0) a.x += canvas.width;
        if (a.x >= canvas.width) a.x -= canvas.width;
        if (a.y <= 0) a.y += canvas.height;
        if (a.y >= canvas.height) a.y -= canvas.height;
        
        // Draw
        ctx.fillStyle = CONFIG.colors[a.type];
        ctx.fillRect(a.x, a.y, 2, 2);
    }
    
    requestAnimationFrame(update);
}

resetButton.addEventListener('click', () => {
    generateRules();
    // Optional: Re-randomize positions too? Or just rules?
    // Let's keep positions to see them react to new rules.
    // Actually, usually better to restart.
    // Let's just randomize rules.
    // But maybe scramble a bit?
    // Let's leave particles as is, it's fun to watch them reorganize.
});

generateRules();
initParticles();
update();
