const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('status');

let width, height;
let particles = [];
const PARTICLE_COUNT = 800;
const STATES = ['CLUSTERING', 'DRIFTING', 'COLLAPSING'];
let currentState = 'CLUSTERING';
let stateTimer = 0;

class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 1.5 + 0.5;
        
        // Semantic coordinates (abstract representation of "meaning")
        this.semanticX = Math.random();
        this.semanticY = Math.random();
        
        // Color based on semantic coordinates
        const r = Math.floor(150 + this.semanticX * 105);
        const g = Math.floor(150 + this.semanticY * 105);
        const b = Math.floor(200 + Math.random() * 55);
        this.color = `rgba(${r}, ${g}, ${b}, ${Math.random() * 0.5 + 0.2})`;
    }

    update() {
        if (currentState === 'CLUSTERING') {
            // Move towards clusters based on semantic similarity
            const targetX = width * (0.2 + this.semanticX * 0.6);
            const targetY = height * (0.2 + this.semanticY * 0.6);
            this.vx += (targetX - this.x) * 0.0005;
            this.vy += (targetY - this.y) * 0.0005;
            this.vx *= 0.95;
            this.vy *= 0.95;
        } else if (currentState === 'DRIFTING') {
            // Gentle brownian motion
            this.vx += (Math.random() - 0.5) * 0.1;
            this.vy += (Math.random() - 0.5) * 0.1;
            this.vx *= 0.99;
            this.vy *= 0.99;
        } else if (currentState === 'COLLAPSING') {
            // Collapse to center
            const dx = width / 2 - this.x;
            const dy = height / 2 - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            this.vx += dx / (dist + 1) * 0.1;
            this.vy += dy / (dist + 1) * 0.1;
            this.vx *= 0.92;
            this.vy *= 0.92;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    particles.forEach(p => p.init());
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
    window.addEventListener('resize', resize);
    animate();
}

function updateState() {
    stateTimer++;
    if (stateTimer > 400) {
        stateTimer = 0;
        const nextIndex = (STATES.indexOf(currentState) + 1) % STATES.length;
        currentState = STATES[nextIndex];
        
        switch (currentState) {
            case 'CLUSTERING':
                statusText.innerText = 'Organizing semantic clusters...';
                break;
            case 'DRIFTING':
                statusText.innerText = 'Increasing entropy...';
                break;
            case 'COLLAPSING':
                statusText.innerText = 'Converging toward singularity...';
                break;
        }
    }
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)'; // Fade effect for trails
    ctx.fillRect(0, 0, width, height);

    updateState();

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

init();
