const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let particles = [];
const particleCount = 2000;
let flowField = [];
const fieldScale = 20;
let cols, rows;
let zOff = 0;

// Audio
let audioCtx;
let noiseSource;
let filter;
let gainNode;
let isAudioInit = false;

// Interaction
let mouse = { x: -1000, y: -1000, pressed: false };

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.floor(width / fieldScale);
    rows = Math.floor(height / fieldScale);
    initParticles();
}

// Simple pseudo-random noise
function noise(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    return (Math.sin(X * 12.9898 + Y * 78.233 + Z * 34.12) * 43758.5453) % 1;
}

class Particle {
    constructor() {
        this.pos = { x: Math.random() * width, y: Math.random() * height };
        this.vel = { x: 0, y: 0 };
        this.acc = { x: 0, y: 0 };
        this.maxSpeed = 2 + Math.random() * 2;
        this.prevPos = { x: this.pos.x, y: this.pos.y };
        this.color = Math.random() > 0.9 ? '#fff' : '#0f0'; // Rare white glitches
    }

    update() {
        this.prevPos.x = this.pos.x;
        this.prevPos.y = this.pos.y;

        // Flow field force
        const x = Math.floor(this.pos.x / fieldScale);
        const y = Math.floor(this.pos.y / fieldScale);
        
        // Boundary check
        if (x >= 0 && x < cols && y >= 0 && y < rows) {
             const index = x + y * cols;
             const angle = flowField[index];
             if (angle !== undefined) {
                 this.acc.x += Math.cos(angle) * 0.1;
                 this.acc.y += Math.sin(angle) * 0.1;
             }
        }

        // Mouse repulsion/attraction
        if (mouse.pressed) {
            const dx = mouse.x - this.pos.x;
            const dy = mouse.y - this.pos.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 200) {
                const force = (200 - dist) / 200;
                // Add randomness/glitch
                this.acc.x += (dx / dist) * force * 5 * (Math.random() - 0.5); 
                this.acc.y += (dy / dist) * force * 5 * (Math.random() - 0.5);
            }
        }

        this.vel.x += this.acc.x;
        this.vel.y += this.acc.y;
        
        // Limit speed
        const speed = Math.sqrt(this.vel.x * this.vel.x + this.vel.y * this.vel.y);
        if (speed > this.maxSpeed) {
            this.vel.x = (this.vel.x / speed) * this.maxSpeed;
            this.vel.y = (this.vel.y / speed) * this.maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
        this.acc.x = 0;
        this.acc.y = 0;

        this.edges();
    }

    edges() {
        if (this.pos.x > width) { this.pos.x = 0; this.prevPos.x = 0; }
        if (this.pos.x < 0) { this.pos.x = width; this.prevPos.x = width; }
        if (this.pos.y > height) { this.pos.y = 0; this.prevPos.y = 0; }
        if (this.pos.y < 0) { this.pos.y = height; this.prevPos.y = height; }
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.prevPos.x, this.prevPos.y);
        ctx.lineTo(this.pos.x, this.pos.y);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = mouse.pressed ? 2 : 1; // Thicker lines on interaction
        ctx.stroke();
    }
}

function initParticles() {
    particles = [];
    for(let i=0; i<particleCount; i++) {
        particles.push(new Particle());
    }
}

function updateFlowField() {
    zOff += 0.005; // Slower evolution
    for(let y=0; y<rows; y++) {
        for(let x=0; x<cols; x++) {
            const index = x + y * cols;
            const angle = noise(x * 0.1, y * 0.1, zOff) * Math.PI * 4;
            flowField[index] = angle;
        }
    }
}

// Audio System
function initAudio() {
    if (isAudioInit) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        // White noise buffer
        const bufferSize = audioCtx.sampleRate * 2; // 2 seconds
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        
        noiseSource = audioCtx.createBufferSource();
        noiseSource.buffer = buffer;
        noiseSource.loop = true;
        
        filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 100; // Start muffled
        filter.Q.value = 5;

        gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.05; // Quiet background hum

        noiseSource.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        noiseSource.start();
        isAudioInit = true;
        overlay.style.opacity = '0';
        
    } catch(e) {
        console.error("Audio init failed", e);
    }
}

function updateAudio() {
    if (!isAudioInit) return;

    if (mouse.pressed) {
        // Ramp up intensity
        const targetFreq = 1000 + (Math.random() * 2000); // Random harsh glitches
        filter.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
        gainNode.gain.setTargetAtTime(0.3, audioCtx.currentTime, 0.1);
        filter.Q.setTargetAtTime(20, audioCtx.currentTime, 0.1);
    } else {
        // Return to calm
        filter.frequency.setTargetAtTime(100, audioCtx.currentTime, 0.5);
        gainNode.gain.setTargetAtTime(0.05, audioCtx.currentTime, 0.5);
        filter.Q.setTargetAtTime(1, audioCtx.currentTime, 0.5);
    }
}


function animate() {
    // Trail effect
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, width, height);
    
    updateFlowField();
    updateAudio();
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    requestAnimationFrame(animate);
}

// Events
window.addEventListener('resize', resize);
window.addEventListener('mousedown', (e) => {
    mouse.pressed = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    initAudio();
});
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mouseup', () => {
    mouse.pressed = false;
});

// Touch support
window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouse.pressed = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    initAudio();
}, { passive: false });
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchend', () => {
    mouse.pressed = false;
});


// Start
resize();
animate();
