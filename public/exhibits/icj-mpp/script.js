// Harmonic Field
// A generative audio-visual flow field.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instructionOverlay = document.getElementById('instruction-overlay');

let width, height;
let particles = [];
let field = [];
let audioContext;
let isAudioEnabled = false;
let mouseX = 0, mouseY = 0;
let isMouseDown = false;
let time = 0;

const COLS = 20;
const ROWS = 15;
const PARTICLE_COUNT = 300;
const BASE_FREQ = 110; // A2

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.ax = 0;
        this.ay = 0;
        this.life = Math.random() * 200 + 100;
        this.color = `hsl(${Math.random() * 60 + 200}, 70%, 50%)`;
    }

    update() {
        this.vx += this.ax;
        this.vy += this.ay;
        this.vx *= 0.95; // Friction
        this.vy *= 0.95;

        // Apply flow field influence
        const col = Math.floor(this.x / (width / COLS));
        const row = Math.floor(this.y / (height / ROWS));
        
        if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
            const index = row * COLS + col;
            const vector = field[index];
            if (vector) {
                this.ax += vector.x * 0.05;
                this.ay += vector.y * 0.05;
            }
        }

        // Apply mouse influence
        if (isMouseDown) {
            const dx = this.x - mouseX;
            const dy = this.y - mouseY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 200) {
                const angle = Math.atan2(dy, dx);
                const force = (200 - dist) * 0.005;
                this.ax += Math.cos(angle) * force;
                this.ay += Math.sin(angle) * force;
            }
        }

        this.x += this.vx;
        this.y += this.vy;
        this.life--;

        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }

        // Reset acceleration
        this.ax = 0;
        this.ay = 0;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

class AudioEngine {
    constructor() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.3;
        this.masterGain.connect(this.ctx.destination);
        
        this.oscillators = [];
        this.gains = [];
    }

    playTone(freq, volume, pan) {
        if (!isAudioEnabled) return;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const panner = this.ctx.createStereoPanner();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        
        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 1.5); // Decay

        panner.pan.value = pan;

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(this.masterGain);

        osc.start();
        osc.stop(this.ctx.currentTime + 1.5);
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Initialize particles
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }

    // Interaction
    window.addEventListener('mousemove', e => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });

    window.addEventListener('mousedown', () => {
        isMouseDown = true;
        if (!isAudioEnabled) {
            if (!audioContext) {
                audioContext = new AudioEngine();
            }
            if (audioContext.ctx.state === 'suspended') {
                audioContext.ctx.resume();
            }
            isAudioEnabled = true;
            instructionOverlay.classList.add('hidden');
        }
    });

    window.addEventListener('mouseup', () => {
        isMouseDown = false;
    });
    
    window.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        mouseX = touch.clientX;
        mouseY = touch.clientY;
        isMouseDown = true;
        
        if (!isAudioEnabled) {
             if (!audioContext) {
                audioContext = new AudioEngine();
            }
            if (audioContext.ctx.state === 'suspended') {
                audioContext.ctx.resume();
            }
            isAudioEnabled = true;
            instructionOverlay.classList.add('hidden');
        }
    }, { passive: false });
    
    window.addEventListener('touchmove', (e) => {
        e.preventDefault(); 
        const touch = e.touches[0];
        mouseX = touch.clientX;
        mouseY = touch.clientY;
    }, { passive: false });

     window.addEventListener('touchend', () => {
        isMouseDown = false;
    });

    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Reset particles roughly to center
    particles.forEach(p => p.reset());
}

function updateField() {
    field = [];
    const cellWidth = width / COLS;
    const cellHeight = height / ROWS;

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            // Noise based vector field
            const noise = Math.sin(c * 0.1 + time * 0.5) * Math.cos(r * 0.1 + time * 0.3);
            const angle = noise * Math.PI * 2;
            field.push({
                x: Math.cos(angle),
                y: Math.sin(angle)
            });
        }
    }
}

function checkAudioTriggers() {
    if (!isAudioEnabled || !audioContext) return;
    
    // Check if particles are dense in certain areas to trigger sound
    // Divide screen into quadrants
    const sectors = [0, 0, 0, 0]; // TL, TR, BL, BR
    
    particles.forEach(p => {
        if (p.x < width/2 && p.y < height/2) sectors[0]++;
        else if (p.x >= width/2 && p.y < height/2) sectors[1]++;
        else if (p.x < width/2 && p.y >= height/2) sectors[2]++;
        else sectors[3]++;
    });

    // Trigger random notes based on density occasionally
    if (Math.random() < 0.05) {
        const activeSector = sectors.indexOf(Math.max(...sectors));
        const density = sectors[activeSector];
        
        if (density > PARTICLE_COUNT / 10) {
            // Map sector to a scale
            // Pentatonic minor: 0, 3, 5, 7, 10
            const scale = [0, 3, 5, 7, 10, 12, 15];
            const baseNote = BASE_FREQ * Math.pow(2, activeSector / 12); // Different key per sector? Or just octave
            
            // Pick a random note from scale
            const noteIndex = Math.floor(Math.random() * scale.length);
            const freq = BASE_FREQ * Math.pow(2, scale[noteIndex] / 12) * (activeSector + 1); // Pitch up by sector
            
            const pan = (activeSector % 2 === 0) ? -0.5 : 0.5;
            
            audioContext.playTone(freq, 0.1, pan);
        }
    }
}

function loop() {
    requestAnimationFrame(loop);
    
    // Fade out trail
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, width, height);

    time += 0.01;
    updateField();

    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    checkAudioTriggers();
    
    // Draw field debug (optional, faint)
    /*
    ctx.strokeStyle = 'rgba(50, 50, 50, 0.2)';
    const cellWidth = width / COLS;
    const cellHeight = height / ROWS;
    for (let i = 0; i < field.length; i++) {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const x = col * cellWidth + cellWidth / 2;
        const y = row * cellHeight + cellHeight / 2;
        const v = field[i];
        
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + v.x * 10, y + v.y * 10);
        ctx.stroke();
    }
    */
}

init();
