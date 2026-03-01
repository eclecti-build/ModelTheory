const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const statusEl = document.getElementById('status');

let width, height;
let centerX, centerY;
const particles = [];
const numParticles = 800;
const PHI = (1 + Math.sqrt(5)) / 2; // 1.618...

// Audio State
let audioCtx;
let masterGain;
let noiseNode;
let filters = [];
let audioStarted = false;

// Simulation State
let tuning = 1.0; // Current tuning value
let targetTuning = 1.0; // Where the mouse wants us to be
let error = 1.0; // Distance from PHI

class Particle {
    constructor(index) {
        this.index = index;
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.targetX = 0;
        this.targetY = 0;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
    }

    update() {
        // Calculate target position based on Phyllotaxis formula
        // r = c * sqrt(n)
        // theta = n * angle
        
        // We map tuning to angle. 
        // tuning = 1.0 -> 137.5 degrees (ideal)
        // However, let's map user input (0-1) to a range of angles.
        // Let's say range is [130, 145] degrees.
        // Actually, let's map tuning directly to the angle multiplier.
        // Ideally, angle = tuning * 2 * PI
        // But let's make it so tuning represents the ratio itself.
        
        const currentRatio = tuning;
        const angle = currentRatio * 2 * Math.PI;
        
        const spread = 8 + (error * 20); // Spread out more when error is high
        const r = spread * Math.sqrt(this.index);
        const theta = this.index * angle;

        this.targetX = centerX + r * Math.cos(theta);
        this.targetY = centerY + r * Math.sin(theta);

        // Movement logic:
        // Brownian motion when far from PHI
        // Spring force to target when close to PHI
        
        const brownianStrength = Math.max(0, error - 0.001) * 2;
        const attractionStrength = Math.max(0, 1 - error * 10) * 0.1 + 0.01;

        this.vx += (Math.random() - 0.5) * brownianStrength;
        this.vy += (Math.random() - 0.5) * brownianStrength;

        // Spring to target
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        
        this.vx += dx * attractionStrength;
        this.vy += dy * attractionStrength;

        // Damping
        this.vx *= 0.9;
        this.vy *= 0.9;

        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        const alpha = 1 - (Math.sqrt(Math.pow(this.x - centerX, 2) + Math.pow(this.y - centerY, 2)) / (Math.min(width, height) / 2));
        if (alpha < 0) return;

        // Color based on error
        const hue = Math.max(0, 180 - (error * 3000));
        const sat = 80;
        const light = 50;
        
        ctx.fillStyle = `hsla(${hue}, ${sat}%, ${light}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle(i));
    }
    window.addEventListener('resize', resize);
    
    // Interaction
    document.addEventListener('mousemove', handleInput);
    document.addEventListener('touchmove', handleInput);
    document.addEventListener('mousedown', startAudio);
    document.addEventListener('touchstart', startAudio);
    
    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;
}

function handleInput(e) {
    let x;
    if (e.touches) {
        x = e.touches[0].clientX;
    } else {
        x = e.clientX;
    }
    
    // Map x position to a tuning range around PHI
    // Let's say window width maps to PHI +/- 0.1
    const range = 0.2; // +/- 0.1
    const normalizedX = x / width;
    targetTuning = (PHI - 0.1) + (normalizedX * range);
    
    // Update error
    error = Math.abs(targetTuning - PHI);
    
    // Update UI
    if (error < 0.001) {
        statusEl.textContent = "LOCKED";
        statusEl.style.opacity = 1;
        statusEl.style.color = "#0f0";
    } else if (error < 0.01) {
        statusEl.textContent = "CLOSING IN";
        statusEl.style.opacity = 0.5;
        statusEl.style.color = "#fff";
    } else {
        statusEl.style.opacity = 0;
    }
    
    // Update Audio
    if (audioStarted) {
        updateAudio();
    }
}

function startAudio() {
    if (audioStarted) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    // Create Noise
    const bufferSize = 2 * audioCtx.sampleRate;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }
    
    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = noiseBuffer;
    noiseNode.loop = true;
    noiseNode.start(0);
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.1;
    
    // Create Filter Bank (Harmonic Series)
    const frequencies = [220, 330, 440, 550, 660, 880]; // A major-ish series
    
    frequencies.forEach(freq => {
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = freq;
        filter.Q.value = 0.1; // Start with low Q (wide band, noisy)
        
        const gain = audioCtx.createGain();
        gain.gain.value = 1 / frequencies.length;
        
        noiseNode.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        
        filters.push(filter);
    });
    
    masterGain.connect(audioCtx.destination);
    
    audioStarted = true;
    overlay.style.opacity = 0; // Hide instructions
}

function updateAudio() {
    if (!audioStarted || !masterGain) return;

    // Inverse relationship: lower error -> higher Q
    // We want Q to go from ~0.1 (noise) to ~50 (pure tone)
    
    // Clamp error for calculation safety
    const safeError = Math.max(0.0001, error);
    
    // Non-linear mapping makes the "snap" feel better
    const qValue = 0.1 + (1 / Math.pow(safeError * 20, 2)); 
    const clampedQ = Math.min(qValue, 100);
    
    filters.forEach(filter => {
        // Ramp values to avoid popping
        filter.Q.setTargetAtTime(clampedQ, audioCtx.currentTime, 0.1);
    });
    
    // Also modulate volume slightly based on lock
    const vol = 0.1 + (clampedQ > 10 ? 0.05 : 0);
    masterGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
}


function loop() {
    // Smooth tuning
    tuning += (targetTuning - tuning) * 0.1;
    
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)'; // Trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(loop);
}

init();
