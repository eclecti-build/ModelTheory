const canvas = document.getElementById('ecosystemCanvas');
const ctx = canvas.getContext('2d');
const organismCountEl = document.getElementById('organismCount');
const generationCountEl = document.getElementById('generationCount');

let organisms = [];
let resources = [];
let frameCount = 0;
let maxGeneration = 0;

let width = window.innerWidth;
let height = window.innerHeight;

canvas.width = width;
canvas.height = height;

class Organism {
    constructor(x, y, dna, color) {
        this.pos = { x: x || Math.random() * width, y: y || Math.random() * height };
        this.vel = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 };
        this.dna = dna || {
            speed: 2 + (Math.random() - 0.5),
            size: 5 + (Math.random() - 0.5) * 2,
            sense: 100 + (Math.random() - 0.5) * 20
        };
        this.energy = 100;
        this.age = 0;
        
        if (color) {
             // Mutate color slightly
             const h = parseFloat(color.h) + (Math.random() - 0.5) * 20;
             const s = parseFloat(color.s) + (Math.random() - 0.5) * 10;
             const l = parseFloat(color.l) + (Math.random() - 0.5) * 10;
             this.color = { h: h, s: s, l: l };
        } else {
             this.color = { h: Math.random() * 360, s: 70, l: 50 };
        }
    }

    update(resources) {
        // Sense resources
        let closest = null;
        let closestDist = Infinity;
        
        // Only look for resources if hungry or just generally looking
        for (let res of resources) {
            let d = Math.hypot(this.pos.x - res.pos.x, this.pos.y - res.pos.y);
            if (d < this.dna.sense && d < closestDist) {
                closestDist = d;
                closest = res;
            }
        }

        if (closest) {
            // Move towards food
            let dx = closest.pos.x - this.pos.x;
            let dy = closest.pos.y - this.pos.y;
            let angle = Math.atan2(dy, dx);
            // Steer towards food
            this.vel.x += Math.cos(angle) * 0.2;
            this.vel.y += Math.sin(angle) * 0.2;
        } else {
            // Random wander / wobble
             this.vel.x += (Math.random() - 0.5) * 0.5;
             this.vel.y += (Math.random() - 0.5) * 0.5;
        }

        // Apply friction/drag to prevent infinite acceleration
        this.vel.x *= 0.95;
        this.vel.y *= 0.95;

        // Limit speed
        const currentSpeed = Math.hypot(this.vel.x, this.vel.y);
        const maxSpeed = this.dna.speed;
        
        // Minimum speed to keep them moving
        if (currentSpeed < 0.5) {
             this.vel.x += (Math.random() - 0.5);
             this.vel.y += (Math.random() - 0.5);
        }

        if (currentSpeed > maxSpeed) {
            this.vel.x = (this.vel.x / currentSpeed) * maxSpeed;
            this.vel.y = (this.vel.y / currentSpeed) * maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;

        // Wrap around screen
        if (this.pos.x < 0) this.pos.x = width;
        if (this.pos.x > width) this.pos.x = 0;
        if (this.pos.y < 0) this.pos.y = height;
        if (this.pos.y > height) this.pos.y = 0;

        // Energy cost
        this.energy -= 0.1 + (currentSpeed * currentSpeed * 0.01) + (this.dna.size * 0.01);
        this.age++;
    }

    draw() {
        ctx.fillStyle = `hsl(${this.color.h}, ${this.color.s}%, ${this.color.l}%)`;
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, this.dna.size, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw sensory radius (very faint)
        // ctx.strokeStyle = `hsla(${this.color.h}, ${this.color.s}%, ${this.color.l}%, 0.05)`;
        // ctx.beginPath();
        // ctx.arc(this.pos.x, this.pos.y, this.dna.sense, 0, Math.PI * 2);
        // ctx.stroke();
    }

    reproduce() {
        this.energy /= 2;
        const mutationRate = 0.2;
        const newDna = {
            speed: Math.max(0.5, this.dna.speed + (Math.random() - 0.5) * mutationRate),
            size: Math.max(2, this.dna.size + (Math.random() - 0.5) * mutationRate),
            sense: Math.max(10, this.dna.sense + (Math.random() - 0.5) * mutationRate * 10)
        };
        
        organisms.push(new Organism(this.pos.x, this.pos.y, newDna, this.color));
        maxGeneration++;
        generationCountEl.innerText = maxGeneration;
    }

    eat(resourceIndex) {
        this.energy += 30;
        resources.splice(resourceIndex, 1);
    }
}

class Resource {
    constructor(x, y) {
        this.pos = { x: x || Math.random() * width, y: y || Math.random() * height };
        this.size = 3;
        this.age = 0;
    }

    draw() {
        // Fade in effect
        const opacity = Math.min(1, this.age / 20);
        ctx.fillStyle = `rgba(76, 175, 80, ${opacity})`;
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        this.age++;
    }
}

function init() {
    organisms = [];
    resources = [];
    for (let i = 0; i < 20; i++) {
        organisms.push(new Organism());
    }
    for (let i = 0; i < 150; i++) {
        resources.push(new Resource());
    }
    
    // Start animation loop
    requestAnimationFrame(animate);
}

function animate() {
    // Clear with trail effect
    ctx.fillStyle = 'rgba(13, 17, 23, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Dynamic resource growth
    // More food when fewer organisms, but always some base rate
    if (Math.random() < 0.1 || (resources.length < 300 && Math.random() < 0.2)) {
        resources.push(new Resource());
    }

    // Update and draw resources first (so they are under organisms)
    resources.forEach(r => r.draw());

    // Update and draw organisms
    for (let i = organisms.length - 1; i >= 0; i--) {
        const org = organisms[i];
        
        // Death
        if (org.energy <= 0) {
            // Convert to food (circle of life)
            resources.push(new Resource(org.pos.x, org.pos.y));
            organisms.splice(i, 1);
            continue;
        }

        // Reproduction check moved to update to happen before movement? 
        // Actually keep in update logic inside class
        if (org.energy > 200) {
            org.reproduce();
        }

        org.update(resources);
        org.draw();

        // Check for eating
        for (let j = resources.length - 1; j >= 0; j--) {
            const res = resources[j];
            const dist = Math.hypot(org.pos.x - res.pos.x, org.pos.y - res.pos.y);
            if (dist < org.dna.size + res.size) {
                org.eat(j);
                // Break after eating one thing per frame to avoid super-eating?
                // Nah, let them feast if they are lucky.
            }
        }
    }
    
    // Extinction prevention
    if (organisms.length === 0) {
         // Re-seed if everyone dies
         for (let k=0; k<5; k++) organisms.push(new Organism());
    }

    organismCountEl.innerText = organisms.length;
    frameCount++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
});

init();
