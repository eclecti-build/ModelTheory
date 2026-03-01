const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let audioCtx;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- Audio ---
const activeVoices = new Map(); // Map<id, {osc, gain, panner, x, y, hue}>

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    instruction.style.opacity = '0';
}

function getFrequency(x) {
    // Pentatonic scale mapping
    const baseFreq = 110; // A2
    const octaves = 3;
    const notes = [1, 9/8, 5/4, 3/2, 5/3]; // Major pentatonic ratios
    
    const xNorm = x / width;
    const totalNotes = notes.length * octaves;
    const noteIndex = Math.floor(xNorm * totalNotes);
    
    const octave = Math.floor(noteIndex / notes.length);
    const ratioIndex = noteIndex % notes.length;
    const ratio = notes[ratioIndex];
    
    return baseFreq * Math.pow(2, octave) * ratio;
}

function startVoice(id, x, y) {
    if (!audioCtx) initAudio();
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(getFrequency(x), audioCtx.currentTime);
    
    const pan = (x / width) * 2 - 1;
    panner.pan.setValueAtTime(pan, audioCtx.currentTime);
    
    osc.connect(panner);
    panner.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    
    // Attack
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.05);
    
    const hue = (x / width) * 300;
    activeVoices.set(id, { osc, gain, panner, x, y, hue });
}

function updateVoice(id, x, y) {
    const voice = activeVoices.get(id);
    if (!voice) return;
    
    voice.x = x;
    voice.y = y;
    voice.hue = (x / width) * 300;
    
    const freq = getFrequency(x);
    // Smooth frequency transition
    voice.osc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.05);
    
    const pan = (x / width) * 2 - 1;
    voice.panner.pan.setTargetAtTime(pan, audioCtx.currentTime, 0.05);
}

function stopVoice(id) {
    const voice = activeVoices.get(id);
    if (!voice) return;
    
    // Release
    const releaseTime = 0.5;
    voice.gain.gain.cancelScheduledValues(audioCtx.currentTime);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, audioCtx.currentTime);
    voice.gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + releaseTime);
    
    voice.osc.stop(audioCtx.currentTime + releaseTime);
    
    setTimeout(() => {
        voice.osc.disconnect();
        voice.panner.disconnect();
        voice.gain.disconnect();
    }, releaseTime * 1000 + 100);
    
    activeVoices.delete(id);
}

// --- Visuals ---
const particles = [];

class Particle {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.size = Math.random() * 5 + 2;
        this.speedX = (Math.random() - 0.5) * 2;
        this.speedY = (Math.random() - 0.5) * 2;
        this.life = 1.0;
    }
    
    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life -= 0.02;
    }
    
    draw(ctx) {
        ctx.fillStyle = `hsla(${this.hue}, 100%, 70%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function animate() {
    // Clear with trail effect
    ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    // Draw active voices (glow)
    activeVoices.forEach(voice => {
        ctx.beginPath();
        ctx.arc(voice.x, voice.y, 30 + Math.random() * 10, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${voice.hue}, 80%, 60%, 0.1)`;
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(voice.x, voice.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${voice.hue}, 100%, 80%, 0.8)`;
        ctx.fill();
        
        // Spawn particles
        if (Math.random() > 0.5) {
            particles.push(new Particle(voice.x, voice.y, voice.hue));
        }
    });
    
    // Update and draw particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw(ctx);
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
    
    requestAnimationFrame(animate);
}

animate();

// --- Input Handling ---

// Mouse
canvas.addEventListener('mousedown', (e) => {
    startVoice('mouse', e.clientX, e.clientY);
});

canvas.addEventListener('mousemove', (e) => {
    if (e.buttons === 1) {
        updateVoice('mouse', e.clientX, e.clientY);
    }
});

canvas.addEventListener('mouseup', () => stopVoice('mouse'));
canvas.addEventListener('mouseleave', () => stopVoice('mouse'));

// Touch
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        startVoice(t.identifier, t.clientX, t.clientY);
    }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        updateVoice(t.identifier, t.clientX, t.clientY);
    }
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
        stopVoice(e.changedTouches[i].identifier);
    }
});

canvas.addEventListener('touchcancel', (e) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
        stopVoice(e.changedTouches[i].identifier);
    }
});
