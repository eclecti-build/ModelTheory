const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const statusEl = document.getElementById('status');

let width, height;
let particles = [];
const numParticles = 8000;
let attractorPoints = [];
let coherence = 0;

// Mouse state
const mouse = { x: -1000, y: -1000, active: false };

// Audio state
let audioCtx;
let oscMain, oscHarmonic, lfo, gainMain, filter;
let isAudioInit = false;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.targetIndex = Math.floor(Math.random() * attractorPoints.length);
        this.color = Math.random() > 0.9 ? '#fff' : '#4a4';
    }

    update() {
        if (attractorPoints.length === 0) return;

        const target = attractorPoints[this.targetIndex];
        
        // Calculate distance to mouse
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const distMouse = Math.sqrt(dx*dx + dy*dy);
        
        // Interaction radius
        const radius = 250;

        if (mouse.active && distMouse < radius) {
            // Influence factor based on distance to mouse (closer = stronger pull to target)
            const influence = 1 - (distMouse / radius);
            
            // Pull towards target
            const tx = target.x;
            const ty = target.y;
            
            this.vx += (tx - this.x) * 0.05 * influence;
            this.vy += (ty - this.y) * 0.05 * influence;
            
            // Dampen velocity when stabilizing
            this.vx *= 0.9;
            this.vy *= 0.9;
        } else {
            // High entropy state (Brownian-ish motion + slight repulsion)
            this.vx += (Math.random() - 0.5) * 0.5;
            this.vy += (Math.random() - 0.5) * 0.5;
            
            // Speed limit
            const speed = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
            if (speed > 4) {
                this.vx *= 0.95;
                this.vy *= 0.95;
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 1.5, 1.5);
    }
}

function generateAttractor() {
    attractorPoints = [];
    let x = 0.1, y = 0.1, z = 0.1;
    // Thomas Attractor parameters
    const b = 0.208186;
    const dt = 0.05;
    const scale = Math.min(width, height) / 10;
    
    // Center it
    const cx = width / 2;
    const cy = height / 2;

    for (let i = 0; i < numParticles; i++) {
        // Thomas cyclical attractor
        const dx = Math.sin(y) - b * x;
        const dy = Math.sin(z) - b * y;
        const dz = Math.sin(x) - b * z;

        x += dx * dt;
        y += dy * dt;
        z += dz * dt;

        // 3D projection to 2D
        // Add some rotation
        const angle = Date.now() * 0.0001; // Slow rotation
        const rx = x * Math.cos(angle) - z * Math.sin(angle);
        const rz = x * Math.sin(angle) + z * Math.cos(angle);

        attractorPoints.push({
            x: cx + rx * scale,
            y: cy + y * scale,
            z: rz
        });
    }
}

function initAudio() {
    if (isAudioInit) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        // Main drone
        oscMain = audioCtx.createOscillator();
        oscMain.type = 'sawtooth';
        oscMain.frequency.value = 110; // A2

        // Harmonic drone
        oscHarmonic = audioCtx.createOscillator();
        oscHarmonic.type = 'sine';
        oscHarmonic.frequency.value = 110 * 1.5; // E3

        // LFO for filter
        lfo = audioCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.5;

        // Filter
        filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 200;
        filter.Q.value = 1;

        // Gain
        gainMain = audioCtx.createGain();
        gainMain.gain.value = 0;

        // Connections
        oscMain.connect(filter);
        oscHarmonic.connect(filter);
        filter.connect(gainMain);
        gainMain.connect(audioCtx.destination);
        
        // LFO modulates filter freq
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.value = 500;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        oscMain.start();
        oscHarmonic.start();
        lfo.start();
        
        isAudioInit = true;
    } catch (e) {
        console.error("Audio init failed", e);
    }
}

function updateAudio() {
    if (!isAudioInit) return;
    
    const now = audioCtx.currentTime;
    
    // Volume based on coherence and mouse active
    const targetVol = mouse.active ? 0.3 : 0.05;
    gainMain.gain.setTargetAtTime(targetVol, now, 0.1);
    
    // Filter opens up as coherence increases
    const targetFreq = 200 + (coherence * 5000);
    filter.frequency.setTargetAtTime(targetFreq, now, 0.1);
    
    // Pitch slight detune based on chaos
    const detune = (1 - coherence) * 50;
    oscMain.detune.setTargetAtTime(detune, now, 0.1);
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    generateAttractor();
    
    // Re-init particles if resizing significantly changes things
    // but preserving them is better for visuals
    if (particles.length === 0) {
        for (let i = 0; i < numParticles; i++) {
            particles.push(new Particle());
        }
    }
}

function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);

    // Update attractor shape (slow rotation)
    // We only need to do this occasionally or efficiently
    // Actually let's just rotate the points in draw loop? No, expensive.
    // Let's re-generate attractor every frame? Too expensive.
    // Let's just rotate the projection in generateAttractor if called?
    
    // Optimization: Just update existing attractor points in place for rotation?
    // Let's keep it static for now to save CPU, user provides movement.
    
    let coherentParticles = 0;

    particles.forEach(p => {
        p.update();
        p.draw();
        
        // Check coherence
        const target = attractorPoints[p.targetIndex];
        const dx = p.x - target.x;
        const dy = p.y - target.y;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
            coherentParticles++;
        }
    });

    coherence = coherentParticles / numParticles;
    statusEl.innerText = `COHERENCE: ${Math.floor(coherence * 100)}%`;
    statusEl.style.color = `hsl(${coherence * 120}, 100%, 50%)`;

    updateAudio();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);

window.addEventListener('mousedown', (e) => {
    mouse.active = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
});

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mouseup', () => {
    mouse.active = false;
});

window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouse.active = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}, {passive: false});

window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, {passive: false});

window.addEventListener('touchend', () => {
    mouse.active = false;
});

// Start
resize();
loop();
