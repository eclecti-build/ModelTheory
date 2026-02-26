/**
 * Entropy Bloom
 * A generative exploration of growth and decay.
 */

const canvas = document.getElementById('bloomCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let frameCount = 0;
let mouse = { x: -1000, y: -1000 };

const CONFIG = {
    particleCount: 150,
    maxLife: 200,
    growthRate: 0.5,
    entropyFactor: 0.05,
    colors: [
        'rgba(74, 144, 226, 0.6)', // Blue
        'rgba(144, 19, 254, 0.4)', // Purple
        'rgba(80, 227, 194, 0.5)', // Teal
        'rgba(255, 255, 255, 0.2)'  // White
    ]
};

class Particle {
    constructor(x, y, angle, speed, level = 0) {
        this.reset(x, y, angle, speed, level);
    }

    reset(x, y, angle, speed, level) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.level = level;
        this.life = 0;
        this.maxLife = CONFIG.maxLife * (1 - this.level * 0.2) * (0.5 + Math.random() * 0.5);
        this.radius = 2 * (1 - this.level * 0.2);
        this.color = CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];
        this.active = true;
        this.points = [{x: this.x, y: this.y}];
    }

    update() {
        if (!this.active) return;

        this.life++;
        
        // Add entropy - random deviation in angle
        this.angle += (Math.random() - 0.5) * CONFIG.entropyFactor;
        
        // Influence by mouse
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150) {
            const force = (150 - dist) / 1500;
            this.angle += Math.atan2(dy, dx) * force;
        }

        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;
        
        this.points.push({x: this.x, y: this.y});
        if (this.points.length > 20) this.points.shift();

        if (this.life >= this.maxLife) {
            this.active = false;
            // Branching
            if (this.level < 3 && Math.random() > 0.4) {
                spawnBranch(this.x, this.y, this.angle, this.level + 1);
            }
        }
    }

    draw() {
        if (!this.active && this.life >= this.maxLife) return;

        ctx.beginPath();
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.radius;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        if (this.points.length > 1) {
            ctx.moveTo(this.points[0].x, this.points[0].y);
            for (let i = 1; i < this.points.length; i++) {
                ctx.lineTo(this.points[i].x, this.points[i].y);
            }
            ctx.stroke();
        }
    }
}

function spawnBranch(x, y, baseAngle, level) {
    const numBranches = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < numBranches; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * Math.PI * 0.8;
        const speed = (0.5 + Math.random() * 1.5) * (1 - level * 0.15);
        
        let p = particles.find(p => !p.active);
        if (p) {
            p.reset(x, y, angle, speed, level);
        } else if (particles.length < 1000) {
            particles.push(new Particle(x, y, angle, speed, level));
        }
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < 5; i++) {
        const angle = Math.random() * Math.PI * 2;
        particles.push(new Particle(width / 2, height / 2, angle, 1 + Math.random(), 0));
    }
}

function animate() {
    // Fading effect for trail
    ctx.fillStyle = 'rgba(10, 10, 10, 0.05)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Occasionally spawn new seeds from center
    if (frameCount % 60 === 0 && particles.filter(p => p.active).length < 50) {
        const angle = Math.random() * Math.PI * 2;
        spawnBranch(width / 2, height / 2, angle, 0);
    }

    frameCount++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

init();
animate();
