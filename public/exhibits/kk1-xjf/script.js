const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

const chars = " .:-=+*#%@";
const charMap = chars.split('');

// Simulation parameters
let gridWidth = 100;
let gridHeight = 60;
let cellSize = 10; // Determined by resize

// State arrays (Float32Array for performance)
let gridA, gridB;
let nextGridA, nextGridB;

// Gray-Scott parameters
const da = 1.0;
const db = 0.5;
let feed = 0.055;
let k = 0.062;
const dt = 1.0;

// Interaction
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

function initGrid() {
    const size = gridWidth * gridHeight;
    gridA = new Float32Array(size);
    gridB = new Float32Array(size);
    nextGridA = new Float32Array(size);
    nextGridB = new Float32Array(size);

    // Initialize: Fill with A=1, B=0
    for (let i = 0; i < size; i++) {
        gridA[i] = 1.0;
        gridB[i] = 0.0;
    }

    // Seed a square in the center with B=1
    seedRect(Math.floor(gridWidth / 2) - 5, Math.floor(gridHeight / 2) - 5, 10, 10);
}

function seedRect(x, y, w, h) {
    for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) {
            if (i >= 0 && i < gridWidth && j >= 0 && j < gridHeight) {
                const idx = j * gridWidth + i;
                gridB[idx] = 1.0;
            }
        }
    }
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // Determine grid size based on font size ~12px
    const fontSize = 12;
    // Courier aspect ratio is roughly 0.6
    const charWidth = fontSize * 0.6;
    const charHeight = fontSize;

    gridWidth = Math.floor(canvas.width / charWidth);
    gridHeight = Math.floor(canvas.height / charHeight);

    // Limit grid size to prevent lag on huge screens
    if (gridWidth * gridHeight > 15000) {
        const ratio = Math.sqrt(15000 / (gridWidth * gridHeight));
        gridWidth = Math.floor(gridWidth * ratio);
        gridHeight = Math.floor(gridHeight * ratio);
    }

    cellSize = canvas.width / gridWidth; // effective width for drawing

    initGrid();
    
    ctx.font = `${fontSize}px monospace`;
    ctx.textBaseline = 'top';
}

function update() {
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const i = y * gridWidth + x;
            
            const a = gridA[i];
            const b = gridB[i];
            
            // Laplacian Convolution
            // 0.05  0.2  0.05
            // 0.2   -1   0.2
            // 0.05  0.2  0.05
            
            let lapA = 0;
            let lapB = 0;
            
            // Unrolling neighbors for speed
            // Center
            lapA += a * -1;
            lapB += b * -1;
            
            // Orthogonal (x-1, x+1, y-1, y+1)
            const xl = (x - 1 + gridWidth) % gridWidth;
            const xr = (x + 1) % gridWidth;
            const yu = (y - 1 + gridHeight) % gridHeight;
            const yd = (y + 1) % gridHeight;
            
            const i_xl = y * gridWidth + xl;
            const i_xr = y * gridWidth + xr;
            const i_yu = yu * gridWidth + x;
            const i_yd = yd * gridWidth + x;
            
            lapA += (gridA[i_xl] + gridA[i_xr] + gridA[i_yu] + gridA[i_yd]) * 0.2;
            lapB += (gridB[i_xl] + gridB[i_xr] + gridB[i_yu] + gridB[i_yd]) * 0.2;
            
            // Diagonals
            const i_xl_yu = yu * gridWidth + xl;
            const i_xr_yu = yu * gridWidth + xr;
            const i_xl_yd = yd * gridWidth + xl;
            const i_xr_yd = yd * gridWidth + xr;
            
            lapA += (gridA[i_xl_yu] + gridA[i_xr_yu] + gridA[i_xl_yd] + gridA[i_xr_yd]) * 0.05;
            lapB += (gridB[i_xl_yu] + gridB[i_xr_yu] + gridB[i_xl_yd] + gridB[i_xr_yd]) * 0.05;
            
            // Reaction-Diffusion
            // A' = A + (Da * lapA - A * B^2 + feed * (1 - A)) * dt
            // B' = B + (Db * lapB + A * B^2 - (k + feed) * B) * dt
            
            const reaction = a * b * b;
            
            let nextA = a + (da * lapA - reaction + feed * (1 - a)) * dt;
            let nextB = b + (db * lapB + reaction - (k + feed) * b) * dt;
            
            // Clamp
            nextA = nextA < 0 ? 0 : (nextA > 1 ? 1 : nextA);
            nextB = nextB < 0 ? 0 : (nextB > 1 ? 1 : nextB);
            
            nextGridA[i] = nextA;
            nextGridB[i] = nextB;
        }
    }
    
    // Interaction: Add B at mouse position (write to nextGrid)
    if (isMouseDown) {
        // Map mouse to grid coords
        // Note: resizing logic might make this imprecise if we don't track cell width/height accurately
        // cellSize is purely width based in resize()
        
        const cellW = canvas.width / gridWidth;
        const cellH = canvas.height / gridHeight;
        
        const gx = Math.floor(mouseX / cellW);
        const gy = Math.floor(mouseY / cellH);
        
        const r = 3;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                const nx = (gx + dx + gridWidth) % gridWidth;
                const ny = (gy + dy + gridHeight) % gridHeight;
                const idx = ny * gridWidth + nx;
                nextGridB[idx] = 0.9;
            }
        }
    }
}

