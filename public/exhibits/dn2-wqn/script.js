const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const cellCountEl = document.getElementById('cellCount');
const generationEl = document.getElementById('generation');
const resetBtn = document.getElementById('resetBtn');

let width, height;
let cells = [];
let nutrients = [];
let generation = 0;
let mouse = { x: -1000, y: -1000, down: false };

const CONFIG = {
    cellInitialCount: 40,
    nutrientCount: 150,
    maxCells: 300,
    energyDecay: 0.002,
    reproEnergy: 0.8,
    nutrientEnergy: 0.2,
    cellRadiusBase: 3,
    speedBase: 1.5,
    interactionRadius: 80
};

class Cell {
    constructor(x, y, color, dna = {}) {
        this.x = x || Math.random() * width;
        this.y = y || Math.random() * height;
        this.vx = (Math.random() - 0.5) * CONFIG.speedBase;
        this.vy = (Math.random() - 0.5) * CONFIG.speedBase;
        this.energy = 0.5 + Math.random() * 0.5;
        this.color = color || `hsl(${Math.random() * 360}, 70%, 60%)`;
        this.radius = CONFIG.cellInitialCount;
        this.age = 0;
        this.dna = {
            speed: dna.speed || 0.8 + Math.random() * 0.4,
            attraction: dna.attraction || (Math.random() - 0.5) * 2,
            size: dna.size || 0.8 + Math.random() * 0.4
        };
    }

    update() {
        this.age++;
        this.energy -= CONFIG.energyDecay * this.dna.speed;

        // Steering
        this.x += this.vx * this.dna.speed;
        this.y += this.vy * this.dna.speed;

        // Boundaries
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Friction
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Mouse interaction
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < CONFIG.interactionRadius) {
            const force = (CONFIG.interactionRadius - dist) / CONFIG.interactionRadius;
            if (mouse.down) {
                this.vx -= dx * force * 0.05;
                this.vy -= dy * force * 0.05;
            } else {
                this.vx += dx * force * 0.01;
                this.vy += dy * force * 0.01;
            }
        }
    }

    draw() {
        const r = CONFIG.cellRadiusBase * this.dna.size * (0.5 + this.energy * 0.5);
        ctx.beginPath();
        ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = 0.6 + this.energy * 0.4;
        ctx.fill();
        
        // Aura
        ctx.beginPath();
        ctx.arc(this.x, this.y, r * 2, 0, Math.PI * 2);
        const gradient = ctx.createRadialGradient(this.x, this.y, r, this.x, this.y, r * 2);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.globalAlpha = 0.2 * this.energy;
        ctx.fill();
    }
}

function init() {
    resize();
    cells = [];
    nutrients = [];
    generation = 0;
    
    for (let i = 0; i < CONFIG.cellInitialCount; i++) {
        cells.push(new Cell());
    }
    
    for (let i = 0; i < CONFIG.nutrientCount; i++) {
        spawnNutrient();
    }
}

function spawnNutrient() {
    nutrients.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2
    });
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function animate() {
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, width, height);

    // Draw nutrients
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4a4a5e';
    nutrients.forEach(n => {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
    });

    // Update and draw cells
    for (let i = cells.length - 1; i >= 0; i--) {
        const cell = cells[i];
        cell.update();
        cell.draw();

        // Eating nutrients
        for (let j = nutrients.length - 1; j >= 0; j--) {
            const n = nutrients[j];
            const dx = cell.x - n.x;
            const dy = cell.y - n.y;
            const distSq = dx * dx + dy * dy;
            const radiusSum = (CONFIG.cellRadiusBase * cell.dna.size) + n.r;
            
            if (distSq < radiusSum * radiusSum) {
                cell.energy = Math.min(1, cell.energy + CONFIG.nutrientEnergy);
                nutrients.splice(j, 1);
                spawnNutrient();
            }
        }

        // Cell-Cell interactions
        for (let j = i - 1; j >= 0; j--) {
            const other = cells[j];
            const dx = other.x - cell.x;
            const dy = other.y - cell.y;
            const distSq = dx * dx + dy * dy;
            const minDist = (CONFIG.cellRadiusBase * cell.dna.size + CONFIG.cellRadiusBase * other.dna.size) * 1.5;
            
            if (distSq < minDist * minDist) {
                // Collision/Repulsion
                const dist = Math.sqrt(distSq);
                const force = (minDist - dist) / minDist;
                const angle = Math.atan2(dy, dx);
                const fx = Math.cos(angle) * force * 0.5;
                const fy = Math.sin(angle) * force * 0.5;
                
                cell.vx -= fx;
                cell.vy -= fy;
                other.vx += fx;
                other.vy += fy;
            }
        }

        // Reproduction
        if (cell.energy > CONFIG.reproEnergy && cells.length < CONFIG.maxCells) {
            cell.energy -= 0.5;
            const mutation = () => (Math.random() - 0.5) * 0.1;
            const babyDna = {
                speed: Math.max(0.2, cell.dna.speed + mutation()),
                attraction: cell.dna.attraction + mutation(),
                size: Math.max(0.2, cell.dna.size + mutation())
            };
            cells.push(new Cell(cell.x, cell.y, cell.color, babyDna));
            generation++;
        }

        // Death
        if (cell.energy <= 0) {
            cells.splice(i, 1);
        }
    }

    cellCountEl.textContent = cells.length;
    generationEl.textContent = generation;

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', () => mouse.down = true);
window.addEventListener('mouseup', () => mouse.down = false);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('touchstart', e => {
    mouse.down = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchend', () => mouse.down = false);
window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });

resetBtn.addEventListener('click', init);

canvas.addEventListener('click', e => {
    // Seed new life
    for (let i = 0; i < 5; i++) {
        cells.push(new Cell(e.clientX, e.clientY));
    }
});

init();
animate();
