// Tidal Synthesis
// A calming, generative exhibit about tides and lunar phases.
// Audio: Web Audio API (white noise + sine oscillators).
// Visuals: Canvas particle system (undulating waves).

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let particles = [];
let ripples = [];
let time = 0;
let mouse = { x: 0, y: 0, active: false };
let audioCtx;
let masterGain;
let oscillators = [];
let noiseNode;
let noiseGain;

// Colors
const palette = {
    bg: '#050a14',
    water: '#1a4b77',
    highlight: '#4da6ff',
    moon: '#e0e0e0',
};

// Configuration
const config = {
    particleCount: 1500,
    waveSpeed: 0.005,
    waveAmplitude: 30,
    mouseRadius: 100,
    rippleDecay: 0.98,
};

// Particle Class
class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.baseX = this.x;
        this.baseY = this.y;
        this.size = Math.random() * 2 + 1;
        this.speedX = Math.random() * 0.5 - 0.25;
        this.speedY = Math.random() * 0.5 - 0.25;
        this.offset = Math.random() * 100;
    }

    update() {
        // Base movement
        this.baseX += this.speedX;
        this.baseY += this.speedY;

        // Wrap around
        if (this.baseX < 0) this.baseX = width;
        if (this.baseX > width) this.baseX = 0;
        if (this.baseY < 0) this.baseY = height;
        if (this.baseY > height) this.baseY = 0;

        // Wave motion
        const waveX = Math.sin(time * config.waveSpeed + this.baseY * 0.01 + this.offset) * config.waveAmplitude;
        const waveY = Math.cos(time * config.waveSpeed + this.baseX * 0.01 + this.offset) * config.waveAmplitude;

        // Mouse interaction
        let dx = mouse.x - this.baseX;
        let dy = mouse.y - this.baseY;
        let distance = Math.sqrt(dx * dx + dy * dy);
        let forceDirectionX = dx / distance;
        let forceDirectionY = dy / distance;
        let maxDistance = config.mouseRadius;
        let force = (maxDistance - distance) / maxDistance;
        let directionX = forceDirectionX * force * 50; // Push strength
        let directionY = forceDirectionY * force * 50;

        if (distance < config.mouseRadius && mouse.active) {
            this.x = this.baseX - directionX;
            this.y = this.baseY - directionY;
        } else {
            this.x = this.baseX + waveX;
            this.y = this.baseY + waveY;
        }
        
        // Apply ripples
        ripples.forEach(ripple => {
            const rdx = this.x - ripple.x;
            const rdy = this.y - ripple.y;
            const rdist = Math.sqrt(rdx * rdx + rdy * rdy);
            if (Math.abs(rdist - ripple.radius) < 20) {
                 const angle = Math.atan2(rdy, rdx);
                 this.x += Math.cos(angle) * ripple.strength * 5;
                 this.y += Math.sin(angle) * ripple.strength * 5;
            }
        });
    }

    draw() {
        ctx.fillStyle = palette.highlight;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Ripple Class
class Ripple {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.strength = 1;
        this.growth = 2;
    }
    
    update() {
        this.radius += this.growth;
        this.strength *= config.rippleDecay;
    }
    
    draw() {
        ctx.strokeStyle = `rgba(255, 255, 255, ${this.strength * 0.2})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// Audio Setup
function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.1; // Master volume
    masterGain.connect(audioCtx.destination);

    // White noise for ocean sound
    const bufferSize = 2 * audioCtx.sampleRate;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }

    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = noiseBuffer;
    noiseNode.loop = true;
    noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.05;
    
    // Lowpass filter to soften the noise
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;

    noiseNode.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseNode.start();

    // Occasional "bell" sounds
    setInterval(() => {
        if (Math.random() > 0.7) playBell();
    }, 4000);
    
    instruction.style.opacity = 0;
}

function playBell() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Pentatonic scale frequencies
    const freqs = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    osc.frequency.value = freqs[Math.floor(Math.random() * freqs.length)];
    osc.type = 'sine';
    
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 2);
}

function playSplash() {
    if (!audioCtx) return;
    // Splash sound (filtered noise burst)
     const bufferSize = audioCtx.sampleRate * 0.5; // 0.5 seconds
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize); // Decay
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, audioCtx.currentTime);
    filter.frequency.linearRampToValueAtTime(100, audioCtx.currentTime + 0.3);
    
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start();
}


// Initialization
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}

function initParticles() {
    particles = [];
    for (let i = 0; i < config.particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    ctx.fillStyle = `rgba(5, 10, 20, 0.2)`; // Trails
    ctx.fillRect(0, 0, width, height);

    time += 1;
    
    // Modulate noise volume with "tide"
    if (noiseGain) {
        noiseGain.gain.value = 0.05 + Math.sin(time * 0.002) * 0.03;
    }

    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    // Update and draw ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.update();
        r.draw();
        if (r.strength < 0.01) {
            ripples.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mousedown', e => {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    // Create ripple at mouse position
    ripples.push(new Ripple(e.clientX, e.clientY));
    
    // Play splash sound
    playSplash();
});

window.addEventListener('touchstart', e => {
     initAudio();
     if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
     }
     mouse.x = e.touches[0].clientX;
     mouse.y = e.touches[0].clientY;
     mouse.active = true;
     ripples.push(new Ripple(mouse.x, mouse.y));
     playSplash();
});

window.addEventListener('touchend', () => {
    mouse.active = false;
});


// Start
resize();
animate();
