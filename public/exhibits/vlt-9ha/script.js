// Volatile Memory - vlt-9ha

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const decaySlider = document.getElementById('decay');
const chaosSlider = document.getElementById('chaos');
const ui = document.getElementById('ui');

let width, height;
let grid = [];
let cellSize = 20;
let decayRate = 5;
let chaosLevel = 0;
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;
let hueOffset = 0;
let time = 0;

// Setup audio context
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();
let gainNode = audioCtx.createGain();
gainNode.connect(audioCtx.destination);
gainNode.gain.value = 0.05;

class Cell {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.intensity = 0;
        this.hue = 180;
    }

    update() {
        // Natural decay
        this.intensity -= decayRate / 1000;

        // Chaos factor - random noise
        if (Math.random() < chaosLevel / 1000) {
            this.intensity += Math.random() * 0.5;
            this.hue = (this.hue + Math.random() * 90) % 360;
        }

        // Clamp intensity
        if (this.intensity < 0) this.intensity = 0;
        if (this.intensity > 1) this.intensity = 1;

        // Color shift over time
        this.hue = (this.hue + 0.1) % 360;
    }

    draw(ctx) {
        if (this.intensity <= 0.01) return;

        const size = cellSize * this.intensity;
        const offset = (cellSize - size) / 2;
        
        ctx.fillStyle = `hsla(${this.hue + hueOffset}, 70%, 50%, ${this.intensity})`;
        ctx.fillRect(this.x * cellSize + offset, this.y * cellSize + offset, size, size);
        
        // Glow effect for high intensity
        if (this.intensity > 0.8) {
            ctx.shadowBlur = 10 * this.intensity;
            ctx.shadowColor = `hsla(${this.hue + hueOffset}, 80%, 60%, ${this.intensity})`;
        } else {
            ctx.shadowBlur = 0;
        }
    }

    imprint(amount) {
        this.intensity += amount;
        if (this.intensity > 1) this.intensity = 1;
        this.hue = (time * 10) % 360; // Set hue based on time of imprint
        playTone(this.hue);
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // UI Events
    decaySlider.addEventListener('input', (e) => {
        decayRate = parseFloat(e.target.value);
    });
    chaosSlider.addEventListener('input', (e) => {
        chaosLevel = parseFloat(e.target.value);
    });

    // Mouse Events
    canvas.addEventListener('mousedown', (e) => {
        isMouseDown = true;
        handleInteraction(e.clientX, e.clientY);
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    });
    window.addEventListener('mouseup', () => isMouseDown = false);
    canvas.addEventListener('mousemove', (e) => {
        if (isMouseDown) {
            handleInteraction(e.clientX, e.clientY);
        }
    });
    
    // Touch Events
    canvas.addEventListener('touchstart', (e) => {
        isMouseDown = true;
        handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        e.preventDefault();
    }, { passive: false });
    window.addEventListener('touchend', () => isMouseDown = false);
    canvas.addEventListener('touchmove', (e) => {
        if (isMouseDown) {
            handleInteraction(e.touches[0].clientX, e.touches[0].clientY);
        }
        e.preventDefault();
    }, { passive: false });

    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    // Rebuild grid
    grid = [];
    const cols = Math.ceil(width / cellSize);
    const rows = Math.ceil(height / cellSize);

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            grid.push(new Cell(x, y));
        }
    }
}

function handleInteraction(x, y) {
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);
    
    // Impact radius
    const radius = 2;
    const cols = Math.ceil(width / cellSize);
    const rows = Math.ceil(height / cellSize); // Calculate rows

    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const r = Math.sqrt(dx*dx + dy*dy);
            if (r <= radius) {
                const targetCol = col + dx;
                const targetRow = row + dy;
                
                if (targetCol >= 0 && targetCol < cols && targetRow >= 0 && targetRow < rows) { // Check row bounds
                    const index = targetRow * cols + targetCol;
                    if (grid[index]) {
                        grid[index].imprint(0.2 * (1 - r/radius)); 
                    }
                }
            }
        }
    }
}

function playTone(freqBase) {
    if (Math.random() > 0.1) return; // Don't play every single update to avoid noise wall

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Map hue (0-360) to a frequency range (200-800Hz)
    // Using pentatonic scale approximation for pleasantness
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]; // C major pentatonic
    const noteIndex = Math.floor((freqBase / 360) * scale.length);
    const freq = scale[noteIndex % scale.length] * (1 + Math.floor(noteIndex / scale.length));

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(gainNode);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
}

function loop() {
    requestAnimationFrame(loop);
    
    time += 0.01;
    hueOffset = Math.sin(time * 0.2) * 20;

    // Clear with trail effect
    ctx.fillStyle = 'rgba(10, 10, 10, 0.2)';
    ctx.fillRect(0, 0, width, height);

    grid.forEach(cell => {
        cell.update();
        cell.draw(ctx);
    });
}

init();
