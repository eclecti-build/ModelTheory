const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let particles = [];
let audioCtx;
let masterGain;
let isAudioStarted = false;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

class Particle {
    constructor(x, y, speed) {
        this.x = x;
        this.y = y;
        this.size = 0;
        this.maxSize = 50 + speed * 2;
        this.alpha = 1;
        this.hue = 200 + Math.random() * 60; // Blue to purple
        this.growthSpeed = 0.5 + speed * 0.1;
    }

    update() {
        this.size += this.growthSpeed;
        this.alpha -= 0.01;
        if (this.alpha < 0) this.alpha = 0;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 50%, ${this.alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

function initAudio() {
    if (isAudioStarted) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);
    isAudioStarted = true;
    instruction.style.opacity = 0;
}

function playTone(speed) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(masterGain);

    // Frequency based on speed, mapped to a scale
    const baseFreq = 220; // A3
    const pentatonicScale = [1, 1.125, 1.25, 1.5, 1.667]; // Major Pentatonic ratios
    const noteIndex = Math.floor(Math.random() * pentatonicScale.length);
    const octave = Math.floor(speed / 10) + 1;
    
    osc.frequency.value = baseFreq * pentatonicScale[noteIndex] * octave;
    osc.type = 'sine';

    const now = audioCtx.currentTime;
    osc.start(now);
    
    // Envelope
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.1 + (speed/100), now + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    
    osc.stop(now + 1.5);
    setTimeout(() => {
        osc.disconnect();
        gainNode.disconnect();
    }, 1600);
}

let lastX = null;
let lastY = null;
let lastTime = 0;

function handleInteraction(x, y) {
    initAudio();
    
    const now = Date.now();
    
    if (lastX === null || lastY === null) {
        lastX = x;
        lastY = y;
        lastTime = now;
        return;
    }

    const dx = x - lastX;
    const dy = y - lastY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const timeDiff = now - lastTime;
    
    const speed = timeDiff > 0 ? dist / timeDiff * 10 : 0; // rough speed
    
    if (dist > 10) {
        particles.push(new Particle(x, y, speed));
        if (Math.random() < 0.3) { // Don't play too many notes
            playTone(speed);
        }
        lastX = x;
        lastY = y;
        lastTime = now;
    }
}

window.addEventListener('mousemove', (e) => handleInteraction(e.clientX, e.clientY));
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
window.addEventListener('touchstart', (e) => {
    initAudio();
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
    lastTime = Date.now();
}, { passive: false });


function animate() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, width, height);

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (p.alpha <= 0) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

animate();
