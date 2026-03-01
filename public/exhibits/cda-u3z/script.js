// Configuration
const CONFIG = {
    particleCount: 150,
    connectionDistance: 100,
    baseSpeed: 0.5,
    driftSpeed: 0.02,
    color: '#e0e0e0',
    backgroundColor: '#0a0a0a'
};

// State
let canvas, ctx;
let particles = [];
let width, height;
let targetX, targetY;
let isInteracting = false;
let audioContext;
let oscillator;
let gainNode;

// Simple hash function for pseudo-random numbers based on string
function stringHash(str) {
    let hash = 0;
    if (str.length === 0) return hash;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
}

// Pseudo-random generator seeded by hash
class seededRandom {
    constructor(seed) {
        this.seed = seed;
    }
    next() {
        this.seed = (this.seed * 9301 + 49297) % 233280;
        return this.seed / 233280;
    }
}

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * CONFIG.baseSpeed;
        this.vy = (Math.random() - 0.5) * CONFIG.baseSpeed;
        this.size = Math.random() * 2 + 1;
        this.targetX = null;
        this.targetY = null;
    }

    update() {
        // Base movement
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Interaction drift
        if (this.targetX !== null && this.targetY !== null) {
            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist > 0) {
                // Gentle attraction
                this.vx += (dx / dist) * CONFIG.driftSpeed;
                this.vy += (dy / dist) * CONFIG.driftSpeed;
            }
            
            // Damping
            this.vx *= 0.99;
            this.vy *= 0.99;
        } else {
             // Random wander when idle
             this.vx += (Math.random() - 0.5) * 0.01;
             this.vy += (Math.random() - 0.5) * 0.01;
             // Speed limit
             const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
             if (speed > CONFIG.baseSpeed * 2) {
                 this.vx = (this.vx / speed) * CONFIG.baseSpeed * 2;
                 this.vy = (this.vy / speed) * CONFIG.baseSpeed * 2;
             }
        }
    }

    draw() {
        ctx.fillStyle = CONFIG.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    canvas = document.getElementById('canvas');
    ctx = canvas.getContext('2d');
    
    resize();
    window.addEventListener('resize', resize);

    // Initialize particles
    for (let i = 0; i < CONFIG.particleCount; i++) {
        particles.push(new Particle());
    }

    // Input handling
    const input = document.getElementById('input');
    input.addEventListener('input', (e) => {
        const val = e.target.value;
        if (val.length > 0) {
            isInteracting = true;
            updateTargetFromInput(val);
            if (!audioContext) initAudio();
            updateAudio(val);
        } else {
            isInteracting = false;
            resetTargets();
        }
    });

    // Start loop
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function updateTargetFromInput(text) {
    const hash = stringHash(text);
    const rng = new seededRandom(hash);
    
    // Create a "center of gravity" for this concept based on hash
    const centerX = rng.next() * width;
    const centerY = rng.next() * height;
    
    // Update UI status
    const status = document.getElementById('status');
    status.innerText = `Vector: [${(centerX/width).toFixed(2)}, ${(centerY/height).toFixed(2)}]\nLatent ID: ${hash}`;

    // Assign new targets to particles based on the concept seed
    // This makes the particles swarm into a unique shape for each word
    particles.forEach((p, i) => {
        // Use the RNG to give each particle a deterministic offset from the center
        // simulating the "shape" of the concept in high-dimensional space projected to 2D
        const angle = rng.next() * Math.PI * 2;
        const radius = rng.next() * Math.min(width, height) * 0.3; // Spread out
        
        p.targetX = centerX + Math.cos(angle) * radius;
        p.targetY = centerY + Math.sin(angle) * radius;
    });
}

function resetTargets() {
    particles.forEach(p => {
        p.targetX = null;
        p.targetY = null;
    });
    document.getElementById('status').innerText = "Waiting for input...";
    if (gainNode) {
        gainNode.gain.setTargetAtTime(0, audioContext.currentTime, 0.5);
    }
}

function drawConnections() {
    ctx.strokeStyle = `rgba(224, 224, 224, 0.1)`;
    ctx.lineWidth = 0.5;

    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONFIG.connectionDistance) {
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
}

function animate() {
    ctx.fillStyle = CONFIG.backgroundColor;
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    drawConnections();
    requestAnimationFrame(animate);
}

// Audio
function initAudio() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        oscillator = audioContext.createOscillator();
        gainNode = audioContext.createGain();
        
        oscillator.type = 'sine';
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.start();
        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
    } catch (e) {
        console.warn("Web Audio API not supported");
    }
}

function updateAudio(text) {
    if (!audioContext) return;
    
    const hash = stringHash(text);
    const rng = new seededRandom(hash);
    
    // Map hash to frequency
    const baseFreq = 100 + (rng.next() * 400); // 100Hz - 500Hz
    
    oscillator.frequency.setTargetAtTime(baseFreq, audioContext.currentTime, 0.1);
    gainNode.gain.setTargetAtTime(0.1, audioContext.currentTime, 0.1);
}

// Start
init();
