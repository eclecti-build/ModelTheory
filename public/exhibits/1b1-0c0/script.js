// Cellular Resonance
// A generative audiovisual experience

class AudioEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.limiter = null;
        this.isMuted = true;
        this.decay = 0.8;
    }

    init() {
        if (this.ctx) return;
        
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        
        // Master chain
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.5;
        
        // Limiter (DynamicsCompressor) to prevent clipping
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -10;
        this.limiter.knee.value = 40;
        this.limiter.ratio.value = 12;
        this.limiter.attack.value = 0;
        this.limiter.release.value = 0.25;

        this.masterGain.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        this.isMuted = false;
    }

    trigger(x, y, width, height) {
        if (this.isMuted || !this.ctx) return;

        const now = this.ctx.currentTime;
        
        // Map X to frequency (harmonic series or scale)
        // Let's use a pentatonic scale mapped across the width
        const root = 110; // A2
        const scale = [1, 9/8, 5/4, 3/2, 5/3, 2]; // Major pentatonic + octave
        const octaves = 4;
        const noteIndex = Math.floor((x / width) * (scale.length * octaves));
        const octave = Math.floor(noteIndex / scale.length);
        const interval = scale[noteIndex % scale.length];
        const freq = root * Math.pow(2, octave) * interval;

        // Map Y to panning (-1 to 1)
        const pan = (y / height) * 2 - 1;

        // Oscillator
        const osc = this.ctx.createOscillator();
        osc.type = 'sine'; // Sine for pure tone, or try 'triangle'
        osc.frequency.setValueAtTime(freq, now);

        // Envelope
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.01); // Attack
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1 + (this.decay * 0.5)); // Decay

        // Panner
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(pan, now);

        // Connect graph
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(this.masterGain);

        // Start/Stop
        osc.start(now);
        osc.stop(now + 1.0); // Cleanup
    }
    
    setDecay(val) {
        this.decay = val;
    }
}

class Simulation {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.audio = new AudioEngine();
        
        this.cellSize = 10;
        this.cols = 0;
        this.rows = 0;
        this.grid = [];
        this.nextGrid = [];
        this.particles = []; // For visual effects
        
        this.isRunning = true;
        this.speed = 10;
        this.lastFrameTime = 0;
        this.accumulatedTime = 0;
        
        this.isDrawing = false;
        
        this.resize();
        this.randomize();
        
        // Bind events
        window.addEventListener('resize', () => this.resize());
        
        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.canvas.addEventListener('mousemove', (e) => this.draw(e));
        this.canvas.addEventListener('mouseup', () => this.stopDrawing());
        this.canvas.addEventListener('mouseleave', () => this.stopDrawing());
        
