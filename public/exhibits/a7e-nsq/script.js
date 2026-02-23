const canvas = document.getElementById('neuralCanvas');
const ctx = canvas.getContext('2d');
const resetBtn = document.getElementById('resetBtn');

let w, h;
let particles = [];
let mouse = { x: null, y: null };

function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
}

window.addEventListener('resize', () => {
    resize();
    init(); // Re-initialize on resize to maintain density and bounds
});
resize();

class Particle {
    constructor() {
        this.x = Math.random() * w;
        this.y = Math.random() * h;
        this.vx = (Math.random() - 0.5) * 2; // Slightly faster
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
        // Two colors: cyan and magenta for a neon look
        this.baseColor = Math.random() > 0.5 ? '0, 255, 255' : '255, 0, 255'; 
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off edges with clamping
        if (this.x < 0) { this.x = 0; this.vx *= -1; }
        if (this.x > w) { this.x = w; this.vx *= -1; }
        if (this.y < 0) { this.y = 0; this.vy *= -1; }
        if (this.y > h) { this.y = h; this.vy *= -1; }

        // Mouse interaction (repulsion/attraction)
        if (mouse.x != null) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 150) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (150 - distance) / 150;
                // Gentle push away
                const directionX = forceDirectionX * force * 0.5;
                const directionY = forceDirectionY * force * 0.5;
                this.vx -= directionX; 
                this.vy -= directionY;
            }
        }
    }

    draw() {
        ctx.fillStyle = `rgba(${this.baseColor}, 0.8)`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    particles = [];
    // Adjust density based on screen size
    const area = w * h;
    const count = Math.min(Math.floor(area / 5000), 150); 
    
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Trail effect
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; 
    ctx.fillRect(0, 0, w, h);
    
    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
        
        // Connect nearby particles
        for (let j = i + 1; j < particles.length; j++) {
            let dx = particles[i].x - particles[j].x;
            let dy = particles[i].y - particles[j].y;
            let distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 100) {
                ctx.beginPath();
                let alpha = 1 - (distance / 100);
                ctx.strokeStyle = `rgba(100, 100, 255, ${alpha * 0.5})`;
                ctx.lineWidth = 0.5;
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
    requestAnimationFrame(animate);
}

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX; // Use clientX/Y for accuracy
    mouse.y = e.clientY;
});

window.addEventListener('mouseout', () => {
    mouse.x = null;
    mouse.y = null;
});

if (resetBtn) {
    resetBtn.addEventListener('click', init);
}

init();
animate();
