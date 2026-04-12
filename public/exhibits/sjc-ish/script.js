const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, isDown: false };
let isMobile = false;

const PARTICLE_COUNT = 800;
const MAX_SPEED = 5;
const FRICTION = 0.98;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.baseSize = Math.random() * 2 + 1;
        this.size = this.baseSize;
        
        // Neon colors: pink, cyan, purple
        const colors = [
            'rgba(255, 41, 117, 0.8)',
            'rgba(140, 29, 232, 0.8)',
            'rgba(0, 240, 255, 0.8)'
        ];
        this.color = colors[Math.floor(Math.random() * colors.length)];
    }

    update() {
        let dx = mouse.x - this.x;
        let dy = mouse.y - this.y;
        let distSq = dx * dx + dy * dy;
        
        if (distSq < 40000) {
            let dist = Math.sqrt(distSq);
            let force = (200 - dist) / 200;
            
            if (mouse.isDown) {
                // Repel
                this.vx -= (dx / dist) * force * 1.5;
                this.vy -= (dy / dist) * force * 1.5;
            } else {
                // Attract
                this.vx += (dx / dist) * force * 0.4;
                this.vy += (dy / dist) * force * 0.4;
            }
        }

        // Add some random noise
        this.vx += (Math.random() - 0.5) * 0.2;
        this.vy += (Math.random() - 0.5) * 0.2;

        this.vx *= FRICTION;
        this.vy *= FRICTION;

        // Speed limit
        let speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > MAX_SPEED) {
            this.vx = (this.vx / speed) * MAX_SPEED;
            this.vy = (this.vy / speed) * MAX_SPEED;
        }

        this.x += this.vx;
        this.y += this.vy;
        
        // Screen wrap
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
        
        // Size pulses based on speed
        this.size = this.baseSize + (speed * 0.5);
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    let count = isMobile ? PARTICLE_COUNT / 2 : PARTICLE_COUNT;
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    isMobile = width < 768;
}

function animate() {
    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Global glow
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
    }
    
    ctx.globalCompositeOperation = 'source-over';

    requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    resize();
    init(); // Reinitialize particles on resize to distribute them properly
});

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mousedown', () => {
    mouse.isDown = true;
});

window.addEventListener('mouseup', () => {
    mouse.isDown = false;
});

window.addEventListener('mouseleave', () => {
    mouse.x = -1000;
    mouse.y = -1000;
    mouse.isDown = false;
});

// Touch support
window.addEventListener('touchstart', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.isDown = true;
});

window.addEventListener('touchmove', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    e.preventDefault();
}, { passive: false });

window.addEventListener('touchend', () => {
    mouse.x = -1000;
    mouse.y = -1000;
    mouse.isDown = false;
});

init();
animate();