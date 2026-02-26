// Script for Echoes of the Grid
// A reactive audio-visual system.

class AudioSystem {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        // Pentatonic scale frequencies (C minor pentatonic: C, Eb, F, G, Bb)
        this.baseFreqs = [261.63, 311.13, 349.23, 392.00, 466.16]; 
        this.notes = [];
        // Generate notes across octaves
        for (let i = 0; i < 4; i++) {
            this.baseFreqs.forEach(f => this.notes.push(f * Math.pow(2, i))); 
        }
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.1; // Low volume to prevent clipping with many notes
            this.masterGain.connect(this.ctx.destination);
            
            if (this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
        }
    }

    playNote(x, y) {
        if (!this.ctx) return;

        const width = window.innerWidth;
        const noteIndex = Math.floor((x / width) * this.notes.length);
        const freq = this.notes[Math.max(0, Math.min(noteIndex, this.notes.length - 1))];
        const pan = (x / width) * 2 - 1;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const panner = this.ctx.createStereoPanner();

        osc.type = 'sine'; 
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        const now = this.ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.05); // Attack
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8); // Decay

        osc.connect(panner);
        panner.connect(gain);
        gain.connect(this.masterGain);

        panner.pan.value = pan;

        osc.start(now);
        osc.stop(now + 1.0);
        
        // Cleanup happens automatically when nodes disconnect/stop
    }
}

class Cell {
    constructor(x, y, size) {
        this.x = x;
        this.y = y;
        this.size = size;
        this.energy = 0;
        this.hue = 240; // Base blue
        this.triggered = false;
        this.decayRate = 0.01 + Math.random() * 0.02;
    }

    update(mouseX, mouseY, isClicking) {
        // Distance to mouse
        const dx = this.x + this.size / 2 - mouseX;
        const dy = this.y + this.size / 2 - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Interaction radius
        const radius = isClicking ? 250 : 100;
        
        if (dist < radius) {
            const intensity = 1 - dist / radius;
            this.energy = Math.min(1, this.energy + intensity * 0.2);
        }

        // Decay
        this.energy = Math.max(0, this.energy - this.decayRate);

        // Color logic
        this.hue = 240 - (this.energy * 60); // Blue (240) to Cyan (180) to Purple? 
        // Let's go Blue (240) -> Purple (280) -> Pink (320)
        this.hue = 240 + (this.energy * 80);

        return this.energy;
    }

    draw(ctx) {
        if (this.energy > 0.01) {
            ctx.fillStyle = `hsla(${this.hue}, 70%, 50%, ${this.energy})`;
            ctx.fillRect(this.x + 1, this.y + 1, this.size - 2, this.size - 2);
            
            if (this.energy > 0.8) {
                ctx.fillStyle = `rgba(255, 255, 255, ${this.energy - 0.5})`;
                ctx.fillRect(this.x + 8, this.y + 8, this.size - 16, this.size - 16);
            }
        }
    }
}

class Grid {
    constructor(cols, rows, cellSize) {
        this.cols = cols;
        this.rows = rows;
        this.cellSize = cellSize;
        this.cells = [];
        this.init();
    }

    init() {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                this.cells.push(new Cell(c * this.cellSize, r * this.cellSize, this.cellSize));
            }
        }
    }

    update(mouseX, mouseY, isClicking) {
        for (const cell of this.cells) {
            const energy = cell.update(mouseX, mouseY, isClicking);
            
            if (energy > 0.9 && !cell.triggered) {
                audioSystem.playNote(cell.x, cell.y);
                cell.triggered = true;
            }
            
            if (energy < 0.6) {
                cell.triggered = false;
            }
        }
    }

    draw(ctx) {
        for (const cell of this.cells) {
            cell.draw(ctx);
        }
    }
}

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const audioSystem = new AudioSystem();

let grid;
let animationId;
let mouseX = -1000;
let mouseY = -1000;
let isClicking = false;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    const cellSize = 50;
    const cols = Math.ceil(canvas.width / cellSize);
    const rows = Math.ceil(canvas.height / cellSize);
    
    grid = new Grid(cols, rows, cellSize);
}

function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 16, 0.3)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Grid lines (faint)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += grid.cellSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
    }
    for (let y = 0; y <= canvas.height; y += grid.cellSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    if (grid) {
        grid.update(mouseX, mouseY, isClicking);
        grid.draw(ctx);
    }
    
    requestAnimationFrame(loop);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    audioSystem.init();
});
window.addEventListener('mousedown', () => {
    isClicking = true;
    audioSystem.init();
});
window.addEventListener('mouseup', () => isClicking = false);
window.addEventListener('touchstart', (e) => {
    isClicking = true;
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    audioSystem.init();
});
window.addEventListener('touchend', () => isClicking = false);
window.addEventListener('touchmove', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});

// Boot
resize();
loop();