function draw() {
    // Clear
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const cellW = canvas.width / gridWidth;
    const cellH = canvas.height / gridHeight;
    
    ctx.font = `${Math.floor(cellH)}px monospace`;
    
    // Iterate and draw
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const idx = y * gridWidth + x;
            const b = gridB[idx];
            const a = gridA[idx];
            
            // Visualization logic:
            // Use B concentration to select character
            // B is typically 0.0 to 0.4 in patterns
            
            if (b > 0.1) {
                // Map b (0.1 - 0.5) to char index (0 - 9)
                let charIndex = Math.floor((b - 0.1) * 2.5 * 10);
                if (charIndex < 0) charIndex = 0;
                if (charIndex >= charMap.length) charIndex = charMap.length - 1;
                
                const char = charMap[charIndex];
                
                // Color
                // A is depleted where B is high.
                // High B = young/active. Low B = decaying?
                // Let's color by B intensity
                
                // Hue: Cyan (180) to Purple (280) based on B?
                // Or just monochrome green/white for terminal look?
                
                // White/Grey scale looks more "entropic"
                const val = Math.floor(b * 400); // Scale up for brightness
                const c = Math.min(255, Math.max(50, val));
                
                ctx.fillStyle = `rgb(${c}, ${c}, ${c})`;
                ctx.fillText(char, x * cellW, y * cellH);
            }
        }
    }
}

function loop() {
    update();
    
    // Swap buffers
    let temp = gridA; gridA = nextGridA; nextGridA = temp;
    temp = gridB; gridB = nextGridB; nextGridB = temp;
    
    draw();
    requestAnimationFrame(loop);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    // If mouse is down, isMouseDown tracks it
    // If mouse is just moving, we might want to disturb slightly? No, stick to click/drag.
});
window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
}, {passive: false});
window.addEventListener('touchstart', e => {
    isMouseDown = true;
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});
window.addEventListener('touchend', () => isMouseDown = false);

// Controls
document.getElementById('decay').addEventListener('input', e => {
    // k range: 0.045 - 0.070
    // Slider 0-100
    const val = e.target.value / 100;
    k = 0.045 + val * (0.070 - 0.045);
});

document.getElementById('growth').addEventListener('input', e => {
    // f range: 0.010 - 0.100
    // Slider 0-100
    const val = e.target.value / 100;
    feed = 0.010 + val * (0.100 - 0.010);
});

document.getElementById('reset').addEventListener('click', initGrid);

// Start
resize();
loop();
