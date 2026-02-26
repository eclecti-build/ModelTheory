// Echoes of the Void

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

let width, height;
let particles = [];
let audioCtx;
let started = false;

// Audio context
class AudioController {
    constructor() {
        this.ctx = null;
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    play(freq, vol) {
        if (!this.ctx) return;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sine';
        osc.frequency.value = freq;
        
        filter.type = 'lowpass';
        filter.frequency.value = 1000;
        
        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(vol * 0.1, this.ctx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + 2.5);
    }
}

const audio = new AudioController();

// Visuals
class Particle {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.radius = 0;
        this.maxRadius = Math.random() * 100 + 50;
        this.speed = Math.random() * 2 + 0.5;
        this.alpha = 1;
        this.decay = Math.random() * 0.01 + 0.005;
        this.lineWidth = Math.random() * 2 + 1;
    }

    update() {
        this.radius += this.speed;
        this.alpha -= this.decay;
        return this.alpha > 0;
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, ${this.alpha})`;
        ctx.lineWidth = this.lineWidth;
        ctx.stroke();

        // Inner echo
        if (this.radius > 20) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius * 0.7, 0, Math.PI * 2);
            ctx.strokeStyle = `hsla(${this.hue}, 70%, 50%, ${this.alpha * 0.5})`;
            ctx.lineWidth = this.lineWidth * 0.5;
            ctx.stroke();
        }
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function loop() {
    requestAnimationFrame(loop);
    
    // Clear with trail effect
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Update and draw particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (p.update()) {
            p.draw(ctx);
        } else {
            particles.splice(i, 1);
        }
    }

    // Occasional ambient particle
    if (started && Math.random() < 0.02) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        spawn(x, y, 0.05);
    }
}

function spawn(x, y, vol = 0.2) {
    const hue = (x / width) * 60 + 200; // Blue to purple range
    particles.push(new Particle(x, y, hue));
    
    // Audio feedback
    const freq = 220 + (1 - y / height) * 440; // Higher pitch at top
    audio.play(freq, vol);
}

// Interaction
window.addEventListener('resize', resize);
resize();
loop();

startBtn.addEventListener('click', () => {
    started = true;
    overlay.classList.add('hidden');
    audio.init();
    spawn(width / 2, height / 2, 0.3);
});

canvas.addEventListener('click', (e) => {
    if (!started) return;
    spawn(e.clientX, e.clientY, 0.3);
});

canvas.addEventListener('mousemove', (e) => {
    if (!started) return;
    if (Math.random() < 0.1) {
        spawn(e.clientX, e.clientY, 0.05);
    }
});

canvas.addEventListener('touchmove', (e) => {
    if (!started) return;
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
        if (Math.random() < 0.1) {
            spawn(e.touches[i].clientX, e.touches[i].clientY, 0.05);
        }
    }
}, { passive: false });
