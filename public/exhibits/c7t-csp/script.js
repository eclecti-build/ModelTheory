const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

// Configuration
const width = 200;
const height = 200;

// Simulation state
let gridA = new Float32Array(width * height);
let gridB = new Float32Array(width * height);
let nextA = new Float32Array(width * height);
let nextB = new Float32Array(width * height);

// Parameters
const diffA = 1.0;
const diffB = 0.5;

// Audio
let audioCtx;
let osc;
let filter;
let gain;
let isAudioActive = false;

// Initialize grid
function initGrid() {
    for (let i = 0; i < width * height; i++) {
        gridA[i] = 1.0;
        gridB[i] = 0.0;
    }
    seed(width / 2, height / 2, 10);
}

function seed(x, y, r) {
    const startX = Math.floor(Math.max(0, x - r));
    const endX = Math.floor(Math.min(width, x + r));
    const startY = Math.floor(Math.max(0, y - r));
    const endY = Math.floor(Math.min(height, y + r));

    for (let py = startY; py < endY; py++) {
        for (let px = startX; px < endX; px++) {
            gridB[py * width + px] = 1.0;
        }
    }
}

// Interaction
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

function handleInteract(x, y) {
    mouseX = Math.floor((x / canvas.clientWidth) * width);
    mouseY = Math.floor((y / canvas.clientHeight) * height);
    if (isMouseDown) {
        seed(mouseX, mouseY, 5);
        if (!isAudioActive) initAudio();
    }
}

canvas.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    handleInteract(e.offsetX, e.offsetY);
});
canvas.addEventListener('mousemove', (e) => {
    handleInteract(e.offsetX, e.offsetY);
});
window.addEventListener('mouseup', () => isMouseDown = false);

canvas.addEventListener('touchstart', (e) => {
    isMouseDown = true;
    const rect = canvas.getBoundingClientRect();
    handleInteract(e.touches[0].clientX - rect.left, e.touches[0].clientY - rect.top);
    e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
    const rect = canvas.getBoundingClientRect();
    handleInteract(e.touches[0].clientX - rect.left, e.touches[0].clientY - rect.top);
    e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', () => isMouseDown = false);


function initAudio() {
    if (isAudioActive) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        osc = audioCtx.createOscillator();
        osc.type = 'sine';
        
        filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = 10;
        
        gain = audioCtx.createGain();
        gain.gain.value = 0.1;
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start();
        isAudioActive = true;
        document.body.classList.add('active');
        
        if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {
        console.error("Audio init failed", e);
    }
}

// Render buffer
const imgData = ctx.createImageData(width, height);
const pixels = imgData.data;

function update() {
    let sumB = 0;
    
    // Laplacian weights
    //  0.05  0.2  0.05
    //  0.2   -1   0.2
    //  0.05  0.2  0.05
    
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = y * width + x;
            
            const a = gridA[i];
            const b = gridB[i];
            
            const lapA = 
                (gridA[i-1] + gridA[i+1] + gridA[i-width] + gridA[i+width]) * 0.2 +
                (gridA[i-width-1] + gridA[i-width+1] + gridA[i+width-1] + gridA[i+width+1]) * 0.05 -
                a;
                
            const lapB = 
                (gridB[i-1] + gridB[i+1] + gridB[i-width] + gridB[i+width]) * 0.2 +
                (gridB[i-width-1] + gridB[i-width+1] + gridB[i+width-1] + gridB[i+width+1]) * 0.05 -
                b;

            // Spatially varying parameters
            // Feed varies 0.01 -> 0.1 along Y
            // Kill varies 0.045 -> 0.07 along X
            const f = 0.01 + (y / height) * 0.09;
            const k = 0.045 + (x / width) * 0.025;

            // Reaction-Diffusion
            // A' = A + (dA * lapA - A*B^2 + f*(1-A))
            // B' = B + (dB * lapB + A*B^2 - (k+f)*B)
            
            const abb = a * b * b;
            
            let nA = a + (diffA * lapA - abb + f * (1 - a));
            let nB = b + (diffB * lapB + abb - (k + f) * b);
            
            // Constrain
            nA = nA < 0 ? 0 : nA > 1 ? 1 : nA;
            nB = nB < 0 ? 0 : nB > 1 ? 1 : nB;
            
            nextA[i] = nA;
            nextB[i] = nB;
            
            sumB += nB;
            
            // Render
            const idx = i * 4;
            const val = Math.floor((nA - nB) * 255);
            // Simple thermal coloring
            // R: high B
            // G: mid
            // B: high A
            
            pixels[idx] = Math.floor(nB * 2000); // Red
            pixels[idx+1] = Math.floor(nB * 500); // Green
            pixels[idx+2] = Math.floor(nA * 255); // Blue
            pixels[idx+3] = 255;
        }
    }
    
    // Swap
    let temp = gridA; gridA = nextA; nextA = temp;
    temp = gridB; gridB = nextB; nextB = temp;
    
    ctx.putImageData(imgData, 0, 0);
    
    // Audio modulation
    if (isAudioActive) {
        const avgB = sumB / (width * height);
        // Map average B to frequency
        // More activity = higher pitch
        const freq = 100 + avgB * 5000;
        osc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
        
        // Map mouse Y to filter Q
        // Map mouse X to filter Freq
        // This gives user some sonic control
        // const filterFreq = 200 + (mouseX / width) * 2000;
        // filter.frequency.setTargetAtTime(filterFreq, audioCtx.currentTime, 0.1);
    }
    
    requestAnimationFrame(update);
}

// Resize
function resize() {
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);

initGrid();
resize();
requestAnimationFrame(update);
