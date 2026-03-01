const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width, height;
const gridSize = 10;
let rows, cols;
let grid = [];
let walkers = [];
let trails = true;
let isMouseDown = false;
let obstacles = [];

class Walker {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.color = `hsl(${Math.random() * 360}, 100%, 50%)`;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.trail = [];
        this.maxTrail = 50;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Avoid obstacles
        for (let obs of obstacles) {
            const dx = this.x - obs.x;
            const dy = this.y - obs.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < obs.radius + 5) {
                // Simple bounce
                this.vx *= -1;
                this.vy *= -1;
                // Move out of collision
                const angle = Math.atan2(dy, dx);
                this.x = obs.x + Math.cos(angle) * (obs.radius + 6);
                this.y = obs.y + Math.sin(angle) * (obs.radius + 6);
            }
        }

        // Random jitter
        this.vx += (Math.random() - 0.5) * 0.2;
        this.vy += (Math.random() - 0.5) * 0.2;

        // Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 2) {
            this.vx = (this.vx / speed) * 2;
            this.vy = (this.vy / speed) * 2;
        }

        // Add to trail
        this.trail.push({x: this.x, y: this.y});
        if (this.trail.length > this.maxTrail) {
            this.trail.shift();
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();

        if (trails) {
            ctx.beginPath();
            for (let i = 0; i < this.trail.length; i++) {
                const point = this.trail[i];
                if (i === 0) ctx.moveTo(point.x, point.y);
                else ctx.lineTo(point.x, point.y);
            }
            ctx.strokeStyle = this.color;
            ctx.stroke();
        }
    }
}

function init() {
    resize();
    reset();
    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    rows = Math.ceil(height / gridSize);
    cols = Math.ceil(width / gridSize);
}

function reset() {
    walkers = [];
    obstacles = [];
    for (let i = 0; i < 10; i++) {
        addWalker();
    }
}

function addWalker() {
    walkers.push(new Walker(width / 2, height / 2));
}

function loop() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, width, height);

    for (let walker of walkers) {
        walker.update();
        walker.draw();
    }

    ctx.fillStyle = '#444';
    for (let obs of obstacles) {
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    requestAnimationFrame(loop);
}

// Event Listeners
window.addEventListener('resize', resize);

document.getElementById('reset').addEventListener('click', reset);
document.getElementById('toggle-trails').addEventListener('click', () => {
    trails = !trails;
});
document.getElementById('add-walker').addEventListener('click', addWalker);

canvas.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    addObstacle(e.clientX, e.clientY);
});
canvas.addEventListener('mousemove', (e) => {
    if (isMouseDown) {
        addObstacle(e.clientX, e.clientY);
    }
});
canvas.addEventListener('mouseup', () => {
    isMouseDown = false;
});

function addObstacle(x, y) {
    obstacles.push({x, y, radius: 10});
}

init();
