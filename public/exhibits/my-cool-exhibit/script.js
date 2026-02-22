/**
 * Echo Chamber
 * A generative audio-visual experience exploring wave interference and reflection.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('overlay');

let width, height;
let audioCtx;
let masterGain;
let isRunning = false;
let waves = [];
let particles = [];
let time = 0;

// Configuration
const WAVE_SPEED = 4;
const WAVE_DECAY = 0.985;
const MAX_WAVES = 20;
const PARTICLE_COUNT = 150;

class Wave {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.hue = hue;
        this.amplitude = 1.0;
        this.active = true;
    }

    update() {
        this.radius += WAVE_SPEED;
        this.amplitude *= WAVE_DECAY;

        if (this.amplitude < 0.01) {
            this.active = false;
        }

        // Simple reflection logic (visual only for now)
        // Check bounds - if radius hits edge, we could spawn a new wave going inward?
        // For simplicity, we just let them expand and fade.
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, ${this.amplitude})`;
        ctx.lineWidth = 2 + (this.amplitude * 3);
        ctx.stroke();
    }
}

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.baseX = this.x;
        this.baseY = this.y;
        this.size = Math.random() * 2 + 1;
    }

    update() {
        // Base movement
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Interaction with waves
        let displacementX = 0;
        let displacementY = 0;

        for (let wave of waves) {
            const dx = this.x - wave.x;
            const dy = this.y - wave.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            // Check if particle is near the wavefront
            const distFromWavefront = Math.abs(dist - wave.radius);
            
            if (distFromWavefront < 20 && wave.amplitude > 0.1) {
                // Push particle away from wave center
                const force = (20 - distFromWavefront) / 20 * wave.amplitude * 5;
                const angle = Math.atan2(dy, dx);
                displacementX += Math.cos(angle) * force;
                displacementY += Math.sin(angle) * force;
            }
        }

        this.dispX = displacementX;
        this.dispY = displacementY;
    }

    draw(ctx) {
        ctx.fillStyle = `rgba(200, 200, 255, 0.6)`;
        ctx.beginPath();
        ctx.arc(this.x + this.dispX, this.y + this.dispY, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3; // Lower volume
    masterGain.connect(audioCtx.destination);
    
    // Add a compressor to prevent clipping
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 40;
    compressor.ratio.value = 12;
    compressor.attack.value = 0;
    compressor.release.value = 0.25;
    
    masterGain.disconnect();
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);
}

function playSound(x, y) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    // Map X position to frequency (stereo panning effect implied by pitch?)
    // Actually, let's map Y to pitch and X to pan
    const freq = 200 + (1 - y / height) * 600; // Higher pitch at top
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + 1.5); // Pitch drop
    
    // Pan
    const panner = audioCtx.createStereoPanner();
    panner.pan.value = (x / width) * 2 - 1; // -1 to 1

    // Envelope
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2.0);

    // Type
    osc.type = 'sine';
    
    // Add some harmonics
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.5, audioCtx.currentTime); // 5th
    const gain2 = audioCtx.createGain();
    gain2.gain.value = 0.1;
    
    osc.connect(gainNode);
    osc2.connect(gain2);
    gain2.connect(gainNode);
    
    gainNode.connect(panner);
    panner.connect(masterGain);
    
    osc.start();
    osc2.start();
    osc.stop(audioCtx.currentTime + 2.0);
    osc2.stop(audioCtx.currentTime + 2.0);
}

function createWave(x, y) {
    const hue = Math.random() * 60 + 200; // Blues and purples
    waves.push(new Wave(x, y, hue));
    if (waves.length > MAX_WAVES) waves.shift();
    playSound(x, y);
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }

    startBtn.addEventListener('click', () => {
        if (!audioCtx) initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        
        overlay.classList.add('hidden');
        isRunning = true;
        
        // Initial wave
        setTimeout(() => createWave(width/2, height/2), 500);
        loop();
    });

    window.addEventListener('pointerdown', (e) => {
        if (!isRunning) return;
        createWave(e.clientX, e.clientY);
    });
}

function loop() {
    if (!isRunning) return;

    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    // Update and draw waves
    waves = waves.filter(w => w.active);
    waves.forEach(wave => {
        wave.update();
        wave.draw(ctx);
    });

    // Update and draw particles
    particles.forEach(p => {
        p.update();
        p.draw(ctx);
    });

    time++;
    requestAnimationFrame(loop);
}

init();