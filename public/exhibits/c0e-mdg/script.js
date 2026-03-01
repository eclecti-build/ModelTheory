// --- Setup ---
const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');
const popCountEl = document.getElementById('popCount');
const avgSpeedEl = document.getElementById('avgSpeed');
const avgSizeEl = document.getElementById('avgSize');
const foodRateInput = document.getElementById('foodRate');
const mutationRateInput = document.getElementById('mutationRate');
const resetBtn = document.getElementById('resetBtn');

let width, height;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

// --- Simulation State ---
let creatures = [];
let food = [];
let frame = 0;
const INITIAL_POP = 20;
const INITIAL_FOOD = 50;

// Creature 'DNA'
// speed: base speed multiplier (0.5 - 5)
// size: radius (3 - 20)
// sense: detection radius (20 - 100)

class Creature {
    constructor(x, y, dna) {
        this.x = x;
        this.y = y;
        this.dna = dna || {
            speed: 2 + (Math.random() - 0.5),
            size: 5 + (Math.random() * 2),
            sense: 50 + (Math.random() * 20),
            color: `hsl(${Math.random() * 360}, 70%, 50%)`
        };
        
        // Clamp DNA values
        this.dna.speed = Math.max(0.5, Math.min(6, this.dna.speed));
        this.dna.size = Math.max(3, Math.min(25, this.dna.size));
        
        // State
        this.energy = 100; // start full
        this.maxEnergy = 100 + (this.dna.size * 5); // larger bodies store more energy
        this.age = 0;
        
        // Movement
        this.angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(this.angle) * this.dna.speed;
        this.vy = Math.sin(this.angle) * this.dna.speed;
    }

    update() {
        this.age++;
        // Energy consumption
        // Moving fast costs energy^2
        // Being big costs energy^3 (metabolic cost)
        const metabolicCost = (this.dna.size * 0.05) + (this.dna.speed * 0.05);
        this.energy -= metabolicCost;

        // Death
        if (this.energy <= 0) return false;

        // Behavior: Find food
        let target = null;
        let minDist = Infinity;

        // Simple spatial check (could use quadtree for perf, but simple list ok for <500 entities)
        for (let f of food) {
            const dx = f.x - this.x;
            const dy = f.y - this.y;
            const d2 = dx*dx + dy*dy;
            
            if (d2 < this.dna.sense * this.dna.sense && d2 < minDist) {
                minDist = d2;
                target = f;
            }
        }

        if (target) {
            // Move towards target
            const dx = target.x - this.x;
            const dy = target.y - this.y;
            const angle = Math.atan2(dy, dx);
            
            // Steering
            const steer = 0.1; // Turn rate
            let angleDiff = angle - this.angle;
            
            // Normalize angle
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            
            this.angle += Math.max(-steer, Math.min(steer, angleDiff));
        } else {
            // Wander
            this.angle += (Math.random() - 0.5) * 0.2;
        }

        // Apply movement
        this.vx = Math.cos(this.angle) * this.dna.speed;
        this.vy = Math.sin(this.angle) * this.dna.speed;

        this.x += this.vx;
        this.y += this.vy;

        // Bounds wrap
        if (this.x < -this.dna.size) this.x = width + this.dna.size;
        if (this.x > width + this.dna.size) this.x = -this.dna.size;
        if (this.y < -this.dna.size) this.y = height + this.dna.size;
        if (this.y > height + this.dna.size) this.y = -this.dna.size;

        return true;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.dna.size, 0, Math.PI * 2);
        
        // Color based on energy
        const alpha = 0.3 + (this.energy / this.maxEnergy) * 0.7;
        ctx.fillStyle = this.dna.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        ctx.globalAlpha = 1;
        
        // Draw eye/direction
        /*
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + Math.cos(this.angle) * this.dna.size, this.y + Math.sin(this.angle) * this.dna.size);
        ctx.stroke();
        */
    }

    eat() {
        // Gain energy
        this.energy += 30;
        if (this.energy > this.maxEnergy) this.energy = this.maxEnergy;
    }

    reproduce() {
        if (this.energy > this.maxEnergy * 0.8 && Math.random() < 0.01) {
            this.energy *= 0.5; // Cost to reproduce
            
            // Mutate
            const mutationRate = parseInt(mutationRateInput.value) / 1000;
            const newDna = { ...this.dna };
            
            if (Math.random() < mutationRate) newDna.speed += (Math.random() - 0.5);
            if (Math.random() < mutationRate) newDna.size += (Math.random() - 0.5) * 2;
            
            // Color drift
            if (Math.random() < mutationRate) {
                // Parse HSL, shift Hue
                // Simply regenerating for now for visual variation or slight shift?
                // Let's do slight shift
                // this.dna.color is string "hsl(..., ...)"
                // Simplified:
                const h = Math.random() * 360;
                newDna.color = `hsl(${h}, 70%, 50%)`; 
            }

            return new Creature(this.x, this.y, newDna);
        }
        return null;
    }
}

function init() {
    creatures = [];
    food = [];
    for (let i = 0; i < INITIAL_POP; i++) {
        creatures.push(new Creature(Math.random() * width, Math.random() * height));
    }
    for (let i = 0; i < INITIAL_FOOD; i++) {
        spawnFood();
    }
}

function spawnFood() {
    food.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 2
    });
}

function loop() {
    ctx.fillStyle = '#1a1a1a'; // bg color from css
    // Clear with trail effect? No, clean clear.
    ctx.clearRect(0, 0, width, height);

    // Spawn food
    const rate = parseInt(foodRateInput.value);
    if (frame % (21 - rate) === 0) {
        spawnFood();
    }

    // Draw food
    ctx.fillStyle = '#4a90e2';
    for (let f of food) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Update creatures
    for (let i = creatures.length - 1; i >= 0; i--) {
        const c = creatures[i];
        const alive = c.update();
        
        if (!alive) {
            creatures.splice(i, 1);
            // Spawn corpse food? Maybe later.
            continue;
        }

        // Check eating
        for (let j = food.length - 1; j >= 0; j--) {
            const f = food[j];
            const dx = c.x - f.x;
            const dy = c.y - f.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < c.dna.size + f.r) {
                c.eat();
                food.splice(j, 1);
            }
        }

        // Reproduction
        const child = c.reproduce();
        if (child) {
            creatures.push(child);
        }

        c.draw();
    }

    // Stats
    if (frame % 30 === 0) {
        popCountEl.textContent = creatures.length;
        if (creatures.length > 0) {
            const totalSpeed = creatures.reduce((acc, c) => acc + c.dna.speed, 0);
            const totalSize = creatures.reduce((acc, c) => acc + c.dna.size, 0);
            avgSpeedEl.textContent = (totalSpeed / creatures.length).toFixed(2);
            avgSizeEl.textContent = (totalSize / creatures.length).toFixed(2);
        } else {
            avgSpeedEl.textContent = "0";
            avgSizeEl.textContent = "0";
        }
    }

    // Extinction auto-restart check (optional)
    if (creatures.length === 0 && frame % 100 === 0) {
        // Maybe spawn one Adam/Eve?
        creatures.push(new Creature(width/2, height/2));
    }

    frame++;
    requestAnimationFrame(loop);
}

// Interaction
canvas.addEventListener('click', (e) => {
    // Spawn a random creature at click
    creatures.push(new Creature(e.clientX, e.clientY));
});

resetBtn.addEventListener('click', init);

init();
loop();