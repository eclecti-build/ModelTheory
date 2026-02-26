const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

let width, height;
let ripples = [];
let audioCtx;
let isStarted = false;

// Color palette
const colors = [
    'rgba(100, 150, 255, 0.4)',
    'rgba(150, 100, 255, 0.4)',
    'rgba(100, 255, 200, 0.4)',
    'rgba(255, 100, 150, 0.4)',
    'rgba(255, 200, 100, 0.4)'
];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Ripple {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.radius = 1;
        this.maxRadius = Math.random() * 150 + 100;
        this.color = color;
        this.alpha = 1;
        this.speed = Math.random() * 2 + 1;
    }

    update() {
        this.radius += this.speed;
        this.alpha = Math.max(0, 1 - (this.radius / this.maxRadius));
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = this.color.replace('0.4', this.alpha * 0.4);
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

function createRipple(x, y) {
    const color = colors[Math.floor(Math.random() * colors.length)];
    ripples.push(new Ripple(x, y, color));
    
    if (isStarted) {
        playNote(y / height);
    }
}

function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playNote(freqRatio) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    // Mapping y position to frequency (pentatonic-ish scale)
    const baseFreq = 220;
    const steps = [0, 2, 4, 7, 9, 12];
    const octaves = 3;
    const stepIdx = Math.floor((1 - freqRatio) * steps.length * octaves);
    const octave = Math.floor(stepIdx / steps.length);
    const step = steps[stepIdx % steps.length];
    
    const freq = baseFreq * Math.pow(2, octave + step / 12);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 1.5);
}

startBtn.addEventListener('click', () => {
    isStarted = true;
    overlay.classList.add('hidden');
    initAudio();
    // Create a first ripple to show it works
    createRipple(width / 2, height / 2);
});

window.addEventListener('mousemove', (e) => {
    if (isStarted && Math.random() > 0.9) {
        createRipple(e.clientX, e.clientY);
    }
});

window.addEventListener('mousedown', (e) => {
    if (isStarted) {
        createRipple(e.clientX, e.clientY);
    }
});

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
    ctx.fillRect(0, 0, width, height);

    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].update();
        ripples[i].draw();

        if (ripples[i].alpha <= 0) {
            ripples.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

animate();
