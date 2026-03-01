const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let frame = 0;

const MOUSE_RADIUS = 150;
const FORCE_STRENGTH = 0.5;
const DAMPING = 0.95;
const RETURN_STRENGTH = 0.02;

let mouseX = -1000;
let mouseY = -1000;

class Particle {
    constructor(x, y) {
        this.originX = x;
        this.originY = y;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.symbol = this.getRandomSymbol();
        this.color = this.getRandomColor();
        this.size = Math.random() * 10 + 10;
    }

    getRandomSymbol() {
        const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン";
        return symbols[Math.floor(Math.random() * symbols.length)];
    }

    getRandomColor() {
        const r = Math.floor(Math.random() * 50);
        const g = Math.floor(Math.random() * 155) + 100;
        const b = Math.floor(Math.random() * 50);
        return `rgb(${r}, ${g}, ${b})`;
    }

    update() {
        // Random movement
        this.vx += (Math.random() - 0.5) * 0.1;
        this.vy += (Math.random() - 0.5) * 0.1;

        // Symbol change
        if (Math.random() < 0.01) {
            this.symbol = this.getRandomSymbol();
        }

        // Mouse interaction
        const dx = this.x - mouseX;
        const dy = this.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < MOUSE_RADIUS) {
            const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
            const angle = Math.atan2(dy, dx);
            this.vx += Math.cos(angle) * force * FORCE_STRENGTH;
            this.vy += Math.sin(angle) * force * FORCE_STRENGTH;
        }

        // Return to origin
        const homeDx = this.originX - this.x;
        const homeDy = this.originY - this.y;
        
        this.vx += homeDx * RETURN_STRENGTH;
        this.vy += homeDy * RETURN_STRENGTH;

        // Damping
        this.vx *= DAMPING;
        this.vy *= DAMPING;

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.font = `${this.size}px 'Courier New'`;
        ctx.fillText(this.symbol, this.x, this.y);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    initParticles();
}

function initParticles() {
    particles = [];
    const cols = Math.floor(width / 30);
    const rows = Math.floor(height / 30);

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = i * 30 + 15;
            const y = j * 30 + 15;
            particles.push(new Particle(x, y));
        }
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    // Fade trail effect
    // ctx.fillStyle = 'rgba(13, 13, 13, 0.2)';
    // ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    frame++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});
window.addEventListener('mouseleave', () => {
    mouseX = -1000;
    mouseY = -1000;
});

// Initial setup
resize();
animate();
