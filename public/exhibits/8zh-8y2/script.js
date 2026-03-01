/**
 * Context Constellation
 * A visualization of attention mechanisms and latent space connections.
 */

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: null, y: null, active: false };
const CONNECTION_DISTANCE = 150;
const MOUSE_INFLUENCE_RADIUS = 250;
const PARTICLE_COUNT_FACTOR = 0.00015; // Particles per pixel

// Color palette - Deep space & data streams
const COLORS = [
    'rgba(66, 133, 244, 0.8)',  // Google Blue
    'rgba(219, 68, 55, 0.8)',   // Red
    'rgba(244, 180, 0, 0.8)',   // Yellow
    'rgba(15, 157, 88, 0.8)',   // Green
    'rgba(255, 255, 255, 0.9)', // White
    'rgba(171, 147, 242, 0.8)'  // Soft Purple
];

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1.5;
        this.vy = (Math.random() - 0.5) * 1.5;
        this.size = Math.random() * 2 + 1;
        this.baseColor = COLORS[Math.floor(Math.random() * COLORS.length)];
        this.color = this.baseColor;
        this.angle = Math.random() * Math.PI * 2;
        this.spin = (Math.random() - 0.5) * 0.1;
        this.attention = 0; // 0 to 1
    }

    update() {
        // Basic movement
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < MOUSE_INFLUENCE_RADIUS) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (MOUSE_INFLUENCE_RADIUS - distance) / MOUSE_INFLUENCE_RADIUS;
                const direction = force * 0.05; // Gentle pull

                this.vx += forceDirectionX * direction;
                this.vy += forceDirectionY * direction;
                
                this.attention = Math.min(this.attention + 0.05, 1);
            } else {
                this.attention = Math.max(this.attention - 0.02, 0);
            }
        } else {
            this.attention = Math.max(this.attention - 0.01, 0);
        }

        // Friction to prevent infinite acceleration
        this.vx *= 0.99;
        this.vy *= 0.99;
        
        // Keep moving slightly
        if (Math.abs(this.vx) < 0.2) this.vx += (Math.random() - 0.5) * 0.1;
        if (Math.abs(this.vy) < 0.2) this.vy += (Math.random() - 0.5) * 0.1;

        // Pulse size based on attention
        this.currentSize = this.size + (this.attention * 3);
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.currentSize, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }
}

function init() {
    resize();
    createParticles();
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Re-balance particle count on resize if needed, 
    // but for now let's just keep existing ones or add if drastic change.
    if (particles.length === 0) createParticles();
}

function createParticles() {
    const area = width * height;
    const count = Math.floor(area * PARTICLE_COUNT_FACTOR);
    particles = [];
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);

    // Update and draw particles
    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
    }

    // Draw connections (The "Attention" Mechanism)
    drawConnections();

    requestAnimationFrame(animate);
}

function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const p1 = particles[i];
            const p2 = particles[j];
            
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONNECTION_DISTANCE) {
                const opacity = 1 - (dist / CONNECTION_DISTANCE);
                
                // If either particle has "attention", the link is stronger/brighter
                const attentionFactor = (p1.attention + p2.attention) / 2;
                
                ctx.beginPath();
                ctx.strokeStyle = `rgba(150, 150, 255, ${opacity * (0.2 + attentionFactor * 0.8)})`;
                ctx.lineWidth = 1 + attentionFactor * 2;
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
            }
        }
    }
}

// Event Listeners
window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    // Optional: Reset particles on huge resize
});

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    
    // Fade out instruction
    const instruction = document.querySelector('.instruction');
    if (instruction) instruction.style.opacity = '0';
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

window.addEventListener('touchstart', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    const instruction = document.querySelector('.instruction');
    if (instruction) instruction.style.opacity = '0';
});

window.addEventListener('touchend', () => {
    mouse.active = false;
});

// Start
init();
