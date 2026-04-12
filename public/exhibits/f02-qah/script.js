const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const PARTICLE_COUNT = 1500;
const NOISE_SCALE = 0.005;
const PARTICLE_SPEED = 1.5;

let mouse = {
    x: -1000,
    y: -1000,
    radius: 120
};

// Simple pseudo-noise function
function noise(x, y, z = 0) {
    return Math.sin(x * 10 + Math.cos(y * 10 + z)) * Math.cos(x * y * z + 0.1);
}

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.color = `hsl(${Math.random() * 60 + 180}, 80%, 60%)`;
        this.size = Math.random() * 1.5 + 0.5;
        this.age = 0;
        this.maxAge = Math.random() * 100 + 100;
    }

    update(time) {
        let angle = (noise(this.x * NOISE_SCALE, this.y * NOISE_SCALE, time * 0.0005) + 1) * Math.PI * 2;
        
        let dx = this.x - mouse.x;
        let dy = this.y - mouse.y;
        let distSq = dx * dx + dy * dy;
        
        if (distSq < mouse.radius * mouse.radius) {
            let dist = Math.sqrt(distSq);
            let force = (mouse.radius - dist) / mouse.radius;
            angle = Math.atan2(dy, dx);
            this.vx += Math.cos(angle) * force * 2;
            this.vy += Math.sin(angle) * force * 2;
        } else {
            this.vx += Math.cos(angle) * 0.1;
            this.vy += Math.sin(angle) * 0.1;
        }

        this.vx *= 0.95;
        this.vy *= 0.95;
        
        this.x += this.vx + Math.cos(angle) * PARTICLE_SPEED;
        this.y += this.vy + Math.sin(angle) * PARTICLE_SPEED;

        this.age++;

        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height || this.age > this.maxAge) {
            this.reset();
        }
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.age = 0;
        if (Math.random() < 0.2) {
            if (Math.random() < 0.5) {
                this.x = Math.random() < 0.5 ? 0 : width;
            } else {
                this.y = Math.random() < 0.5 ? 0 : height;
            }
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate(time) {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
    ctx.fillRect(0, 0, width, height);

    for (let p of particles) {
        p.update(time);
        p.draw();
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
    }
});

window.addEventListener('mouseout', () => {
    mouse.x = -1000;
    mouse.y = -1000;
});
window.addEventListener('touchend', () => {
    mouse.x = -1000;
    mouse.y = -1000;
});

init();
requestAnimationFrame(animate);