// Echoes of the Void
// A generative art piece exploring connection and isolation in digital space.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: null, y: null };
let time = 0;

// Configuration
const config = {
    particleCount: 150,
    connectionDistance: 100,
    mouseRadius: 150,
    baseColor: { r: 100, g: 149, b: 237 }, // Cornflower blueish base
    accentColor: { r: 255, g: 100, b: 150 }, // Pinkish accent
    bgColor: '#05050a'
};

class Particle {
    constructor() {
        this.reset();
        // Start at random positions initially
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1.5;
        this.vy = (Math.random() - 0.5) * 1.5;
        this.radius = Math.random() * 2 + 1;
        this.life = Math.random() * 0.5 + 0.5; // 0.5 to 1.0
        this.fadeSpeed = Math.random() * 0.005 + 0.002;
        this.colorShift = Math.random();
    }

    update() {
        // Basic movement
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Mouse interaction (repel)
        if (mouse.x !== null) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < config.mouseRadius) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (config.mouseRadius - distance) / config.mouseRadius;
                const strength = 2; // Strength of repulsion

                this.vx += forceDirectionX * force * strength * 0.1;
                this.vy += forceDirectionY * force * strength * 0.1;
            }
        }

        // Add some noise/drift
        this.vx += (Math.random() - 0.5) * 0.05;
        this.vy += (Math.random() - 0.5) * 0.05;

        // Damping
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Life cycle
        this.life -= this.fadeSpeed;
        if (this.life <= 0) {
            this.reset();
            this.life = 0; // Fade in
        } else if (this.life > 1) {
             this.life = 1;
        }
    }

    draw() {
        const opacity = Math.sin(this.life * Math.PI); // Smooth fade in/out
        
        // Color interpolation
        const r = config.baseColor.r + (config.accentColor.r - config.baseColor.r) * this.colorShift;
        const g = config.baseColor.g + (config.accentColor.g - config.baseColor.g) * this.colorShift;
        const b = config.baseColor.b + (config.accentColor.b - config.baseColor.b) * this.colorShift;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Update config based on screen size
    let newCount = width < 600 ? 80 : 150;
    
    // If significant change, re-init particles
    if (newCount !== config.particleCount) {
        config.particleCount = newCount;
        config.connectionDistance = width < 600 ? 60 : 100;
        initParticles();
    }
}

function initParticles() {
    particles = [];
    for (let i = 0; i < config.particleCount; i++) {
        const p = new Particle();
        p.x = Math.random() * width;
        p.y = Math.random() * height;
        particles.push(p);
    }
}

function init() {
    window.addEventListener('resize', resize);
    resize(); // This will call initParticles via the check or we should call it explicitly if count matches default
    
    if (particles.length === 0) initParticles();

    // Mouse listeners
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
    });

    canvas.addEventListener('mouseleave', () => {
        mouse.x = null;
        mouse.y = null;
    });
    
    // Touch support
    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - rect.left;
        mouse.y = e.touches[0].clientY - rect.top;
    }, { passive: false });
    
    canvas.addEventListener('touchend', () => {
        mouse.x = null;
        mouse.y = null;
    });

    animate();
}

function animate() {
    requestAnimationFrame(animate);
    
    // Fade trail effect
    ctx.fillStyle = 'rgba(5, 5, 10, 0.2)'; // Semi-transparent background for trails
    ctx.fillRect(0, 0, width, height);

    time += 0.01;

    // Update and draw particles
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Draw connections
    drawConnections();
}

function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const p1 = particles[i];
            const p2 = particles[j];
            
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < config.connectionDistance) {
                const opacity = (1 - distance / config.connectionDistance) * 0.5 * Math.sin(p1.life * Math.PI) * Math.sin(p2.life * Math.PI);
                
                if (opacity > 0.01) {
                    ctx.strokeStyle = `rgba(150, 200, 255, ${opacity})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }
        }
    }
}

init();
