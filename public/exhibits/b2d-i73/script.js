const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let flowField = [];
let rows, cols;
const scale = 20; // Size of each flow cell
const numParticles = 1500;
let zOff = 0; // Time dimension
let mouseX = -1000;
let mouseY = -1000;
let isMouseDown = false;

function getFlowAngle(x, y, z) {
    // A simple pseudo-noise function using sines
    // Returns an angle in radians
    const scale1 = 0.003;
    const scale2 = 0.01;
    return (Math.sin(x * scale1 + z) + Math.cos(y * scale1 + z) * Math.sin(x * scale2)) * Math.PI * 2;
}

class Particle {
    constructor() {
        this.reset(true);
    }

    reset(randomStart = false) {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.maxSpeed = 2 + Math.random() * 2;
        this.prevX = this.x;
        this.prevY = this.y;
        this.life = 100 + Math.random() * 300;
        
        // Color palette based on neon/cyberpunk
        const hues = [180, 280, 320, 40];
        const hue = hues[Math.floor(Math.random() * hues.length)];
        this.color = `hsla(${hue}, 80%, 60%, 0.2)`;
        this.history = [];
    }

    update() {
        const col = Math.floor(this.x / scale);
        const row = Math.floor(this.y / scale);
        let angle = 0;
        
        if (col >= 0 && col < cols && row >= 0 && row < rows) {
            angle = flowField[col + row * cols] || 0;
        }

        // Mouse interaction
        const dx = this.x - mouseX;
        const dy = this.y - mouseY;
        const distSq = dx*dx + dy*dy;
        const radius = 150;
        
        if (distSq < radius * radius) {
            const angleToMouse = Math.atan2(dy, dx);
            if (isMouseDown) {
                // Attract to mouse (click)
                angle = angleToMouse + Math.PI; // Move towards
                this.vx += Math.cos(angle) * 1.5;
                this.vy += Math.sin(angle) * 1.5;
            } else {
                // Repel/swirl from mouse (hover)
                angle = angleToMouse;
                this.vx += Math.cos(angle) * 0.5;
                this.vy += Math.sin(angle) * 0.5;
            }
        }

        // Follow flow field
        this.vx += Math.cos(angle) * 0.1;
        this.vy += Math.sin(angle) * 0.1;

        // Friction and speed limit
        this.vx *= 0.99;
        this.vy *= 0.99;
        
        const speed = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        if (speed > this.maxSpeed) {
            this.vx = (this.vx / speed) * this.maxSpeed;
            this.vy = (this.vy / speed) * this.maxSpeed;
        }

        this.prevX = this.x;
        this.prevY = this.y;
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around
        if (this.x > width) { this.x = 0; this.prevX = this.x; }
        if (this.x < 0) { this.x = width; this.prevX = this.x; }
        if (this.y > height) { this.y = 0; this.prevY = this.y; }
        if (this.y < 0) { this.y = height; this.prevY = this.y; }

        this.life--;
        if (this.life <= 0) {
            this.reset(true);
        }
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.prevX, this.prevY);
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
}

function updateFlowField() {
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const index = x + y * cols;
            flowField[index] = getFlowAngle(x * scale, y * scale, zOff);
        }
    }
    zOff += 0.002;
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cols = Math.floor(width / scale) + 1;
    rows = Math.floor(height / scale) + 1;
    flowField = new Array(cols * rows);
    
    // Fill immediately to prevent NaNs
    updateFlowField();
    
    // Clear screen
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

function animate() {
    // Fade effect
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(5, 5, 5, 0.05)'; // Very slow fade for long trails
    ctx.fillRect(0, 0, width, height);
    
    // Additive blending for glowing look
    ctx.globalCompositeOperation = 'lighter';

    updateFlowField();

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Mouse events
    canvas.addEventListener('mousemove', e => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });
    canvas.addEventListener('mousedown', () => isMouseDown = true);
    canvas.addEventListener('mouseup', () => isMouseDown = false);
    canvas.addEventListener('touchstart', e => {
        e.preventDefault();
        mouseX = e.touches[0].clientX;
        mouseY = e.touches[0].clientY;
        isMouseDown = true;
    }, {passive: false});
    canvas.addEventListener('touchend', () => isMouseDown = false);
    
    // Populate particles
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }

    animate();
}

init();
