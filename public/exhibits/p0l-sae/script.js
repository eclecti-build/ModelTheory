const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

let width, height;
const plants = [];
const particles = [];

// Configuration
const config = {
    bgColor: '#0a0a0f',
    maxDepth: 5,
    growthSpeed: 0.5,
    windSpeed: 0.001,
    windStrength: 0.1
};

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

// UI Handling
const ui = document.getElementById('ui');
const fadeUi = () => {
    ui.classList.add('faded');
    canvas.removeEventListener('click', fadeUi);
};
canvas.addEventListener('click', fadeUi);

// Colors
const colors = [
    '#FF0055', '#00FF99', '#00CCFF', '#FFAA00', '#AA00FF'
];

class Particle {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.2;
        this.vy = (Math.random() - 0.5) * 0.2;
        this.size = Math.random() * 2;
        this.alpha = Math.random() * 0.5 + 0.1;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        
        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }
    
    draw() {
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

class Branch {
    constructor(depth, relativeAngle, color) {
        this.depth = depth;
        this.relativeAngle = relativeAngle; // Angle relative to parent
        this.color = color;
        
        this.length = 0;
        this.maxLength = (height / 6) * (1 / (depth * 0.5 + 1)) + Math.random() * 20;
        this.width = (config.maxDepth - depth) * 2;
        if (this.width < 1) this.width = 1;
        
        this.children = [];
        this.finished = false;
        
        // Random sway offset for uniqueness
        this.swaySpeed = Math.random() * 0.002 + 0.001;
        this.swayOffset = Math.random() * 1000;
    }
    
    update() {
        if (this.length < this.maxLength) {
            this.length += config.growthSpeed;
        } else if (!this.finished && this.depth < config.maxDepth) {
            this.finished = true;
            this.spawnChildren();
        }
        
        this.children.forEach(child => child.update());
    }
    
    spawnChildren() {
        const numBranches = Math.floor(Math.random() * 2) + 2; // 2 or 3 branches
        
        for (let i = 0; i < numBranches; i++) {
            // Spread branches out
            const spread = Math.PI / 3;
            const angle = (Math.random() * spread) - (spread / 2);
            this.children.push(new Branch(this.depth + 1, angle, this.color));
        }
    }
    
    draw(startX, startY, parentAngle, time) {
        // Calculate current angle including sway
        // Sway increases with depth
        const sway = Math.sin(time * this.swaySpeed + this.swayOffset) * config.windStrength * (this.depth + 1);
        const currentAngle = parentAngle + this.relativeAngle + sway;
        
        const endX = startX + Math.cos(currentAngle) * this.length;
        const endY = startY + Math.sin(currentAngle) * this.length;
        
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.width;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        
        ctx.shadowBlur = 0;
        
        this.children.forEach(child => {
            child.draw(endX, endY, currentAngle, time);
        });
        
        // Draw "fruit" or "flower" at tips
        if (this.finished && this.children.length === 0) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(endX, endY, 3, 0, Math.PI * 2);
            ctx.fill();
            
            // Glow for flower
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#fff';
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
    }
}

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.color = colors[Math.floor(Math.random() * colors.length)];
        // Root branch points UP (-PI/2)
        this.root = new Branch(0, -Math.PI / 2, this.color);
        // Root relative angle is absolute since parent angle is 0
        this.root.relativeAngle = -Math.PI / 2;
    }
    
    update() {
        this.root.update();
    }
    
    draw(time) {
        // Pass 0 as parent angle for root
        this.root.draw(this.x, this.y, 0, time);
    }
}

// Init particles
for (let i = 0; i < 30; i++) {
    particles.push(new Particle());
}

canvas.addEventListener('click', (e) => {
    plants.push(new Plant(e.clientX, e.clientY));
});

// Animation Loop
let time = 0;
function loop() {
    time += 16;
    
    ctx.fillStyle = config.bgColor;
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    plants.forEach(plant => {
        plant.update();
        plant.draw(time);
    });
    
    requestAnimationFrame(loop);
}

loop();
