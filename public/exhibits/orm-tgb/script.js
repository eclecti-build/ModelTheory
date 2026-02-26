const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
const mouse = { x: null, y: null, active: false, repelling: false };

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.ax = 0;
        this.ay = 0;
        this.radius = Math.random() * 1.5 + 0.5;
        this.color = `hsla(${Math.random() * 60 + 200}, 70%, 60%, 0.8)`; // Blue-cyan range
        this.friction = 0.96;
        this.ease = 0.1;
    }

    update() {
        // Interaction with mouse
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (mouse.repelling) {
                // Strong repulsion
                if (distance < 300) {
                    const force = (300 - distance) / 300;
                    this.ax -= dx / distance * force * 2; // Strong push
                    this.ay -= dy / distance * force * 2;
                }
            } else {
                // Gentle attraction
                if (distance < 400) {
                    const force = (400 - distance) / 400;
                    this.ax += dx / distance * force * 0.05;
                    this.ay += dy / distance * force * 0.05;
                }
            }
        }

        // Add some random drift
        this.ax += (Math.random() - 0.5) * 0.01;
        this.ay += (Math.random() - 0.5) * 0.01;

        this.vx += this.ax;
        this.vy += this.ay;
        
        // Apply friction
        this.vx *= this.friction;
        this.vy *= this.friction;

        // Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const maxSpeed = mouse.repelling ? 15 : 4;
        if (speed > maxSpeed) {
            this.vx = (this.vx / speed) * maxSpeed;
            this.vy = (this.vy / speed) * maxSpeed;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Reset acceleration
        this.ax = 0;
        this.ay = 0;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Dynamic color based on speed
        const speedFactor = Math.min(speed / 4, 1);
        const hue = 200 + speedFactor * 60; // Blue to Cyan/Greenish
        const lightness = 60 + speedFactor * 20;
        this.color = `hsla(${hue}, 80%, ${lightness}%, ${0.5 + speedFactor * 0.5})`;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function animate() {
    // Trail effect
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; // Dark blue-black with opacity for trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

window.addEventListener('mousedown', () => {
    mouse.repelling = true;
});

window.addEventListener('mouseup', () => {
    mouse.repelling = false;
});

// Touch support
window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    mouse.repelling = true; // Touch is always repel/interact
});

window.addEventListener('touchend', () => {
    mouse.active = false;
    mouse.repelling = false;
});

window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
});

init();
