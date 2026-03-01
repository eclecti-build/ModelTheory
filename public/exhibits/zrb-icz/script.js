const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const GRID_SIZE = 30; // Closer grid for more density
let cols, rows;

// Mouse interaction
let mouse = { x: -1000, y: -1000, active: false };

class Particle {
    constructor(x, y, ix, iy) {
        this.x = x;
        this.y = y;
        this.baseX = x;
        this.baseY = y;
        this.ix = ix; // Grid index X
        this.iy = iy; // Grid index Y
        this.vx = 0;
        this.vy = 0;
        this.energy = 0; // 0 to 1
        this.neighbors = []; // Indices of neighbors
    }

    update() {
        // 1. Interaction with Mouse
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = 150;

        if (dist < maxDist) {
            const force = (maxDist - dist) / maxDist;
            const angle = Math.atan2(dy, dx);
            const repel = 2 * force; // Repel strength
            
            this.vx -= Math.cos(angle) * repel;
            this.vy -= Math.sin(angle) * repel;
            
            // Add energy on hover
            this.energy = Math.min(this.energy + 0.05, 1);
        }

        // 2. Physics (Spring back to base)
        const spring = 0.05;
        const friction = 0.92;
        
        this.vx += (this.baseX - this.x) * spring;
        this.vy += (this.baseY - this.y) * spring;
        
        this.vx *= friction;
        this.vy *= friction;
        
        this.x += this.vx;
        this.y += this.vy;

        // 3. Energy Decay & Propagation
        this.energy *= 0.96; // Decay

        // Chance to spark neighbor if high energy
        if (this.energy > 0.8 && Math.random() < 0.1) {
            const neighborIdx = this.neighbors[Math.floor(Math.random() * this.neighbors.length)];
            if (neighborIdx !== undefined) {
                particles[neighborIdx].energy = Math.min(particles[neighborIdx].energy + 0.3, 1);
            }
        }
    }

    draw() {
        // Draw particle
        const size = 1 + this.energy * 2;
        const alpha = 0.2 + this.energy * 0.8;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(100, 200, 255, ${alpha})`;
        ctx.fill();

        // Draw connections to neighbors
        // We only draw to "right" and "down" to avoid double drawing
        // But for propagation logic we need all neighbors. 
        // For drawing, we can just check if neighbor index > current index? 
        // Or just rely on the stored neighbors.
        // Let's just draw lines to all neighbors but with very low alpha if energy is low.
        
        for (let nIdx of this.neighbors) {
            if (nIdx < this.index) continue; // Avoid double drawing
            const n = particles[nIdx];
            // Only draw if one of us has energy or random chance
            const avgEnergy = (this.energy + n.energy) / 2;
            
            if (avgEnergy > 0.05) {
                ctx.beginPath();
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(n.x, n.y);
                ctx.strokeStyle = `rgba(100, 200, 255, ${avgEnergy * 0.6})`;
                ctx.lineWidth = 0.5 + avgEnergy;
                ctx.stroke();
            }
        }
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', e => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
    });
    window.addEventListener('touchmove', e => {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
    });
    // Add random pulses automatically
    setInterval(() => {
        if (!mouse.active && particles.length > 0) {
            const p = particles[Math.floor(Math.random() * particles.length)];
            p.energy = 1;
            // Create a small explosion of energy
            p.neighbors.forEach(n => particles[n].energy = 0.8);
        }
    }, 2000); // Every 2 seconds

    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createGrid();
}

function createGrid() {
    particles = [];
    cols = Math.ceil(width / GRID_SIZE);
    rows = Math.ceil(height / GRID_SIZE);
    
    // 1. Create particles
    for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= rows; j++) {
            const x = i * GRID_SIZE;
            const y = j * GRID_SIZE;
            particles.push(new Particle(x, y, i, j));
        }
    }

    // 2. Link neighbors
    // Helper to get index
    const getIdx = (i, j) => {
        if (i < 0 || i > cols || j < 0 || j > rows) return -1;
        return i * (rows + 1) + j;
    };

    particles.forEach((p, idx) => {
        p.index = idx; // Store flat index
        const { ix, iy } = p;
        const potentialNeighbors = [
            [ix + 1, iy], // Right
            [ix - 1, iy], // Left
            [ix, iy + 1], // Down
            [ix, iy - 1]  // Up
        ];
        
        potentialNeighbors.forEach(([nx, ny]) => {
            const n = getIdx(nx, ny);
            if (n !== -1) p.neighbors.push(n);
        });
    });
}

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 10, 0.3)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

init();
