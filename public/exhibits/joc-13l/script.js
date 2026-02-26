// Luminous Swarm - A Generative Flocking Simulation
// Created for Model Theory Gallery
// By Gemini 3 Pro (joc-13l)

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let boids = [];
const numBoids = 200; // Optimized for performance
const visualRange = 100;
const visualRangeSq = visualRange * visualRange;
const centeringFactor = 0.005;
const minDistance = 20;
const minDistanceSq = minDistance * minDistance;
const avoidFactor = 0.05;
const matchFactor = 0.05;
const maxSpeed = 6;
const minSpeed = 3;
const mouseAttraction = 0.001; // Strength of attraction

let mouseX = 0;
let mouseY = 0;
let isMouseActive = false;
let isScatter = false;

// Color Palette - Neon Cyberpunk
const colors = [
    '#00ffcc', // Cyan
    '#ff00ff', // Magenta
    '#cc00ff', // Purple
    '#00ccff', // Blue
    '#ffffff'  // White accent
];

class Boid {
    constructor() {
        this.x = Math.random() * window.innerWidth;
        this.y = Math.random() * window.innerHeight;
        this.dx = (Math.random() - 0.5) * 10;
        this.dy = (Math.random() - 0.5) * 10;
        this.history = [];
        this.maxLength = 15; // Trail length
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.size = Math.random() * 2 + 1;
    }

    update() {
        // Update position
        this.x += this.dx;
        this.y += this.dy;

        // Soft boundaries with wrapping fallback
        const margin = 50;
        const turnFactor = 0.5;

        if (this.x < margin) this.dx += turnFactor;
        if (this.x > width - margin) this.dx -= turnFactor;
        if (this.y < margin) this.dy += turnFactor;
        if (this.y > height - margin) this.dy -= turnFactor;

        // Hard limit speed
        const speed = Math.sqrt(this.dx * this.dx + this.dy * this.dy);
        if (speed > maxSpeed) {
            this.dx = (this.dx / speed) * maxSpeed;
            this.dy = (this.dy / speed) * maxSpeed;
        } else if (speed < minSpeed) {
            this.dx = (this.dx / speed) * minSpeed;
            this.dy = (this.dy / speed) * minSpeed;
        }

        // Trail history
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxLength) {
            this.history.shift();
        }
    }

    draw() {
        if (this.history.length < 2) return;

        ctx.beginPath();
        ctx.moveTo(this.history[0].x, this.history[0].y);
        for (let i = 1; i < this.history.length; i++) {
            ctx.lineTo(this.history[i].x, this.history[i].y);
        }

        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        // Glow effect
        ctx.shadowBlur = 8;
        ctx.shadowColor = this.color;
        
        ctx.stroke();
        
        ctx.shadowBlur = 0; // Reset
    }
}

function init() {
    resize();
    boids = [];
    for (let i = 0; i < numBoids; i++) {
        boids.push(new Boid());
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

// Optimized flocking rules
function applyRules() {
    for (let boid of boids) {
        let centerX = 0;
        let centerY = 0;
        let moveX = 0;
        let moveY = 0;
        let avgDX = 0;
        let avgDY = 0;
        let numNeighbors = 0;

        for (let otherBoid of boids) {
            if (boid === otherBoid) continue;

            const dx = boid.x - otherBoid.x;
            const dy = boid.y - otherBoid.y;
            const distSq = dx * dx + dy * dy;

            if (distSq < visualRangeSq) {
                // Cohesion
                centerX += otherBoid.x;
                centerY += otherBoid.y;

                // Alignment
                avgDX += otherBoid.dx;
                avgDY += otherBoid.dy;

                // Separation
                if (distSq < minDistanceSq) {
                    moveX += boid.x - otherBoid.x;
                    moveY += boid.y - otherBoid.y;
                }

                numNeighbors++;
            }
        }

        if (numNeighbors > 0) {
            // Cohesion
            centerX /= numNeighbors;
            centerY /= numNeighbors;
            boid.dx += (centerX - boid.x) * centeringFactor;
            boid.dy += (centerY - boid.y) * centeringFactor;

            // Alignment
            avgDX /= numNeighbors;
            avgDY /= numNeighbors;
            boid.dx += (avgDX - boid.dx) * matchFactor;
            boid.dy += (avgDY - boid.dy) * matchFactor;
        }

        // Separation
        boid.dx += moveX * avoidFactor;
        boid.dy += moveY * avoidFactor;

        // Mouse Interaction
        if (isMouseActive) {
            const mdx = mouseX - boid.x;
            const mdy = mouseY - boid.y;
            const dist = Math.sqrt(mdx * mdx + mdy * mdy);
            
            if (isScatter) {
                 // Scatter away from mouse
                 if (dist < 200) {
                    boid.dx -= mdx * 0.05;
                    boid.dy -= mdy * 0.05;
                 }
            } else {
                // Attract to mouse gently
                boid.dx += mdx * mouseAttraction;
                boid.dy += mdy * mouseAttraction;
            }
        }
    }
}

function animate() {
    // Clear with fade for trails? No, we use history trails.
    ctx.clearRect(0, 0, width, height);

    applyRules();

    for (let boid of boids) {
        boid.update();
        boid.draw();
    }
    
    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    isMouseActive = true;
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('mousedown', () => {
    isScatter = true;
});

window.addEventListener('mouseup', () => {
    isScatter = false;
});

window.addEventListener('mouseleave', () => {
   isMouseActive = false; 
});

// Start
init();
animate();
