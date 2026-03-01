const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

let width, height;
let grid, nextGrid;
let imageData;
let pixelData; // Uint32Array view of imageData
let colorMap;

// Configuration
const numStates = 16;
const scale = 4; // Pixel scale size (higher = faster, blockier)

// Mouse state
let mouseX = -1;
let mouseY = -1;
let isMouseDown = false;
let animationFrameId;

function init() {
    window.addEventListener('resize', resize);
    
    // Mouse event listeners on canvas parent or window to catch moves outside
    window.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const rawX = e.clientX - rect.left;
        const rawY = e.clientY - rect.top;
        if (rawX >= 0 && rawX <= rect.width && rawY >= 0 && rawY <= rect.height) {
            mouseX = Math.floor(rawX / scale);
            mouseY = Math.floor(rawY / scale);
        } else {
            mouseX = -1;
            mouseY = -1;
        }
        if (e.buttons === 1) isMouseDown = true;
        else isMouseDown = false;
    });

    canvas.addEventListener('mousedown', () => {
        isMouseDown = true;
        splash(mouseX, mouseY, 5);
    });
    
    window.addEventListener('mouseup', () => {
        isMouseDown = false;
    });

    generateColorMap();
    resize();
    loop();
}

function resize() {
    // Determine grid size
    const rect = canvas.getBoundingClientRect();
    width = Math.ceil(window.innerWidth / scale);
    height = Math.ceil(window.innerHeight / scale);
    
    // Set canvas internal resolution
    canvas.width = width;
    canvas.height = height;
    
    // Re-allocate buffers
    grid = new Uint8Array(width * height);
    nextGrid = new Uint8Array(width * height);
    
    // Image Data
    imageData = ctx.createImageData(width, height);
    pixelData = new Uint32Array(imageData.data.buffer);
    
    // Fill with random states
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.floor(Math.random() * numStates);
    }
}

function generateColorMap() {
    colorMap = new Uint32Array(numStates);
    for (let i = 0; i < numStates; i++) {
        const t = i / (numStates - 1);
        
        // Cyclic color palette
        // Using sine waves to create a seamless loop
        const r = Math.floor(127.5 + 127.5 * Math.sin(2 * Math.PI * t + 0));
        const g = Math.floor(127.5 + 127.5 * Math.sin(2 * Math.PI * t + 2)); // +2 rad phase
        const b = Math.floor(127.5 + 127.5 * Math.sin(2 * Math.PI * t + 4)); // +4 rad phase

        // ABGR for Little Endian (0xAABBGGRR)
        colorMap[i] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
}

function splash(x, y, radius) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx*dx + dy*dy <= radius*radius) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                    const idx = ny * width + nx;
                    // Inject chaos
                    nextGrid[idx] = Math.floor(Math.random() * numStates); 
                    grid[idx] = nextGrid[idx]; // Update both to be visible immediately
                }
            }
        }
    }
}

function update() {
    let idx = 0;
    
    // Pre-calculate width-related constants
    const w = width;
    const h = height;

    for (let y = 0; y < h; y++) {
        const ym1 = (y - 1 + h) % h;
        const yp1 = (y + 1) % h;
        const topRowOffset = ym1 * w;
        const currentRowOffset = y * w;
        const bottomRowOffset = yp1 * w;

        for (let x = 0; x < w; x++) {
            const state = grid[idx];
            const target = (state + 1) % numStates;
            
            const xm1 = (x - 1 + w) % w;
            const xp1 = (x + 1) % w;
            
            // Check neighbors
            // If any neighbor is (state + 1), we increment
            let nextState = state;

            // Using simple if checks; first match breaks (conceptually)
            // but for branch prediction, maybe just run them all or use bitwise OR?
            // "Short-circuiting" logic manually
            
            // Top Left, Top, Top Right
            if (grid[topRowOffset + xm1] === target ||
                grid[topRowOffset + x] === target ||
                grid[topRowOffset + xp1] === target ||
            // Left, Right
                grid[currentRowOffset + xm1] === target ||
                grid[currentRowOffset + xp1] === target ||
            // Bottom Left, Bottom, Bottom Right
                grid[bottomRowOffset + xm1] === target ||
                grid[bottomRowOffset + x] === target ||
                grid[bottomRowOffset + xp1] === target) {
                
                nextState = target;
            }
            
            nextGrid[idx] = nextState;
            
            // Update pixel buffer for rendering
            pixelData[idx] = colorMap[nextState];
            
            idx++;
        }
    }

    // Swap buffers
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function loop() {
    // Interaction
    if (isMouseDown && mouseX !== -1) {
        splash(mouseX, mouseY, 3);
    } else if (mouseX !== -1 && Math.random() < 0.05) {
        // Occasional drip
        splash(mouseX, mouseY, 1);
    }

    update();
    ctx.putImageData(imageData, 0, 0);
    animationFrameId = requestAnimationFrame(loop);
}

// Start
init();
