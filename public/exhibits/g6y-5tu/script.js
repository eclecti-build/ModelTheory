const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const audioBtn = document.getElementById('audio-start');

let width, height;
let particles = [];
const particleCount = 2000;
const mouse = { x: -1000, y: -1000, active: false };

// Audio Context
let actx;
let osc;
let gain;
let filter;
let audioStarted = false;

// Init Particles
class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.friction = 0.96;
        this.size = Math.random() * 2 + 1;
    }

    update() {
        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            // Attraction
            if (dist < 300) {
                const force = (300 - dist) / 300;
                this.vx += (dx / dist) * force * 0.5;
                this.vy += (dy / dist) * force * 0.5;
            }

            // Swirl / Tangential force
            if (dist < 150) {
                 this.vx += -dy * 0.005;
                 this.vy += dx * 0.005;
            }
        }

        // Physics
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= this.friction;
        this.vy *= this.friction;

        // Boundaries (wrap)
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Random jitter (Brownian motion) to simulate "heat"
        this.vx += (Math.random() - 0.5) * 0.1;
        this.vy += (Math.random() - 0.5) * 0.1;
    }

    draw() {
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const colorVal = Math.min(255, speed * 50 + 50);
        ctx.fillStyle = `rgb(${colorVal}, ${colorVal * 0.8}, ${colorVal * 0.5})`;
        ctx.fillRect(this.x, this.y, this.size, this.size);
    }
}

function init() {
    resize();
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });

window.addEventListener('touchend', () => {
    mouse.active = false;
    mouse.x = -1000;
});

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    actx = new AudioContext();
    
    osc = actx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 110;

    filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 100;

    gain = actx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(actx.destination);

    osc.start();
    audioStarted = true;
    audioBtn.classList.add('active');
}

audioBtn.addEventListener('click', () => {
    if (!audioStarted) initAudio();
});

function updateAudio(density, speed) {
    if (!audioStarted) return;
    
    // Map density to filter cutoff
    // Higher density = brighter sound (filter opens)
    const targetFreq = 100 + (density * 2000);
    filter.frequency.setTargetAtTime(targetFreq, actx.currentTime, 0.1);

    // Map speed to volume and pitch
    const targetGain = Math.min(0.3, density * 0.5);
    gain.gain.setTargetAtTime(targetGain, actx.currentTime, 0.1);

    const targetPitch = 110 + (speed * 10);
    osc.frequency.setTargetAtTime(targetPitch, actx.currentTime, 0.1);
}

function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(17, 17, 17, 0.2)';
    ctx.fillRect(0, 0, width, height);

    let totalSpeed = 0;
    let particlesInCenter = 0;

    particles.forEach(p => {
        p.update();
        p.draw();
        
        totalSpeed += Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        
        // Simple density check around mouse
        if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            if (dx*dx + dy*dy < 10000) particlesInCenter++;
        }
    });

    const density = particlesInCenter / particleCount; // 0 to 1 roughly
    const avgSpeed = totalSpeed / particleCount;

    updateAudio(density, avgSpeed);

    requestAnimationFrame(loop);
}

init();
