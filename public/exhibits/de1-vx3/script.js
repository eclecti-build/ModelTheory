// Hyper-Latent Biotics
// A digital petri dish of emergent synthetic life.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const cellCountEl = document.getElementById('cellCount');
const generationEl = document.getElementById('generation');

let width, height;
let cells = [];
let nutrients = [];
let mouse = { x: -100, y: -100, active: false };
let globalTime = 0;
let maxGeneration = 0;

// Configuration
const CONFIG = {
    cellCountInitial: 120,
    maxCells: 1000,
    attractionRange: 150,
    interactionRange: 50,
    separationForce: 0.15,
    alignmentForce: 0.1,
    cohesionForce: 0.05,
    energyInitial: 100,
    energyMax: 250,
    energyCostPerFrame: 0.15,
    energyCostReproduction: 120,
    energyGainNutrient: 40,
    maxNutrients: 150,
    reproductionThreshold: 180,
    mutationRate: 0.1,
    nutrientRate: 2,
};

class Cell {
    constructor(x, y, dna = null, parentGeneration = 0) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.energy = CONFIG.energyInitial;
        this.generation = parentGeneration + 1;
        this.age = 0;
        this.dead = false;

        // DNA defines the behavior and appearance
        if (!dna) {
            this.dna = {
                size: 2 + Math.random() * 3,
                speed: 0.5 + Math.random() * 2,
                color: {
                    h: Math.random() * 360,
                    s: 60 + Math.random() * 40,
                    l: 40 + Math.random() * 30
                },
                repelRange: 20 + Math.random() * 40,
                senseRange: 100 + Math.random() * 100
            };
        } else {
            this.dna = this.mutate(dna);
        }

