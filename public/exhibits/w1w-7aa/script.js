// Fluid Harmony - A generative audiovisual experience
// Uses HTML5 Canvas and Web Audio API

// --- Configuration ---
const CONFIG = {
    particleCount: 1500,
    baseSpeed: 0.5,
    noiseScale: 0.005,
    trailFade: 0.03,
    interactionRadius: 150,
    interactionStrength: 2.5,
    hueShiftSpeed: 0.1
};

// --- Setup ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, active: false };
let time = 0;
let hueBase = 200; // Blue-ish start

// --- Audio ---
let audioCtx;
let masterGain;
let oscillators = [];
let isAudioStarted = false;

// --- Noise Function (Simple Pseudo-Random) ---
// Based on a simple hashing function for performance
function noise(x, y, z) {
    const p = new Float32Array(512);
    const permutation = [151,160,137,91,90,15,
    131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,
    190, 6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,
    88,237,149,56,87,174,20,125,136,171,168, 68,175,74,165,71,134,139,48,27,166,
    77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,
    102,143,54, 65,25,63,161, 1,216,80,73,209,76,132,187,208, 89,18,169,200,196,
    135,130,116,188,159,86,164,100,109,198,173,186, 3,64,52,217,226,250,124,123,
    5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,
    223,183,170,213,119,248,152, 2,44,154,163, 70,221,153,101,155,167, 43,172,9,
    129,22,39,253, 19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,
    251,34,242,193,238,210,144,12,191,179,162,241, 81,51,145,235,249,14,239,107,
    49,192,214, 31,181,199,106,157,184, 84,204,176,115,121,50,45,127, 4,150,254,
    138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180];
    
    for (let i=0; i < 256 ; i++) p[256+i] = p[i] = permutation[i];

    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;

    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);

    const u = fade(x);
    const v = fade(y);
    const w = fade(z);

    const A = p[X]+Y, AA = p[A]+Z, AB = p[A+1]+Z;
    const B = p[X+1]+Y, BA = p[B]+Z, BB = p[B+1]+Z;

    return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z),
                                   grad(p[BA], x-1, y, z)),
                           lerp(u, grad(p[AB], x, y-1, z),
                                   grad(p[BB], x-1, y-1, z))),
                   lerp(v, lerp(u, grad(p[AA+1], x, y, z-1),
                                   grad(p[BA+1], x-1, y, z-1)),
                           lerp(u, grad(p[AB+1], x, y-1, z-1),
                                   grad(p[BB+1], x-1, y-1, z-1))));
}

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }
function grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}


// --- Particle System ---
class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
        this.size = Math.random() * 2 + 1;
        this.colorOffset = Math.random() * 60 - 30; // HSL variation
    }

    update() {
        // Noise-based flow field
        const angle = noise(this.x * CONFIG.noiseScale, this.y * CONFIG.noiseScale, time * 0.0001) * Math.PI * 4;
        
        // Base velocity from noise
        let forceX = Math.cos(angle) * CONFIG.baseSpeed;
        let forceY = Math.sin(angle) * CONFIG.baseSpeed;

        // Mouse interaction (repulsion/attraction)
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < CONFIG.interactionRadius) {
                const strength = (1 - dist / CONFIG.interactionRadius) * CONFIG.interactionStrength;
                forceX += (dx / dist) * strength;
                forceY += (dy / dist) * strength;
            }
        }

        // Apply forces
        this.vx += forceX * 0.1;
        this.vy += forceY * 0.1;

        // Drag
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Age
        this.life--;

        // Screen wrapping
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Reset if dead
        if (this.life <= 0) this.reset();
    }

    draw() {
        const speed = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        const hue = (hueBase + this.colorOffset + speed * 20) % 360;
        const alpha = (this.life / this.maxLife) * 0.8;
        
        ctx.fillStyle = `hsla(${hue}, 70%, 60%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// --- Initialization ---
function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Create particles
    for (let i = 0; i < CONFIG.particleCount; i++) {
        particles.push(new Particle());
    }

    // Input handlers
    canvas.addEventListener('mousemove', e => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
        updateAudio(e.clientX, e.clientY);
    });
    
    canvas.addEventListener('mouseleave', () => {
        mouse.active = false;
    });

    canvas.addEventListener('touchmove', e => {
        e.preventDefault();
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
        updateAudio(mouse.x, mouse.y);
    }, { passive: false });
    
    canvas.addEventListener('touchend', () => {
        mouse.active = false;
    });

    startBtn.addEventListener('click', startExperience);

    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

// --- Audio ---
function startExperience() {
    overlay.classList.add('hidden');
    
    if (!isAudioStarted) {
        initAudio();
        isAudioStarted = true;
    }
}

function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
    masterGain.gain.value = 0.3; // Master volume

    // Create a drone chord
    const freqs = [130.81, 196.00, 261.63, 329.63]; // C3, G3, C4, E4 (C major)
    
    freqs.forEach((f, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        
        // LFO for subtle movement
        const lfo = audioCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.1 + Math.random() * 0.2;
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.value = 5; // LFO depth
        
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        
        osc.connect(gain);
        gain.connect(masterGain);
        
        osc.start();
        lfo.start();
        
        oscillators.push({ osc, gain, baseFreq: f });
        
        // Initial soft gain
        gain.gain.value = 0.1;
    });
}

function updateAudio(x, y) {
    if (!audioCtx) return;

    // Map mouse position to audio parameters
    // X -> Filter/Tone? Actually let's just modulate volume based on activity
    // Y -> Pitch bend?

    const normalizedX = x / width;
    const normalizedY = y / height;

    // Slight pitch bend based on Y
    oscillators.forEach((o, i) => {
        const bend = (normalizedY - 0.5) * 20; // +/- 20Hz
        o.osc.frequency.setTargetAtTime(o.baseFreq + bend, audioCtx.currentTime, 0.5);
        
        // Volume modulation based on X (panning-ish)
        // Simple stereo-like effect or just intensity
        const vol = 0.1 + (normalizedX * 0.1); 
        o.gain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.2);
    });
}

// --- Main Loop ---
function animate() {
    // Semi-transparent background for trail effect
    ctx.fillStyle = `rgba(10, 10, 10, ${CONFIG.trailFade})`;
    ctx.fillRect(0, 0, width, height);

    time++;
    hueBase += CONFIG.hueShiftSpeed;

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Start
init();
