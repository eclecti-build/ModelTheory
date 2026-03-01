const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const spacing = 12; // Increased spacing slightly for performance
let grid = [];
let prevGrid = []; // Renamed for clarity: this holds the previous state
let damping = 0.96; // Adjusted damping

// Color palette
const baseColor = { r: 5, g: 5, b: 5 };
const peakColor = { r: 100, g: 200, b: 255 };
const troughColor = { r: 255, g: 50, b: 100 };

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Mouse events
    window.addEventListener('mousemove', handleInput);
    window.addEventListener('mousedown', handleInput);
    
    // Touch events
    window.addEventListener('touchmove', handleTouch, { passive: false });
    window.addEventListener('touchstart', handleTouch, { passive: false });
    
    requestAnimationFrame(animate);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / spacing);
    rows = Math.ceil(height / spacing);
    
    // Initialize grids with zeros
    grid = new Float32Array(cols * rows).fill(0);
    prevGrid = new Float32Array(cols * rows).fill(0);
}

function handleInput(e) {
    if (e.buttons === 0 && e.type !== 'mousemove') return; // Only mousemove or click
    // For mousemove, we always ripple
    addRipple(e.clientX, e.clientY, 500);
}

function handleTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    addRipple(touch.clientX, touch.clientY, 800);
}

function addRipple(x, y, strength) {
    const col = Math.floor(x / spacing);
    const row = Math.floor(y / spacing);
    
    if (col > 0 && col < cols - 1 && row > 0 && row < rows - 1) {
        grid[row * cols + col] = strength;
    }
}

function update() {
    // Standard ripple algorithm
    // next[i] = (current[i-1] + current[i+1] + current[i-cols] + current[i+cols]) / 2 - prev[i]
    
    for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
            const idx = y * cols + x;
            
            const val = (
                grid[idx - 1] + 
                grid[idx + 1] + 
                grid[idx - cols] + 
                grid[idx + cols]
            ) / 2 - prevGrid[idx];
            
            prevGrid[idx] = val * damping;
        }
    }
    
    // Swap buffers: grid becomes prevGrid (old state), prevGrid becomes grid (new state)
    // Wait, the logic is: NewState = f(Current, Prev).
    // So we calculated NewState and stored it in prevGrid.
    // Now we need next frame: Current -> Prev, New -> Current.
    
    // My calculation: prevGrid[idx] = ...
    // So 'prevGrid' now holds the NEW state.
    // 'grid' holds the OLD current state.
    
    // For next frame:
    // The NEW state should be 'grid'.
    // The OLD current state should be 'prevGrid' (the one used for subtraction).
    
    // So we swap them.
    const temp = grid;
    grid = prevGrid;
    prevGrid = temp;
}

function draw() {
    // Clear background
    ctx.fillStyle = `rgb(${baseColor.r}, ${baseColor.g}, ${baseColor.b})`;
    ctx.fillRect(0, 0, width, height);
    
    for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
            const idx = y * cols + x;
            const val = grid[idx];
            
            // Optimization: ignore small values
            if (Math.abs(val) < 1) continue;
            
            const xPos = x * spacing;
            const yPos = y * spacing;
            
            let r, g, b;
            let intensity = 0;
            
            if (val > 0) {
                intensity = Math.min(val / 100, 1);
                r = baseColor.r + (peakColor.r - baseColor.r) * intensity;
                g = baseColor.g + (peakColor.g - baseColor.g) * intensity;
                b = baseColor.b + (peakColor.b - baseColor.b) * intensity;
            } else {
                intensity = Math.min(Math.abs(val) / 100, 1);
                r = baseColor.r + (troughColor.r - baseColor.r) * intensity;
                g = baseColor.g + (troughColor.g - baseColor.g) * intensity;
                b = baseColor.b + (troughColor.b - baseColor.b) * intensity;
            }
            
            ctx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
            
            // Draw rect
            // Size modulation
            const size = Math.min(spacing, Math.max(2, spacing * intensity));
            const offset = (spacing - size) / 2;
            
            ctx.fillRect(xPos + offset, yPos + offset, size, size);
        }
    }
}

function animate() {
    update();
    draw();
    requestAnimationFrame(animate);
}

init();
