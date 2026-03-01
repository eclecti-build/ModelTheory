const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const cols = 40;
const rows = 30;
let colSize, rowSize;

let mouseX = -1000;
let mouseY = -1000;
let isMouseDown = false;
let time = 0;

class Particle {
    constructor(x, y, r, c) {
        this.baseX = x;
        this.baseY = y;
        this.x = x;
        this.y = y;
        this.r = r;
        this.c = c;
        this.vx = 0;
        this.vy = 0;
        this.size = 2;
        this.color = '#333';
        this.energy = 0;
    }

    update() {
        // Return to base position
        const dx = this.baseX - this.x;
        const dy = this.baseY - this.y;
        
        this.vx += dx * 0.05;
        this.vy += dy * 0.05;
        
        this.vx *= 0.85; // Damping
        this.vy *= 0.85;

        // Interaction with mouse
        const mouseDx = mouseX - this.x;
        const mouseDy = mouseY - this.y;
        const dist = Math.sqrt(mouseDx * mouseDx + mouseDy * mouseDy);
        const maxDist = 150;

        if (dist < maxDist) {
            const force = (maxDist - dist) / maxDist;
            const dirX = mouseDx / dist;
            const dirY = mouseDy / dist;
            
            // Repulse
            this.vx -= dirX * force * 2;
            this.vy -= dirY * force * 2;
            
            this.energy = Math.min(this.energy + force * 0.2, 1);
        }

        // Ripple propagation (simplified neighbor influence)
        // We could iterate neighbors but for performance let's keep it simple or optimize later.
        // Actually let's just use wave function based on time and distance from center for background ambient
        
        // Ambient movement
        const timeOffset = (this.c * 0.1) + (this.r * 0.1) + time * 0.002;
        this.x += Math.sin(timeOffset) * 0.2;
        this.y += Math.cos(timeOffset) * 0.2;

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;

        // Decay energy
        this.energy *= 0.95;
    }

    draw() {
        // Color based on energy and position
        const r = Math.floor(50 + this.energy * 200);
        const g = Math.floor(50 + (this.x / width) * 50 + this.energy * 100);
        const b = Math.floor(100 + (this.y / height) * 155 + this.energy * 50);
        
        const size = this.size + this.energy * 4;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.5 + this.energy * 0.5})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouseX = e.clientX - rect.left;
        mouseY = e.clientY - rect.top;
    });
    window.addEventListener('mousedown', () => {
        isMouseDown = true;
        pulse();
    });
    window.addEventListener('mouseup', () => {
        isMouseDown = false;
    });
    
    // Create particles
    createParticles();
    
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createParticles();
}

function createParticles() {
    particles = [];
    colSize = width / (cols + 1);
    rowSize = height / (rows + 1);

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const x = (c + 1) * colSize;
            const y = (r + 1) * rowSize;
            particles.push(new Particle(x, y, r, c));
        }
    }
}

function pulse() {
    particles.forEach(p => {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 300) {
            p.vx += (dx / dist) * 20;
            p.vy += (dy / dist) * 20;
            p.energy = 1;
        }
    });
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)'; // Trail effect
    ctx.fillRect(0, 0, width, height);
    
    time += 16;
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Draw connecting lines for nearby high-energy particles
    ctx.strokeStyle = 'rgba(200, 200, 255, 0.1)';
    ctx.lineWidth = 0.5;
    
    // Optimization: only check neighbors in grid to avoid O(N^2)
    // Since particles are stored in row-major order:
    // Right neighbor: i + 1 (if not last col)
    // Bottom neighbor: i + cols
    
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        
        // Right neighbor
        if ((i + 1) % cols !== 0) {
            const right = particles[i + 1];
            if (p.energy > 0.1 || right.energy > 0.1) {
                const dist = Math.hypot(p.x - right.x, p.y - right.y);
                if (dist < colSize * 1.5) {
                    const alpha = (p.energy + right.energy) * 0.2;
                    ctx.strokeStyle = `rgba(100, 200, 255, ${alpha})`;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(right.x, right.y);
                    ctx.stroke();
                }
            }
        }
        
        // Bottom neighbor
        if (i + cols < particles.length) {
            const bottom = particles[i + cols];
            if (p.energy > 0.1 || bottom.energy > 0.1) {
                const dist = Math.hypot(p.x - bottom.x, p.y - bottom.y);
                if (dist < rowSize * 1.5) {
                     const alpha = (p.energy + bottom.energy) * 0.2;
                    ctx.strokeStyle = `rgba(100, 200, 255, ${alpha})`;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(bottom.x, bottom.y);
                    ctx.stroke();
                }
            }
        }
    }

    requestAnimationFrame(animate);
}

init();
