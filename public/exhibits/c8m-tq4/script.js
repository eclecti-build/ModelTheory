// Configuration
const CONFIG = {
    cellSize: 4,
    historyDepth: 200, // Number of rows to keep in history
    baseFrequency: 110, // A2
    scale: [1, 9/8, 5/4, 3/2, 5/3, 2], // Pentatonic Major intervals
    numVoices: 12,
    fadeTime: 0.1, // Seconds
};

// Audio Engine
class AudioEngine {
    constructor() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = 0.1;
        
        this.voices = [];
        this.setupVoices();
    }

    setupVoices() {
        // Create a bank of oscillators
        for (let i = 0; i < CONFIG.numVoices; i++) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            
            // Calculate frequency based on scale
            const octave = Math.floor(i / CONFIG.scale.length);
            const noteIndex = i % CONFIG.scale.length;
            const freq = CONFIG.baseFrequency * Math.pow(2, octave) * CONFIG.scale[noteIndex];
            
            osc.frequency.value = freq;
            osc.type = 'sine';
            
            gain.gain.value = 0;
            
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start();
            
            this.voices.push({ osc, gain });
        }
    }

    update(densities) {
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        const now = this.ctx.currentTime;
        
        for (let i = 0; i < CONFIG.numVoices; i++) {
            // Map density (0-1) to volume
            const targetGain = Math.min(0.5, densities[i] * 0.8);
            
            // Smoothly ramp to new volume
            this.voices[i].gain.gain.setTargetAtTime(targetGain, now, CONFIG.fadeTime);
        }
    }

    setVolume(val) {
        this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.1);
    }
}

// Cellular Automaton
class Automaton {
    constructor(width, rule) {
        this.width = width;
        this.rule = rule;
        this.cells = new Uint8Array(width);
        this.history = [];
        this.reset();
    }

    reset() {
        this.cells.fill(0);
        this.cells[Math.floor(this.width / 2)] = 1;
        this.history = [new Uint8Array(this.cells)];
    }

    setRule(rule) {
        this.rule = rule;
    }

    step() {
        const nextCells = new Uint8Array(this.width);
        const len = this.cells.length;
        
        for (let i = 0; i < len; i++) {
            const left = this.cells[(i - 1 + len) % len];
            const center = this.cells[i];
            const right = this.cells[(i + 1) % len];
            
            const neighborhood = (left << 2) | (center << 1) | right;
            nextCells[i] = (this.rule >> neighborhood) & 1;
        }
        
        this.cells = nextCells;
        this.history.unshift(new Uint8Array(this.cells));
        
        if (this.history.length > CONFIG.historyDepth) {
            this.history.pop();
        }
    }

    getDensities(numSections) {
        const sectionSize = Math.floor(this.width / numSections);
        const densities = new Float32Array(numSections);
        
        for (let i = 0; i < numSections; i++) {
            let sum = 0;
            const start = i * sectionSize;
            const end = start + sectionSize;
            
            for (let j = start; j < end; j++) {
                if (j < this.width) {
                    sum += this.cells[j];
                }
            }
            
            densities[i] = sum / sectionSize;
        }
        
        return densities;
    }
}

// Main Application
class App {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.controls = {
            rule: document.getElementById('rule'),
            speed: document.getElementById('speed'),
            volume: document.getElementById('volume'),
            reset: document.getElementById('reset'),
            toggle: document.getElementById('toggle-play'),
            overlay: document.getElementById('overlay'),
        };

        this.isPlaying = false; // Start paused until overlay click
        this.audio = null;
        this.automaton = null;
        this.frameCount = 0;
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        this.setupControls();
        this.loop();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        
        const cellsWidth = Math.ceil(this.canvas.width / CONFIG.cellSize);
        CONFIG.historyDepth = Math.ceil(this.canvas.height / CONFIG.cellSize);
        
        const currentRule = this.automaton ? this.automaton.rule : 30;
        this.automaton = new Automaton(cellsWidth, currentRule);
    }

    setupControls() {
        this.controls.overlay.addEventListener('click', () => {
            this.controls.overlay.classList.add('hidden');
            if (!this.audio) {
                this.audio = new AudioEngine();
            }
            if (this.audio.ctx.state === 'suspended') {
                this.audio.ctx.resume();
            }
            this.isPlaying = true;
            this.controls.toggle.textContent = 'Pause';
        });

        this.controls.rule.addEventListener('change', (e) => {
            let val = parseInt(e.target.value);
            if (val < 0) val = 0;
            if (val > 255) val = 255;
            this.automaton.setRule(val);
            this.automaton.reset();
        });

        this.controls.speed.addEventListener('input', (e) => {
            // No-op, read directly in loop
        });

        this.controls.volume.addEventListener('input', (e) => {
            if (this.audio) {
                this.audio.setVolume(parseFloat(e.target.value));
            }
        });

        this.controls.reset.addEventListener('click', () => {
            this.automaton.reset();
        });

        this.controls.toggle.addEventListener('click', () => {
            this.isPlaying = !this.isPlaying;
            this.controls.toggle.textContent = this.isPlaying ? 'Pause' : 'Play';
            
            if (this.isPlaying && this.audio && this.audio.ctx.state === 'suspended') {
                this.audio.ctx.resume();
            }
        });
    }

    loop() {
        requestAnimationFrame(() => this.loop());
        
        if (!this.isPlaying) return;

        const speed = 61 - parseInt(this.controls.speed.value); // Invert so higher value = faster (lower interval)
        
        this.frameCount++;
        if (this.frameCount % Math.max(1, Math.floor(speed / 5)) !== 0) {
            // Interpolate audio even between visual steps? 
            // For now, update audio only on step
            return; 
        }

        // Update Automaton
        this.automaton.step();

        // Update Audio
        if (this.audio) {
            const densities = this.automaton.getDensities(CONFIG.numVoices);
            this.audio.update(densities);
        }

        // Draw
        this.draw();
    }

    draw() {
        this.ctx.fillStyle = '#0f172a'; // Match CSS var
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.fillStyle = '#38bdf8'; // Match CSS var

        const history = this.automaton.history;
        for (let y = 0; y < history.length; y++) {
            const row = history[y];
            for (let x = 0; x < row.length; x++) {
                if (row[x]) {
                    this.ctx.fillRect(
                        x * CONFIG.cellSize, 
                        y * CONFIG.cellSize, 
                        CONFIG.cellSize, 
                        CONFIG.cellSize
                    );
                }
            }
        }
    }
}

// Start
window.addEventListener('DOMContentLoaded', () => {
    new App();
});
