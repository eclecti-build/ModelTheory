const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let branches = [];
let particles = [];
const maxBranches = 200;
const growthRate = 2;

class Particle {
    constructor(x, y, angle, speed, generation = 0) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.generation = generation;
        this.life = 1;
        this.active = true;
        this.history = [{x, y}];
    }

    update() {
        if (!this.active) return;

        const vx = Math.cos(this.angle) * this.speed;
        const vy = Math.sin(this.angle) * this.speed;

        this.x += vx;
        this.y += vy;

        this.history.push({x: this.x, y: this.y});
        if (this.history.length > 50) this.history.shift();

        // Add some noise to angle
        this.angle += (Math.random() - 0.5) * 0.1;

        // Random branching
        if (Math.random() < 0.02 && branches.length < maxBranches) {
            this.branch();
        }

        // Check boundaries
        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.active = false;
        }

        this.life *= 0.99;
        if (this.life < 0.01) this.active = false;
    }

    branch() {
        const newAngle = this.angle + (Math.random() - 0.5) * Math.PI * 0.5;
        const p = new Particle(this.x, this.y, newAngle, this.speed * (0.8 + Math.random() * 0.4), this.generation + 1);
        particles.push(p);
        branches.push({
            start: {x: this.x, y: this.y},
            end: {x: this.x, y: this.y},
            active: true,
            color: `hsla(${200 + this.generation * 20}, 70%, 70%, ${this.life})`
        });
    }

    draw() {
        if (this.history.length < 2) return;
        
        ctx.beginPath();
        ctx.moveTo(this.history[0].x, this.history[0].y);
        for (let i = 1; i < this.history.length; i++) {
            ctx.lineTo(this.history[i].x, this.history[i].y);
        }
        ctx.strokeStyle = `hsla(${200 + this.generation * 20}, 70%, 70%, ${this.life * 0.5})`;
        ctx.lineWidth = Math.max(0.5, 2 / (this.generation + 1));
        ctx.stroke();
    }
}

function init() {
    resize();
    reset();
    requestAnimationFrame(loop);
}

function reset() {
    particles = [];
    branches = [];
    const count = 3;
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i;
        particles.push(new Particle(width / 2, height / 2, angle, growthRate));
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);

canvas.addEventListener('click', (e) => {
    const x = e.clientX;
    const y = e.clientY;
    
    // Create an attractor/repulsor choice point
    for (let p of particles) {
        const dx = x - p.x;
        const dy = y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 200) {
            const forceAngle = Math.atan2(dy, dx);
            p.angle = forceAngle + (Math.random() - 0.5) * 0.5;
            p.life = 1; // Rejuvenate
            p.active = true;
        }
    }
    
    // Pulse effect
    ctx.beginPath();
    ctx.arc(x, y, 50, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 232, 237, 0.2)';
    ctx.stroke();
});

function loop() {
    // Fade background
    ctx.fillStyle = 'rgba(5, 5, 16, 0.05)';
    ctx.fillRect(0, 0, width, height);

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (!p.active && p.history.length === 0) {
            particles.splice(i, 1);
        }
    }

    // Keep some activity
    if (particles.length < 5) {
        const angle = Math.random() * Math.PI * 2;
        particles.push(new Particle(width / 2, height / 2, angle, growthRate));
    }

    requestAnimationFrame(loop);
}

init();
