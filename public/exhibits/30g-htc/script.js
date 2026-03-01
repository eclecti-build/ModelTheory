const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

// Configuration
const SCALE = 4; // Simulation resolution divisor (higher = faster but blockier)
const SIM_SPEED = 8; // Iterations per frame

// Simulation State
let width, height; // Display dimensions
let simWidth, simHeight; // Simulation dimensions
let gridA, gridB, nextA, nextB; // Buffers
let imgData; // For direct pixel manipulation

// Gray-Scott Parameters
// Default "Mitosis" params: f=0.0367, k=0.0649
// Default "Coral" params: f=0.0545, k=0.062
let f = 0.0545;
let k = 0.062;
const dA = 1.0;
const dB = 0.5;

// Laplacian convolution weights
//   0.05  0.2   0.05
//   0.2   -1    0.2
//   0.05  0.2   0.05
const CENTER = -1.0;
const ADJ = 0.2;
const DIAG = 0.05;

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Interaction
    let isDrawing = false;
    
    // Mouse / Touch
    const handleInput = (x, y) => {
        // Convert screen coords to sim coords
        // Note: canvas is scaled via CSS to fill screen
        // Mouse coordinates are screen coordinates
        // Sim coordinates are screen / SCALE
        const simX = Math.floor(x / SCALE);
        const simY = Math.floor(y / SCALE);
        addChemicals(simX, simY, 2);
    };

    window.addEventListener('mousedown', (e) => {
        isDrawing = true;
        handleInput(e.clientX, e.clientY);
    });
    
    window.addEventListener('mousemove', (e) => {
        if (isDrawing) handleInput(e.clientX, e.clientY);
    });
    
    window.addEventListener('mouseup', () => isDrawing = false);
    
    // Touch support
    window.addEventListener('touchstart', (e) => {
        isDrawing = true;
        handleInput(e.touches[0].clientX, e.touches[0].clientY);
    }, {passive: false});
    
    window.addEventListener('touchmove', (e) => {
        if (isDrawing) {
            e.preventDefault(); // Prevent scrolling
            handleInput(e.touches[0].clientX, e.touches[0].clientY);
        }
    }, {passive: false});
    
    window.addEventListener('touchend', () => isDrawing = false);
    
    // Double click to clear/reset
    window.addEventListener('dblclick', () => {
        // Reset grid
        gridA.fill(1.0);
        gridB.fill(0.0);
        // Seed center
        addChemicals(Math.floor(simWidth/2), Math.floor(simHeight/2), 10);
    });

    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    
    // Set canvas resolution to simulation size
    simWidth = Math.floor(width / SCALE);
    simHeight = Math.floor(height / SCALE);
    
    canvas.width = simWidth;
    canvas.height = simHeight;
    
    // CSS scales it up
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    
    // Use pixelated rendering for performance (optional, smooth looks nicer but blurrier)
    canvas.style.imageRendering = 'pixelated';

    // Initialize buffers
    const size = simWidth * simHeight;
    gridA = new Float32Array(size).fill(1.0);
    gridB = new Float32Array(size).fill(0.0);
    nextA = new Float32Array(size).fill(1.0);
    nextB = new Float32Array(size).fill(0.0);
    
    imgData = ctx.createImageData(simWidth, simHeight);
    
    // Initial seed
    addChemicals(Math.floor(simWidth/2), Math.floor(simHeight/2), 10);
}

function addChemicals(cx, cy, radius) {
    const r2 = radius * radius;
    for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
            if (x*x + y*y < r2) {
                const px = cx + x;
                const py = cy + y;
                if (px >= 0 && px < simWidth && py >= 0 && py < simHeight) {
                    const idx = py * simWidth + px;
                    gridB[idx] = 1.0;
                }
            }
        }
    }
}

function update() {
    for (let y = 1; y < simHeight - 1; y++) {
        // Pre-calculate row indices for performance
        const i_base = y * simWidth;
        const i_prev = (y - 1) * simWidth;
        const i_next = (y + 1) * simWidth;
        
        for (let x = 1; x < simWidth - 1; x++) {
            const i = i_base + x;
            
            const a = gridA[i];
            const b = gridB[i];
            
            // Calculate Laplacian
            // Center
            let lapA = a * -1.0;
            let lapB = b * -1.0;
            
            // Neighbors (Adjacent 0.2, Diagonal 0.05)
            // Adjacent: (x-1, y), (x+1, y), (x, y-1), (x, y+1)
            const a_adj = gridA[i-1] + gridA[i+1] + gridA[i_prev+x] + gridA[i_next+x];
            const b_adj = gridB[i-1] + gridB[i+1] + gridB[i_prev+x] + gridB[i_next+x];
            
            // Diagonal: (x-1, y-1), (x+1, y-1), (x-1, y+1), (x+1, y+1)
            const a_diag = gridA[i_prev+x-1] + gridA[i_prev+x+1] + gridA[i_next+x-1] + gridA[i_next+x+1];
            const b_diag = gridB[i_prev+x-1] + gridB[i_prev+x+1] + gridB[i_next+x-1] + gridB[i_next+x+1];
            
            lapA += a_adj * 0.2 + a_diag * 0.05;
            lapB += b_adj * 0.2 + b_diag * 0.05;
            
            // Reaction-Diffusion Formula
            // A' = A + (dA * lapA - A*B*B + f * (1-A))
            // B' = B + (dB * lapB + A*B*B - (k + f) * B)
            
            const abb = a * b * b;
            
            let nA = a + (dA * lapA - abb + f * (1 - a));
            let nB = b + (dB * lapB + abb - (k + f) * b);
            
            // Clamp 0..1
            if (nA < 0) nA = 0; else if (nA > 1) nA = 1;
            if (nB < 0) nB = 0; else if (nB > 1) nB = 1;
            
            nextA[i] = nA;
            nextB[i] = nB;
        }
    }
    
    // Swap buffers
    let temp = gridA; gridA = nextA; nextA = temp;
    temp = gridB; gridB = nextB; nextB = temp;
}

function draw() {
    const data = imgData.data;
    const len = simWidth * simHeight;
    
    // Slight parameter drift for visual interest
    // Oscillate 'f' and 'k' slightly
    // f = 0.0545 + Math.sin(Date.now() * 0.0001) * 0.002;
    // k = 0.062 + Math.cos(Date.now() * 0.00013) * 0.001;

    for (let i = 0; i < len; i++) {
        const idx = i * 4;
        const a = gridA[i];
        const b = gridB[i];
        
        // Visualization: map B concentration to color
        // Using a dark theme palette
        
        // Normalize B for visualization (0.2 to 0.4 is the interesting range usually)
        // Let's amplify B
        const val = Math.floor(Math.min(1, b * 3) * 255);
        
        // Palette mapping
        // Background (low B): #050505 (5, 5, 5)
        // Mid (med B): Blue/Purple
        // High (high B): Cyan/White
        
        data[idx] = val * 0.1;      // R: Low
        data[idx+1] = val * 0.8;    // G: High (Cyan/Greenish)
        data[idx+2] = val * 0.9;    // B: High (Blue)
        data[idx+3] = 255;          // Alpha
    }
    
    ctx.putImageData(imgData, 0, 0);
}

function loop() {
    // Multiple updates per frame for faster simulation speed
    for(let i=0; i<SIM_SPEED; i++) {
        update();
    }
    draw();
    requestAnimationFrame(loop);
}

// Start
init();