        // Touch events
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault(); 
            this.startDrawing(e.touches[0]);
        }, {passive: false});
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.draw(e.touches[0]);
        }, {passive: false});
        this.canvas.addEventListener('touchend', () => this.stopDrawing());

        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        
        const oldCols = this.cols;
        const oldRows = this.rows;
        const oldGrid = this.grid;

        this.cols = Math.ceil(this.canvas.width / this.cellSize);
        this.rows = Math.ceil(this.canvas.height / this.cellSize);
        
        this.grid = new Array(this.cols).fill(null).map(() => new Array(this.rows).fill(0));
        this.nextGrid = new Array(this.cols).fill(null).map(() => new Array(this.rows).fill(0));
        
        // Copy old grid if it existed
        if (oldCols > 0) {
            for (let i = 0; i < Math.min(this.cols, oldCols); i++) {
                for (let j = 0; j < Math.min(this.rows, oldRows); j++) {
                    this.grid[i][j] = oldGrid[i][j];
                }
            }
        }
    }

    randomize() {
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                this.grid[i][j] = Math.random() > 0.85 ? 1 : 0;
            }
        }
    }

    clear() {
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                this.grid[i][j] = 0;
            }
        }
    }

    startDrawing(e) {
        this.isDrawing = true;
        this.draw(e);
        
        // Also init audio on first interaction
        this.audio.init();
        if (!document.getElementById('muteBtn').textContent.includes('Unmute')) {
             this.audio.resume();
        }
    }

    stopDrawing() {
        this.isDrawing = false;
    }

    draw(e) {
        if (!this.isDrawing) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const col = Math.floor(x / this.cellSize);
        const row = Math.floor(y / this.cellSize);
        
        if (col >= 0 && col < this.cols && row >= 0 && row < this.rows) {
            this.grid[col][row] = 1;
            // Immediate feedback sound
            this.audio.trigger(col * this.cellSize, row * this.cellSize, this.canvas.width, this.canvas.height);
        }
    }

    update() {
        let changed = false;
        
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                const state = this.grid[i][j];
                
                // Count neighbors
                let neighbors = 0;
                for (let x = -1; x <= 1; x++) {
                    for (let y = -1; y <= 1; y++) {
                        if (x === 0 && y === 0) continue;
                        
                        const col = (i + x + this.cols) % this.cols;
                        const row = (j + y + this.rows) % this.rows;
                        
                        neighbors += this.grid[col][row];
                    }
                }
                
                // Rules
                if (state === 0 && neighbors === 3) {
                    this.nextGrid[i][j] = 1;
                    changed = true;
                    // Birth sound
                    if (Math.random() > 0.7) { // Don't play every single birth to avoid chaos
                        this.audio.trigger(i * this.cellSize, j * this.cellSize, this.canvas.width, this.canvas.height);
                    }
                } else if (state === 1 && (neighbors < 2 || neighbors > 3)) {
                    this.nextGrid[i][j] = 0;
                    changed = true;
                } else {
                    this.nextGrid[i][j] = state;
                }
            }
        }
        
        // Swap grids
        if (changed) {
            const temp = this.grid;
            this.grid = this.nextGrid;
            this.nextGrid = temp;
        }
    }

    render() {
        // Clear with fade effect for trails
        this.ctx.fillStyle = 'rgba(5, 5, 16, 0.3)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.fillStyle = '#e8e8ed';
        
        for (let i = 0; i < this.cols; i++) {
            for (let j = 0; j < this.rows; j++) {
                if (this.grid[i][j] === 1) {
                    // Draw cell
                    const x = i * this.cellSize;
                    const y = j * this.cellSize;
                    
                    // Simple glowing effect
                    // this.ctx.shadowBlur = 5;
                    // this.ctx.shadowColor = '#fff';
                    this.ctx.fillRect(x, y, this.cellSize - 1, this.cellSize - 1);
                    // this.ctx.shadowBlur = 0;
                }
            }
        }
    }

    loop(timestamp) {
        if (!this.lastFrameTime) this.lastFrameTime = timestamp;
        
        const delta = timestamp - this.lastFrameTime;
        this.lastFrameTime = timestamp;
        
        this.accumulatedTime += delta;
        
        // Update logic based on speed
        // Speed 1 = slow, Speed 60 = fast (1 update per frame)
        // Interval in ms = 1000 / speed
        // Let's map slider 1-60 to sensible update rates
        // Maybe slider represents updates per second roughly
        
        const updateInterval = 1000 / this.speed;
        
        if (this.accumulatedTime >= updateInterval) {
            this.update();
            this.accumulatedTime -= updateInterval;
        }
        
        this.render();
        requestAnimationFrame(this.loop);
    }
}

// Initialize
const sim = new Simulation('gridCanvas');

// Controls
const speedSlider = document.getElementById('speedSlider');
speedSlider.addEventListener('input', (e) => {
    sim.speed = parseInt(e.target.value);
});

const decaySlider = document.getElementById('decaySlider');
decaySlider.addEventListener('input', (e) => {
    sim.audio.setDecay(parseFloat(e.target.value));
});

document.getElementById('clearBtn').addEventListener('click', () => {
    sim.clear();
});

document.getElementById('randomBtn').addEventListener('click', () => {
    sim.randomize();
});

const muteBtn = document.getElementById('muteBtn');
muteBtn.addEventListener('click', () => {
    if (sim.audio.isMuted) {
        sim.audio.init(); // Ensure initialized
        sim.audio.resume();
        muteBtn.textContent = 'Mute';
        muteBtn.classList.add('active');
    } else {
        sim.audio.isMuted = true;
        sim.audio.ctx.suspend();
        muteBtn.textContent = 'Unmute';
        muteBtn.classList.remove('active');
    }
});