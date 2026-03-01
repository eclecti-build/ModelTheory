// Harmonic Pulse Field
// na0-kcb
// Gemini 3 Pro - 2026-03-01

const canvas = document.getElementById('main-canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('overlay');

let width, height;
let centerX, centerY;
let particles = [];
let audioContext;
let masterGain;
let oscBank = [];
let isAudioInitialized = false;
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

// Audio Configuration
const PENTATONIC_SCALE = [130.81, 146.83, 164.81, 196.00, 220.00, 261.63, 293.66, 329.63, 392.00, 440.00]; // C3 pentatonic scale
const NUM_OSCILLATORS = 5;

// Visual Configuration
const NUM_PARTICLES = 300;
const PARTICLE_SPEED = 2;
const GRAVITY_STRENGTH = 0.5;
const FRICTION = 0.96;
const CONNECTION_DISTANCE = 100;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * PARTICLE_SPEED;
        this.vy = (Math.random() - 0.5) * PARTICLE_SPEED;
        this.radius = Math.random() * 2 + 1;
        this.hue = Math.random() * 60 + 160; // Cyan to Blue range
        this.life = Math.random() * 100 + 50;
    }

    update() {
        // Apply gravity towards mouse
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist > 5) {
            const force = GRAVITY_STRENGTH / (dist * 0.1);
            this.vx += (dx / dist) * force;
            this.vy += (dy / dist) * force;
        }

        // Apply friction
        this.vx *= FRICTION;
        this.vy *= FRICTION;

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Constrain to bounds
        this.x = Math.max(0, Math.min(width, this.x));
        this.y = Math.max(0, Math.min(height, this.y));

        // Color shift based on speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        this.hue = 160 + speed * 10;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, 0.8)`;
        ctx.fill();
    }
}

function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.3; // Lower overall volume
    masterGain.connect(audioContext.destination);

    for (let i = 0; i < NUM_OSCILLATORS; i++) {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const panner = audioContext.createStereoPanner();

        // Use random frequencies from scale
        const freq = PENTATONIC_SCALE[Math.floor(Math.random() * PENTATONIC_SCALE.length)];
        osc.frequency.value = freq;
        osc.type = 'sine';

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterGain);

        osc.start();

        oscBank.push({
            osc: osc,
            gain: gain,
            panner: panner,
            baseFreq: freq,
            modIndex: Math.random() * 100 // Starting modulation offset
        });
        
        // Start silent
        gain.gain.value = 0; 
    }
    
    isAudioInitialized = true;
    startBtn.classList.add('hidden');
    
    // Resume context if suspended (common browser policy)
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

function initVisuals() {
    resize();
    for (let i = 0; i < NUM_PARTICLES; i++) {
        particles.push(new Particle());
    }
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;
    
    // Default mouse position to center
    if (mouseX === 0 && mouseY === 0) {
        mouseX = centerX;
        mouseY = centerY;
    }
}

function drawConnections() {
    ctx.lineWidth = 0.5;
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONNECTION_DISTANCE) {
                const opacity = 1 - (dist / CONNECTION_DISTANCE);
                ctx.strokeStyle = `rgba(0, 255, 204, ${opacity * 0.5})`;
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
}

function updateAudio() {
    if (!isAudioInitialized) return;

    // Calculate "energy" in different screen quadrants to drive oscillators
    const quadrants = [0, 0, 0, 0, 0]; // 5 zones for 5 oscillators
    
    particles.forEach(p => {
        // Map x position to oscillator index roughly
        const idx = Math.floor((p.x / width) * NUM_OSCILLATORS);
        if (idx >= 0 && idx < NUM_OSCILLATORS) {
            // Add speed to energy
            const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
            quadrants[idx] += speed;
        }
    });

    const time = audioContext.currentTime;

    oscBank.forEach((node, i) => {
        // Volume based on particle activity in that zone
        const targetGain = Math.min(0.2, quadrants[i] * 0.005);
        node.gain.gain.setTargetAtTime(targetGain, time, 0.1);

        // Pan based on index (-1 to 1)
        const pan = ((i / (NUM_OSCILLATORS - 1)) * 2) - 1;
        node.panner.pan.setTargetAtTime(pan, time, 0.1);
        
        // Slight frequency modulation based on overall mouse distance
        const dx = mouseX - (width * (i / NUM_OSCILLATORS));
        const dy = mouseY - (height / 2);
        const dist = Math.sqrt(dx*dx + dy*dy);
        const detune = Math.sin(time * 2 + node.modIndex) * (5000 / (dist + 100));
        
        node.osc.detune.setTargetAtTime(detune, time, 0.1);
    });
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    drawConnections();
    updateAudio();

    requestAnimationFrame(animate);
}

// Interaction
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('mousedown', () => {
    isMouseDown = true;
    // Impulse effect
    if (isAudioInitialized) {
        // Trigger a ping sound
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.frequency.setValueAtTime(880, audioContext.currentTime);
        osc.frequency.exponentialRampToValueAtTime(110, audioContext.currentTime + 0.5);
        gain.gain.setValueAtTime(0.5, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
        
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        osc.stop(audioContext.currentTime + 0.5);
    }

    // Scatter particles
    particles.forEach(p => {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 200) {
            const force = 10;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
        }
    });
});

window.addEventListener('mouseup', () => {
    isMouseDown = false;
});

startBtn.addEventListener('click', initAudio);

// Start
initVisuals();
