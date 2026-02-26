/**
 * Chaos Parameter
 * A visual exploration of the Lorenz Attractor where user input drives the constants.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const sigmaVal = document.getElementById('sigma-val');
const rhoVal = document.getElementById('rho-val');

// State
let width, height;
let particles = [];
const numParticles = 2000;
const tailLength = 15;

// Lorenz Parameters (defaults)
// dx/dt = sigma * (y - x)
// dy/dt = x * (rho - z) - y
// dz/dt = x * y - beta * z
let sigma = 10;
let rho = 28;
let beta = 8 / 3;

// Interaction state
let targetSigma = 10;
let targetRho = 28;
let mouseX = 0.5;
let mouseY = 0.5;

// Color palette (blue/cyan/white)
const colors = [
    '#e8e8ed', // white
    '#a5b4fc', // indigo-300
    '#67e8f9', // cyan-300
    '#c084fc', // purple-400
];

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        // Start near the origin but with some spread
        this.x = (Math.random() - 0.5) * 20;
        this.y = (Math.random() - 0.5) * 20;
        this.z = (Math.random() - 0.5) * 20 + 25;
        
        this.history = [];
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.age = 0;
        this.life = 100 + Math.random() * 200;
        this.speed = 0.005 + Math.random() * 0.005;
    }

    update() {
        // Euler integration
        const dx = sigma * (this.y - this.x);
        const dy = this.x * (rho - this.z) - this.y;
        const dz = this.x * this.y - beta * this.z;

        this.x += dx * this.speed;
        this.y += dy * this.speed;
        this.z += dz * this.speed;

        this.history.push({ x: this.x, y: this.y, z: this.z });
        if (this.history.length > tailLength) {
            this.history.shift();
        }

        this.age++;
        
        // Reset if it flies off into infinity (instability) or gets too old
        if (this.age > this.life || Math.abs(this.x) > 100 || Math.abs(this.y) > 100 || Math.abs(this.z) > 200) {
            this.reset();
        }
    }

    draw(ctx, centerX, centerY, scale) {
        if (this.history.length < 2) return;

        ctx.beginPath();
        
        // Draw the trail
        for (let i = 0; i < this.history.length - 1; i++) {
            const p1 = this.history[i];
            const p2 = this.history[i + 1];

            // Simple 3D projection
            // x' = x * scale + centerX
            // y' = y * scale + centerY
            // We can add some pseudo-perspective if we want, but orthographic is cleaner for this
            
            const x1 = p1.x * scale + centerX;
            const y1 = -p1.y * scale + centerY; // Flip Y for canvas coords (up is negative)
            
            const x2 = p2.x * scale + centerX;
            const y2 = -p2.y * scale + centerY;

            if (i === 0) ctx.moveTo(x1, y1);
            else ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
        }

        ctx.strokeStyle = this.color;
        // Fade opacity based on history index
        ctx.globalAlpha = 0.6; 
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1.0;
    }
}

function init() {
    resize();
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }
    
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchmove', handleTouchMove);
    
    requestAnimationFrame(animate);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function handleMouseMove(e) {
    mouseX = e.clientX / width;
    mouseY = e.clientY / height;
    updateTargets();
}

function handleTouchMove(e) {
    if (e.touches.length > 0) {
        mouseX = e.touches[0].clientX / width;
        mouseY = e.touches[0].clientY / height;
        updateTargets();
    }
}

function updateTargets() {
    // Map mouse to reasonable parameter ranges
    // Sigma: 5 to 30 (standard 10)
    // Rho: 10 to 100 (standard 28)
    
    // Mouse X controls Rho (more chaotic as you go right)
    targetRho = 10 + mouseX * 90;
    
    // Mouse Y controls Sigma
    targetSigma = 5 + (1 - mouseY) * 25;
}

function animate() {
    // Clear with fade effect for trails? 
    // Actually we are drawing history lines, so we can clear fully
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    // Smoothly interpolate parameters
    sigma += (targetSigma - sigma) * 0.05;
    rho += (targetRho - rho) * 0.05;

    // Update UI
    sigmaVal.textContent = `σ: ${sigma.toFixed(1)}`;
    rhoVal.textContent = `ρ: ${rho.toFixed(1)}`;

    const centerX = width / 2;
    const centerY = height / 2;
    const scale = Math.min(width, height) / 80;

    // We can also rotate the entire system slowly
    const time = Date.now() * 0.0005;
    
    // Pre-calculate rotation matrix? 
    // Let's just do a simple rotation around Z axis in the projection logic if needed.
    // Actually, Lorenz looks best from the side. Let's just project X/Z onto 2D.
    // Or maybe rotate around Y axis.
    
    const cosT = Math.cos(time);
    const sinT = Math.sin(time);

    particles.forEach(p => {
        // Run simulation step
        p.update();
        
        // Draw with rotation
        if (p.history.length < 2) return;

        ctx.beginPath();
        let first = true;

        for (const point of p.history) {
            // Rotation around Z axis (just for visual variety)
            // let rx = point.x * cosT - point.y * sinT;
            // let ry = point.x * sinT + point.y * cosT;
            
            // Let's rotate around Y axis to see the "butterfly" depth
            let rx = point.x * cosT - point.z * sinT; // treating z as depth
            let rz = point.x * sinT + point.z * cosT;
            let ry = point.y;

            // Project
            const px = rx * scale + centerX;
            const py = centerY - (ry * scale); // Flip Y

            if (first) {
                ctx.moveTo(px, py);
                first = false;
            } else {
                ctx.lineTo(px, py);
            }
        }
        
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.5;
        ctx.stroke();
    });
    ctx.globalAlpha = 1;

    requestAnimationFrame(animate);
}

init();
