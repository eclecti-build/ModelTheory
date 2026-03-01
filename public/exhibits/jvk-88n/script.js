const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
let mouse = { x: null, y: null };
let time = 0;

// Simple pseudo-random noise
function noise(x, y, z) {
    return Math.sin(x * 0.01 + z) * Math.cos(y * 0.01 + z);
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.ax = 0;
        this.ay = 0;
        this.life = Math.random() * 100 + 50;
        this.hue = Math.random() * 60 + 180; // Blue-ish range
        this.maxSpeed = 2 + Math.random();
    }

    update() {
        // Flow field force
        const angle = noise(this.x, this.y, time * 0.0005) * Math.PI * 4;
        const force = 0.1;
        this.ax += Math.cos(angle) * force;
        this.ay += Math.sin(angle) * force;

        // Mouse interaction
        if (mouse.x !== null) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 200) {
                const angleToMouse = Math.atan2(dy, dx);
                const repelForce = (200 - dist) * 0.005; // Repel stronger when closer
                
                // Spiral effect
                this.ax -= Math.cos(angleToMouse) * repelForce;
                this.ay -= Math.sin(angleToMouse) * repelForce;
                this.ax += Math.cos(angleToMouse + Math.PI / 2) * repelForce * 0.5;
                this.ay += Math.sin(angleToMouse + Math.PI / 2) * repelForce * 0.5;
            }
        }

        // Apply physics
        this.vx += this.ax;
        this.vy += this.ay;
        
        // Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > this.maxSpeed) {
            this.vx = (this.vx / speed) * this.maxSpeed;
            this.vy = (this.vy / speed) * this.maxSpeed;
        }

        this.x += this.vx;
        this.y += this.vy;
        
        // Dampen acceleration
        this.ax = 0;
        this.ay = 0;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        this.life--;
        if (this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x - this.vx * 2, this.y - this.vy * 2);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 50%, 0.15)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Clear on resize
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

function init() {
    resize();
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    animate();
}

function animate() {
    // Fade out effect for trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.05)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    time++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
});
window.addEventListener('click', () => {
    particles.forEach(p => {
        p.vx = (Math.random() - 0.5) * 10;
        p.vy = (Math.random() - 0.5) * 10;
        p.life = Math.random() * 100 + 100; // Reset life
    });
});
// Touch support
window.addEventListener('touchmove', e => {
    e.preventDefault(); // Prevent scrolling
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchend', () => {
    mouse.x = null;
    mouse.y = null;
});


init();
