const canvas = document.getElementById('grid');
const ctx = canvas.getContext('2d', { alpha: false });
const ruleDisplay = document.getElementById('rule-display');
const driftDisplay = document.getElementById('drift-display');

let width, height;
let cellSize = 4;
let cols, rows;
let grid = [];
let nextGrid = [];
let drift = 0;
let lastTime = 0;

// Rules
let survival = [2, 3];
let birth = [3];

// Audio
let audioCtx;
let mainGain;
let oscs = [];
let isAudioInit = false;

// Image Data Buffer
let imgData;
let buf;
let buf8;
let data;

function initAudio() {
    if (isAudioInit) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    
    audioCtx = new AudioContext();
    mainGain = audioCtx.createGain();
    mainGain.gain.value = 0.05;
    mainGain.connect(audioCtx.destination);
    
    // Pentatonic scale
    const freqs = [196.00, 220.00, 261.63, 293.66, 329.63]; // G3, A3, C4, D4, E4
    freqs.forEach((f, i) => {
        const osc = audioCtx.createOscillator();
        osc.frequency.value = f;
        osc.type = 'sine';
        osc.start();
        
        const gain = audioCtx.createGain();
        gain.gain.value = 0.1;
        osc.connect(gain);
        gain.connect(mainGain);
        
        oscs.push({ osc, gain, baseFreq: f });
    });
    
    isAudioInit = true;
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.ceil(canvas.width / cellSize);
    rows = Math.ceil(canvas.height / cellSize);
    
    grid = new Uint8Array(cols * rows);
    nextGrid = new Uint8Array(cols * rows);
    
    // Initialize Image Data
    imgData = ctx.createImageData(canvas.width, canvas.height);
    data = new Uint32Array(imgData.data.buffer); // Use 32-bit view for speed

    // Randomize
    for (let i = 0; i < cols * rows; i++) {
        grid[i] = Math.random() < 0.15 ? 1 : 0;
    }
}

function getIdx(x, y) {
    return y * cols + x;
}

function countNeighbors(x, y) {
    let count = 0;
    const idx = y * cols + x;
    
    // Toroidal wrap
    const n = (y === 0 ? rows - 1 : y - 1) * cols;
    const s = (y === rows - 1 ? 0 : y + 1) * cols;
    const w = x === 0 ? cols - 1 : x - 1;
    const e = x === cols - 1 ? 0 : x + 1;

    if (grid[n + w]) count++;
    if (grid[n + x]) count++;
    if (grid[n + e]) count++;
    if (grid[idx + w]) count++;
    if (grid[idx + e]) count++;
    if (grid[s + w]) count++;
    if (grid[s + x]) count++;
    if (grid[s + e]) count++;
    
    return count;
}

function update(time) {
    // Throttle update to ~30fps for aesthetic feel
    if (time - lastTime < 30) {
        requestAnimationFrame(update);
        return;
    }
    lastTime = time;

    let active = 0;
    
    // Clear buffer (Opaque Black)
    data.fill(0xFF000000); 

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const n = countNeighbors(x, y);
            const alive = grid[idx] > 0;
            let nextState = 0;

            if (alive) {
                if (survival.includes(n)) nextState = 1;
            } else {
                if (birth.includes(n)) nextState = 1;
            }

            nextGrid[idx] = nextState;

            if (nextState) {
                active++;
                // Draw directly to buffer
                // Color: drift modifies hue
                // ABGR format for little-endian
                // 0xAABBGGRR
                
                // Simple white/cyan/magenta pulse
                const intensity = 200;
                const r = Math.floor(100 + Math.sin(drift + x*0.01) * 100);
                const g = Math.floor(100 + Math.cos(drift + y*0.01) * 100);
                const b = 255;
                
                const color = (0xFF << 24) | (b << 16) | (g << 8) | r;

                // Draw rect in buffer
                const px = x * cellSize;
                const py = y * cellSize;
                for (let by = 0; by < cellSize; by++) {
                    const rowOffset = (py + by) * canvas.width;
                    if (rowOffset >= data.length) break;
                    for (let bx = 0; bx < cellSize; bx++) {
                         if (px + bx < canvas.width) {
                             data[rowOffset + px + bx] = color;
                         }
                    }
                }
            }
        }
    }
    
    // Swap
    let temp = grid;
    grid = nextGrid;
    nextGrid = temp;
    
    ctx.putImageData(imgData, 0, 0);
    
    // Drift Logic
    if (Math.random() < 0.01) {
        drift += 0.05;
        // Occasional mutation
        if (Math.random() < 0.2) mutateRules();
    }
    
    updateAudio(active);
    
    // UI
    ruleDisplay.textContent = `S${survival.join('')}/B${birth.join('')}`;
    driftDisplay.textContent = `${Math.floor(drift * 10)}%`;

    requestAnimationFrame(update);
}

function mutateRules() {
    // Randomly flip a rule in S or B
    // Bias towards Conway-like stable rules
    const target = Math.random() < 0.5 ? survival : birth;
    const r = Math.floor(Math.random() * 8) + 1;
    
    const idx = target.indexOf(r);
    if (idx > -1) {
        if (target.length > 1) target.splice(idx, 1); // Don't empty it
    } else {
        target.push(r);
    }
    target.sort((a,b) => a-b);
}

function updateAudio(active) {
    if (!isAudioInit) return;
    
    // Modulate volume
    const density = active / (cols * rows);
    mainGain.gain.setTargetAtTime(Math.min(0.2, density * 3), audioCtx.currentTime, 0.1);
    
    // Modulate oscs
    oscs.forEach((o, i) => {
        // Drift affects harmonicity
        const detune = Math.sin(drift + i) * 50; 
        o.osc.detune.setTargetAtTime(detune, audioCtx.currentTime, 0.5);
        
        // Volume per partial
        const vol = 1.0 / (i + 1) + Math.sin(drift * 2 + i) * 0.2;
        o.gain.gain.setTargetAtTime(Math.max(0, vol), audioCtx.currentTime, 0.1);
    });
}

// Interaction
let isDrawing = false;
function drawAt(cx, cy) {
    if (!grid.length) return;
    const x = Math.floor(cx / cellSize);
    const y = Math.floor(cy / cellSize);
    
    const brush = 3;
    for(let dy=-brush; dy<=brush; dy++) {
        for(let dx=-brush; dx<=brush; dx++) {
            const nx = (x + dx + cols) % cols;
            const ny = (y + dy + rows) % rows;
            const idx = ny * cols + nx;
            if (idx >= 0 && idx < grid.length) {
                grid[idx] = 1;
            }
        }
    }
    
    if(!isAudioInit) initAudio();
}

// Mouse & Touch
canvas.addEventListener('mousedown', e => { isDrawing = true; drawAt(e.clientX, e.clientY); });
canvas.addEventListener('mousemove', e => { if(isDrawing) drawAt(e.clientX, e.clientY); });
window.addEventListener('mouseup', () => isDrawing = false);

canvas.addEventListener('touchstart', e => { 
    e.preventDefault(); 
    isDrawing = true; 
    drawAt(e.touches[0].clientX, e.touches[0].clientY); 
}, {passive:false});
canvas.addEventListener('touchmove', e => { 
    e.preventDefault(); 
    if(isDrawing) drawAt(e.touches[0].clientX, e.touches[0].clientY); 
}, {passive:false});
window.addEventListener('touchend', () => isDrawing = false);

window.addEventListener('resize', resize);

// Start
resize();
requestAnimationFrame(update);
