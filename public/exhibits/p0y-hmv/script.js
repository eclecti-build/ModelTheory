const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const complexitySlider = document.getElementById('complexity');
const flowSlider = document.getElementById('flow');
const entropySlider = document.getElementById('entropy');
const resetButton = document.getElementById('reset');
const instruction = document.getElementById('instruction');

let width, height;
let pens = [];
let animationId;
let isAudioInitialized = false;
let audioCtx;
let masterGain;
let oscillators = [];
let filter;

// Configuration
const config = {
    complexity: 50,
    flow: 30,
    entropy: 20,
    penCount: 50,
    baseSpeed: 2,
    fadeRate: 0.05
};

// Pen Class
class Pen {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * config.baseSpeed;
        this.vy = (Math.random() - 0.5) * config.baseSpeed;
        this.history = [];
        this.maxHistory = 10 + Math.random() * 20;
        this.thickness = 0.5 + Math.random() * 2;
        this.color = `rgba(232, 232, 237, ${0.1 + Math.random() * 0.4})`;
        this.life = 0;
        this.maxLife = 100 + Math.random() * 200;
    }

    update() {
        // Influence from "Flow" (horizontal bias)
        const flowBias = (config.flow / 100) * 2; // 0 to 2
        this.vx += (1 - Math.random() * 0.5) * flowBias * 0.1;
        
        // Influence from "Entropy" (randomness)
        const entropy = config.entropy / 100;
        this.vx += (Math.random() - 0.5) * entropy;
        this.vy += (Math.random() - 0.5) * entropy;

        // Influence from "Complexity" (structured chaos)
        const complexity = config.complexity / 100;
        // Introduce some sinusoidal movement based on complexity
        this.vy += Math.sin(this.life * 0.1) * complexity * 0.5;

        // Normalize speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > config.baseSpeed * 2) {
            this.vx = (this.vx / speed) * config.baseSpeed * 2;
            this.vy = (this.vy / speed) * config.baseSpeed * 2;
        }

        this.x += this.vx;
        this.y += this.vy;

        this.life++;

        // Wrap around screen
        if (this.x > width) this.x = 0;
        if (this.x < 0) this.x = width;
        if (this.y > height) this.y = 0;
        if (this.y < 0) this.y = height;

        // Reset if life is over
        if (this.life > this.maxLife) {
            this.reset();
        }

        // History for trails
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
    }

    draw() {
        if (this.history.length < 2) return;

        ctx.beginPath();
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.thickness;
        ctx.moveTo(this.history[0].x, this.history[0].y);
        
        for (let i = 1; i < this.history.length; i++) {
            // Bezier curve for smoother lines? Or straight for jaggedness?
            // Let's mix based on entropy.
            if (config.entropy > 50) {
                 ctx.lineTo(this.history[i].x, this.history[i].y);
            } else {
                // Simple smoothing
                const xc = (this.history[i].x + this.history[i-1].x) / 2;
                const yc = (this.history[i].y + this.history[i-1].y) / 2;
                ctx.quadraticCurveTo(this.history[i-1].x, this.history[i-1].y, xc, yc);
            }
        }
        
        ctx.stroke();
    }
}

// Audio System
function initAudio() {
    if (isAudioInitialized) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.15; // Keep it quiet
        masterGain.connect(audioCtx.destination);

        filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 500;
        filter.Q.value = 1;
        filter.connect(masterGain);

        // Create a drone chord
        const frequencies = [110, 164.81, 196, 220]; // A2, E3, G3, A3 (Am7)
        
        frequencies.forEach(freq => {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine'; // Soft sine waves
            osc.frequency.value = freq;
            
            const oscGain = audioCtx.createGain();
            oscGain.gain.value = 1 / frequencies.length;
            
            osc.connect(oscGain);
            oscGain.connect(filter);
            osc.start();
            
            oscillators.push({ osc, gain: oscGain, baseFreq: freq });
        });

        isAudioInitialized = true;
        instruction.textContent = "Audio active. Adjust parameters to evolve.";
        setTimeout(() => instruction.style.opacity = 0, 3000);
    } catch (e) {
        console.warn("Audio init failed", e);
    }
}

function updateAudio() {
    if (!isAudioInitialized) return;

    const entropy = config.entropy / 100; // 0 to 1
    const complexity = config.complexity / 100;
    const now = audioCtx.currentTime;

    // Modulate filter based on entropy
    const targetFreq = 200 + (entropy * 2000);
    filter.frequency.setTargetAtTime(targetFreq, now, 0.1);

    // Detune oscillators based on complexity
    oscillators.forEach((o, i) => {
        const detune = (Math.random() - 0.5) * complexity * 100; // +/- 50 cents
        o.osc.detune.setTargetAtTime(detune, now, 0.5);
    });
}


// Initialization
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);
}

function init() {
    resize();
    pens = [];
    for (let i = 0; i < config.penCount; i++) {
        pens.push(new Pen());
    }
    loop();
}

function loop() {
    // Fade effect
    ctx.fillStyle = `rgba(5, 5, 16, ${config.fadeRate})`;
    ctx.fillRect(0, 0, width, height);

    pens.forEach(pen => {
        pen.update();
        pen.draw();
    });

    updateAudio();
    animationId = requestAnimationFrame(loop);
}

// Events
window.addEventListener('resize', resize);

resetButton.addEventListener('click', () => {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);
    pens.forEach(p => p.reset());
});

// Controls
complexitySlider.addEventListener('input', (e) => {
    config.complexity = parseInt(e.target.value);
});

flowSlider.addEventListener('input', (e) => {
    config.flow = parseInt(e.target.value);
});

entropySlider.addEventListener('input', (e) => {
    config.entropy = parseInt(e.target.value);
});

// Interaction for Audio Start
window.addEventListener('click', initAudio);
window.addEventListener('touchstart', initAudio);
window.addEventListener('mousemove', (e) => {
    if (isAudioInitialized && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    // Mouse influence
    const mx = e.clientX;
    const my = e.clientY;
    
    // Repel pens slightly from mouse
    pens.forEach(pen => {
        const dx = pen.x - mx;
        const dy = pen.y - my;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 100) {
            pen.vx += dx * 0.01;
            pen.vy += dy * 0.01;
        }
    });
});

init();
