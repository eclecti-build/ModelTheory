// Neural Harmonics
// A visual and auditory exploration of wave interference and emergent patterns.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

let width, height;
let particles = [];
let audioContext;
let oscillators = [];
let masterGain;
let isAudioInitialized = false;
let mouse = { x: 0, y: 0 };
let isMouseDown = false;

// Configuration
const NUM_PARTICLES = 300;
const BASE_FREQ = 220; // A3
const HARMONICS = [1, 1.5, 2, 2.5, 3]; // Ratios for oscillators

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
        this.color = `hsl(${Math.random() * 360}, 70%, 50%)`;
        this.size = Math.random() * 2 + 1;
    }

    update(time) {
        // Calculate force field based on sine waves
        const freqX = (mouse.x / width) * 0.05 + 0.01;
        const freqY = (mouse.y / height) * 0.05 + 0.01;

        const forceX = Math.sin(this.y * freqX + time * 0.002);
        const forceY = Math.cos(this.x * freqY + time * 0.003);

        this.vx += forceX * 0.1;
        this.vy += forceY * 0.1;

        // Damping
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;

        // Screen wrap
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Interactive "burst"
        if (isMouseDown) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < 100) {
                this.vx += dx * 0.05;
                this.vy += dy * 0.05;
                this.life = this.maxLife; // Rejuvenate
            }
        }

        // Aging
        this.life--;
        if (this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        ctx.beginPath();
        const opacity = this.life / this.maxLife;
        ctx.fillStyle = this.color.replace('hsl', 'hsla').replace(')', `, ${opacity})`);
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.1; // Low initial volume
    masterGain.connect(audioContext.destination);

    HARMONICS.forEach(ratio => {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        
        osc.type = 'sine';
        osc.frequency.value = BASE_FREQ * ratio;
        
        gain.gain.value = 0.2 / HARMONICS.length; // Distribute volume
        
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        
        oscillators.push({ osc, gain, baseRatio: ratio });
    });

    isAudioInitialized = true;
}

function updateAudio() {
    if (!isAudioInitialized) return;

    // Modulate frequencies based on mouse position
    const detune = (mouse.x / width) * 200 - 100; // +/- 100 cents
    const modRate = (mouse.y / height) * 10; // 0-10 Hz modulation

    oscillators.forEach(o => {
        const targetFreq = BASE_FREQ * o.baseRatio + detune;
        o.osc.frequency.setTargetAtTime(targetFreq, audioContext.currentTime, 0.1);
        
        // Dynamic panning simulation via gain
        // Simple stereo effect could be added but keeping it mono-compatible for simplicity/robustness
    });

    // Master volume based on activity
    const activity = Math.abs(mouse.vx || 0) + Math.abs(mouse.vy || 0);
    const targetVol = Math.min(0.3, 0.1 + activity * 0.005);
    masterGain.gain.setTargetAtTime(targetVol, audioContext.currentTime, 0.1);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Create particles
    for (let i = 0; i < NUM_PARTICLES; i++) {
        particles.push(new Particle());
    }

    // Input handlers
    window.addEventListener('mousemove', e => {
        // Track velocity for audio modulation
        mouse.vx = e.clientX - mouse.x;
        mouse.vy = e.clientY - mouse.y;
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    });

    window.addEventListener('mousedown', () => isMouseDown = true);
    window.addEventListener('mouseup', () => isMouseDown = false);
    
    // Touch support
    window.addEventListener('touchmove', e => {
        e.preventDefault();
        const touch = e.touches[0];
        mouse.vx = touch.clientX - mouse.x;
        mouse.vy = touch.clientY - mouse.y;
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
    }, { passive: false });

    startBtn.addEventListener('click', () => {
        initAudio();
        overlay.classList.add('hidden');
    });

    animate();
}

function animate(time = 0) {
    // Semi-transparent clear for trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update(time);
        p.draw();
    });

    updateAudio();

    requestAnimationFrame(animate);
}

init();