        if (this.generation > maxGeneration) {
            maxGeneration = this.generation;
            generationEl.textContent = maxGeneration;
        }
    }

    mutate(parentDna) {
        const dna = JSON.parse(JSON.stringify(parentDna));
        if (Math.random() < CONFIG.mutationRate) {
            dna.size = Math.max(1, dna.size + (Math.random() - 0.5) * 1);
            dna.speed = Math.max(0.1, dna.speed + (Math.random() - 0.5) * 0.5);
            dna.color.h = (dna.color.h + (Math.random() - 0.5) * 20 + 360) % 360;
            dna.repelRange = Math.max(5, dna.repelRange + (Math.random() - 0.5) * 10);
            dna.senseRange = Math.max(10, dna.senseRange + (Math.random() - 0.5) * 20);
        }
        return dna;
    }

    update() {
        this.age++;
        this.energy -= CONFIG.energyCostPerFrame;

        // Apply friction
        this.vx *= 0.98;
        this.vy *= 0.98;

        // Apply DNA speed
        const speedScale = this.dna.speed * (this.energy / CONFIG.energyInitial);
        this.x += this.vx * speedScale;
        this.y += this.vy * speedScale;

        // Boundary handling (soft bounce)
        const margin = 50;
        if (this.x < margin) this.vx += 0.1;
        if (this.x > width - margin) this.vx -= 0.1;
        if (this.y < margin) this.vy += 0.1;
        if (this.y > height - margin) this.vy -= 0.1;

        if (this.energy <= 0) {
            this.dead = true;
        }

        // Reproduction
        if (this.energy > CONFIG.reproductionThreshold && cells.length < CONFIG.maxCells) {
            this.reproduce();
        }
    }

    reproduce() {
        this.energy -= CONFIG.energyCostReproduction;
        const child = new Cell(this.x, this.y, this.dna, this.generation);
        cells.push(child);
    }

    interact(others) {
        let avgVx = 0;
        let avgVy = 0;
        let avgPx = 0;
        let avgPy = 0;
        let count = 0;

        for (let other of others) {
            if (other === this) continue;

            const dx = other.x - this.x;
            const dy = other.y - this.y;
            const d2 = dx * dx + dy * dy;

            if (d2 < this.dna.senseRange * this.dna.senseRange) {
                // Separation
                if (d2 < this.dna.repelRange * this.dna.repelRange) {
                    const d = Math.sqrt(d2);
                    this.vx -= (dx / d) * CONFIG.separationForce;
                    this.vy -= (dy / d) * CONFIG.separationForce;
                }

                // Alignment
                avgVx += other.vx;
                avgVy += other.vy;

                // Cohesion
                avgPx += other.x;
                avgPy += other.y;
                count++;
            }
        }

        if (count > 0) {
            avgVx /= count;
            avgVy /= count;
            this.vx += (avgVx - this.vx) * CONFIG.alignmentForce;
            this.vy += (avgVy - this.vy) * CONFIG.alignmentForce;

            avgPx /= count;
            avgPy /= count;
            this.vx += (avgPx - this.x) * CONFIG.cohesionForce;
            this.vy += (avgPy - this.y) * CONFIG.cohesionForce;
        }

        // Mouse attraction (nutrients)
        if (mouse.active) {
            const mdx = mouse.x - this.x;
            const mdy = mouse.y - this.y;
            const md2 = mdx * mdx + mdy * mdy;
            if (md2 < CONFIG.attractionRange * CONFIG.attractionRange) {
                const md = Math.sqrt(md2);
                this.vx += (mdx / md) * 0.2;
                this.vy += (mdy / md) * 0.2;
            }
        }
    }

    draw() {
        const alpha = Math.min(1, this.energy / 50);
        ctx.fillStyle = `hsla(${this.dna.color.h}, ${this.dna.color.s}%, ${this.dna.color.l}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.dna.size, 0, Math.PI * 2);
        ctx.fill();

        // Optional connection lines (energy field)
        if (this.energy > 150) {
            ctx.strokeStyle = `hsla(${this.dna.color.h}, ${this.dna.color.s}%, ${this.dna.color.l}%, ${alpha * 0.2})`;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.dna.size * 2, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

class Nutrient {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.consumed = false;
        this.life = 200 + Math.random() * 200;
    }

    update() {
        this.life--;
        if (this.life <= 0) this.consumed = true;
    }

    draw() {
        const alpha = Math.min(1, this.life / 100) * 0.4;
        ctx.fillStyle = `rgba(180, 255, 180, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    cells = [];
    nutrients = [];
    maxGeneration = 0;
    generationEl.textContent = '0';
    for (let i = 0; i < CONFIG.cellCountInitial; i++) {
        cells.push(new Cell(Math.random() * width, Math.random() * height));
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function spawnNutrients() {
    if (nutrients.length < CONFIG.maxNutrients && Math.random() < 0.1) {
        nutrients.push(new Nutrient(Math.random() * width, Math.random() * height));
    }

    if (mouse.active && Math.random() < CONFIG.nutrientRate / 10) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * 20;
        nutrients.push(new Nutrient(
            mouse.x + Math.cos(angle) * radius,
            mouse.y + Math.sin(angle) * radius
        ));
    }
}

function loop() {
    globalTime++;

    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    spawnNutrients();

    // Update and draw nutrients
    for (let i = nutrients.length - 1; i >= 0; i--) {
        const n = nutrients[i];
        n.update();
        if (n.consumed) {
            nutrients.splice(i, 1);
            continue;
        }
        n.draw();
    }

    // Update and draw cells
    for (let i = cells.length - 1; i >= 0; i--) {
        const cell = cells[i];
        cell.interact(cells);
        cell.update();

        // Check nutrient consumption
        for (let n of nutrients) {
            if (n.consumed) continue;
            const dx = n.x - cell.x;
            const dy = n.y - cell.y;
            if (dx * dx + dy * dy < cell.dna.size * cell.dna.size * 4) {
                cell.energy = Math.min(CONFIG.energyMax, cell.energy + CONFIG.energyGainNutrient);
                n.consumed = true;
            }
        }

        if (cell.dead) {
            cells.splice(i, 1);
            continue;
        }
        cell.draw();
    }

    cellCountEl.textContent = cells.length;

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mousedown', (e) => {
    // Seed new life on click
    for (let i = 0; i < 5; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * 30;
        cells.push(new Cell(
            e.clientX + Math.cos(angle) * radius,
            e.clientY + Math.sin(angle) * radius
        ));
    }
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

init();
loop();
