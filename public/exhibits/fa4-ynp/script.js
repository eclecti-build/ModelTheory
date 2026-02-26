// Chromatic Resonance — a generative audio-visual exhibit
// All code is original and self-contained

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('interaction-overlay');

let audioContext;
let masterGain;
let strings = [];
let width, height;
let isStarted = false;

// Audio frequency mapping (Harmonic series)
const baseFreq = 110; // A2
const harmonics = [1, 1.25, 1.5, 1.875, 2, 2.25, 2.5, 3]; // Major-ish intervals

class HarmonicString {
    constructor(x, freq, index) {
        this.x = x;
        this.freq = freq;
        this.index = index;
        this.vibration = 0;
        this.velocity = 0;
        this.spring = 0.05;
        this.friction = 0.95;
        this.hue = (index * 45) % 360;
        this.oscillator = null;
        this.gainNode = null;
    }

    pluck() {
        this.velocity += 15;
        this.playTone();
    }

    playTone() {
        if (!audioContext) return;

        // Clean up previous tone if any
        if (this.oscillator) {
            this.oscillator.stop();
            this.oscillator.disconnect();
        }

        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(this.freq, audioContext.currentTime);

        gain.gain.setValueAtTime(0, audioContext.currentTime);
        gain.gain.linearRampToValueAtTime(0.2, audioContext.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 2);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start();
        osc.stop(audioContext.currentTime + 2.1);

        this.oscillator = osc;
        this.gainNode = gain;
    }

    update() {
        this.velocity -= this.vibration * this.spring;
        this.velocity *= this.friction;
        this.vibration += this.velocity;
    }

    draw(ctx) {
        const alpha = Math.min(1, Math.abs(this.vibration) * 0.1 + 0.1);
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 60%, ${alpha})`;
        ctx.lineWidth = 1 + Math.abs(this.vibration) * 0.5;

        ctx.moveTo(this.x, 0);
        
        // Bezier curve for vibration effect
        const cpX = this.x + this.vibration * 10;
        ctx.quadraticCurveTo(cpX, height / 2, this.x, height);
        
        ctx.stroke();

        // Glowing effect
        if (Math.abs(this.vibration) > 0.1) {
            ctx.shadowBlur = Math.abs(this.vibration) * 2;
            ctx.shadowColor = `hsla(${this.hue}, 80%, 60%, 0.5)`;
        } else {
            ctx.shadowBlur = 0;
        }
    }
}

function init() {
    resize();
    createStrings();
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    
    // Recalculate string positions
    if (strings.length > 0) {
        strings.forEach((s, i) => {
            s.x = (width / (strings.length + 1)) * (i + 1);
        });
    }
}

function createStrings() {
    const count = 8;
    strings = [];
    for (let i = 0; i < count; i++) {
        const x = (width / (count + 1)) * (i + 1);
        const freq = baseFreq * harmonics[i];
        strings.push(new HarmonicString(x, freq, i));
    }
}

function animate() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    strings.forEach(s => {
        s.update();
        s.draw(ctx);
    });

    requestAnimationFrame(animate);
}

function startAudio() {
    if (isStarted) return;
    
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.setValueAtTime(0.5, audioContext.currentTime);
    masterGain.connect(audioContext.destination);
    
    isStarted = true;
    overlay.classList.add('hidden');
}

// Interaction
canvas.addEventListener('mousemove', (e) => {
    if (!isStarted) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    strings.forEach(s => {
        const dx = Math.abs(x - s.x);
        if (dx < 10) {
            s.pluck();
        }
    });
});

canvas.addEventListener('touchstart', (e) => {
    if (!isStarted) {
        startAudio();
        return;
    }
    handleTouch(e);
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    if (!isStarted) return;
    handleTouch(e);
    e.preventDefault();
}, { passive: false });

function handleTouch(e) {
    const rect = canvas.getBoundingClientRect();
    Array.from(e.touches).forEach(touch => {
        const x = touch.clientX - rect.left;
        strings.forEach(s => {
            const dx = Math.abs(x - s.x);
            if (dx < 20) {
                s.pluck();
            }
        });
    });
}

overlay.addEventListener('click', startAudio);
window.addEventListener('resize', resize);

init();
