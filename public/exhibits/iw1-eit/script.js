// Initialize canvas
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 200;
let mouse = { x: 0, y: 0, active: false };
let trace = false;
let connections = true;

// UI Controls
const traceToggle = document.getElementById('trace-toggle');
const connectionToggle = document.getElementById('connection-toggle');

traceToggle.addEventListener('change', (e) => {
    trace = e.target.checked;
});

connectionToggle.addEventListener('change', (e) => {
    connections = e.target.checked;
});


// Particle Class
class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
        this.color = `hsl(${Math.random() * 360}, 70%, 60%)`;
        this.baseSpeed = Math.random() * 1 + 0.5;
    }

    update() {
        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 200) {
                const force = (200 - dist) / 200;
                this.vx += (dx / dist) * force * 0.5;
                this.vy += (dy / dist) * force * 0.5;
            }
        }

        // Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 4) {
            this.vx = (this.vx / speed) * 4;
            this.vy = (this.vy / speed) * 4;
        } else if (speed < this.baseSpeed) { // Keep moving
             this.vx = (this.vx / speed || 0.1) * this.baseSpeed;
             this.vy = (this.vy / speed || 0.1) * this.baseSpeed;
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }
}

// Resize handler
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Re-initialize only if empty
    if(particles.length === 0) {
        init();
    }
}

// Initialization
function init() {
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

// Animation Loop
function animate() {
    if (!trace) {
        ctx.clearRect(0, 0, width, height);
    } else {
        // Fade effect for trails
        ctx.fillStyle = 'rgba(17, 17, 17, 0.1)';
        ctx.fillRect(0, 0, width, height);
    }

    // Draw connections first
    if (connections) {
        ctx.lineWidth = 0.5;
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 100) {
                    ctx.beginPath();
                    ctx.strokeStyle = `rgba(255, 255, 255, ${1 - dist / 100})`;
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    ctx.stroke();
                }
            }
        }
    }

    // Update and draw particles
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
window.addEventListener('touchmove', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    e.preventDefault(); 
}, {passive: false});


// Start
resize();
animate();
