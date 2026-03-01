const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const CELL_SIZE = 4;
let grid = [];
let nextGrid = [];
let audioCtx;
let oscillators = [];
let masterGain;
let isAudioInitialized = false;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.ceil(width / CELL_SIZE);
    rows = Math.ceil(height / CELL_SIZE);
    
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    seed();
}

function seed() {
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.random() < 0.15 ? 1 : 0;
    }
}

function initAudio() {
    if (isAudioInitialized) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);

    const types = ['sine', 'triangle', 'sawtooth'];
    
    for (let i = 0; i < 3; i++) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = types[i];
        osc.frequency.setValueAtTime(100 + i * 100, audioCtx.currentTime);
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        oscillators.push({ osc, gain, baseFreq: 100 + i * 100 });
    }
    
    isAudioInitialized = true;
}

function updateAudio(stats) {
    if (!isAudioInitialized) return;
    
    const time = audioCtx.currentTime;
    const total = cols * rows;
    if (total === 0) return;

    const aliveRatio = stats.alive / total;
    const dyingRatio = stats.dying / total;
    const artifactRatio = stats.artifact / total;

    const aliveFreq = 150 + (aliveRatio * 500);
    oscillators[0].osc.frequency.setTargetAtTime(aliveFreq, time, 0.1);
    oscillators[0].gain.gain.setTargetAtTime(Math.min(0.3, aliveRatio * 2), time, 0.1);

    const dyingFreq = 60 + (Math.sin(time * 5) * 20);
    oscillators[1].osc.frequency.setTargetAtTime(dyingFreq, time, 0.1);
    oscillators[1].gain.gain.setTargetAtTime(Math.min(0.2, dyingRatio * 5), time, 0.1);

    const artifactFreq = 800 + (Math.random() * 1000);
    oscillators[2].osc.frequency.setValueAtTime(artifactFreq, time);
    oscillators[2].gain.gain.setTargetAtTime(Math.min(0.15, artifactRatio * 10), time, 0.1);
}

function update() {
    let stats = { alive: 0, dying: 0, artifact: 0 };
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const state = grid[idx];
            let neighbors = 0;

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    
                    const nx = (x + dx + cols) % cols;
                    const ny = (y + dy + rows) % rows;
                    const nState = grid[ny * cols + nx];
                    
                    if (nState === 1) neighbors++;
                }
            }

            let newState = 0;

            if (state === 1) { // Alive
                stats.alive++;
                if (neighbors < 2 || neighbors > 3) {
                    newState = Math.random() < 0.3 ? 2 : 0; 
                } else {
                    newState = 1;
                }
            } else if (state === 0) { // Dead
                if (neighbors === 3) {
                    newState = 1;
                } else {
                    if (Math.random() < 0.00001) newState = 3; 
                }
            } else if (state === 2) { // Dying
                stats.dying++;
                newState = Math.random() < 0.1 ? 3 : 0; 
            } else if (state === 3) { // Artifact
                stats.artifact++;
                newState = Math.random() < 0.15 ? 0 : 3;
            }
            
            nextGrid[idx] = newState;
        }
    }
    
    grid.set(nextGrid);
    return stats;
}

function draw() {
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;
    
    // Background color: Black (0,0,0,255)
    // Fast fill
    new Uint32Array(data.buffer).fill(0xFF000000); 

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const state = grid[y * cols + x];
            if (state === 0) continue;

            const px = x * CELL_SIZE;
            const py = y * CELL_SIZE;

            let r, g, b;
            if (state === 1) { r=0; g=255; b=0; }
            else if (state === 2) { r=255; g=0; b=0; }
            else if (state === 3) { r=0; g=255; b=255; }

            for (let dy = 0; dy < CELL_SIZE; dy++) {
                if (py + dy >= height) break;
                for (let dx = 0; dx < CELL_SIZE; dx++) {
                    if (px + dx >= width) break;
                    
                    const idx = ((py + dy) * width + (px + dx)) * 4;
                    data[idx] = r;
                    data[idx+1] = g;
                    data[idx+2] = b;
                    data[idx+3] = 255;
                }
            }
        }
    }
    
    ctx.putImageData(imgData, 0, 0);
}

function loop() {
    const stats = update();
    updateAudio(stats);
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);

window.addEventListener('mousedown', (e) => {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

    const rect = canvas.getBoundingClientRect();
    const cx = Math.floor((e.clientX - rect.left) / CELL_SIZE);
    const cy = Math.floor((e.clientY - rect.top) / CELL_SIZE);
    
    const radius = 10;
    for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
            if (x*x + y*y < radius*radius) {
                const nx = (cx + x + cols) % cols;
                const ny = (cy + y + rows) % rows;
                if (Math.random() < 0.5) grid[ny * cols + nx] = 3;
            }
        }
    }
});

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        initAudio();
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        seed();
    }
});

resize();
requestAnimationFrame(loop);
