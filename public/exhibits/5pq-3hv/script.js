const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const cellSize = 14;
const charSet = " ··..,,::;;ii11tfLCG08@";

// State arrays
let density;
let velocity;
let nextDensity;
let nextVelocity;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    const size = cols * rows;
    density = new Float32Array(size);
    velocity = new Float32Array(size);
    nextDensity = new Float32Array(size);
    nextVelocity = new Float32Array(size);
}

function update() {
    const k = 0.05; // Lower stiffness for slower, more fluid waves
    const damp = 0.99; // Less damping for longer lasting waves

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            
            // Neighbors with wrapping
            let n1, n2, n3, n4;
            
            if (x > 0) n1 = density[idx - 1];
            else n1 = density[cols - 1 + y * cols];
            
            if (x < cols - 1) n2 = density[idx + 1];
            else n2 = density[0 + y * cols];
            
            if (y > 0) n3 = density[idx - cols];
            else n3 = density[x + (rows - 1) * cols];
            
            if (y < rows - 1) n4 = density[idx + cols];
            else n4 = density[x]; // Bottom wrap
            
            const avg = (n1 + n2 + n3 + n4) * 0.25;
            
            const force = avg - density[idx];
            
            let vel = velocity[idx];
            vel += force * 0.5;
            vel *= damp;
            
            nextVelocity[idx] = vel;
            nextDensity[idx] = density[idx] + vel;
        }
    }

    // Swap buffers
    let tempD = density;
    density = nextDensity;
    nextDensity = tempD;
    
    let tempV = velocity;
    velocity = nextVelocity;
    nextVelocity = tempV;
}

function draw() {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
    
    ctx.font = `${cellSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const idx = y * cols + x;
            const val = density[idx];
            
            if (Math.abs(val) < 0.02) continue;
            
            // Visualize energy (absolute height)
            let norm = Math.abs(val) * 3.0; // Scale up sensitivity
            norm = Math.max(0, Math.min(1, norm));
            
            const charIndex = Math.floor(norm * (charSet.length - 1));
            const char = charSet[charIndex];
            
            // Color mapping
            const hue = 180 + norm * 100; // Cyan to Purple
            const light = 20 + norm * 60;
            const alpha = norm; // Fade out low values
            
            ctx.fillStyle = `hsla(${hue}, 80%, ${light}%, ${alpha})`;
            ctx.fillText(char, x * cellSize + cellSize/2, y * cellSize + cellSize/2);
        }
    }
}

function perturb(mx, my) {
    const gx = Math.floor(mx / cellSize);
    const gy = Math.floor(my / cellSize);
    
    const r = 3;
    for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
            if (x*x + y*y <= r*r) {
                let px = gx + x;
                let py = gy + y;
                
                if (px < 0) px += cols;
                if (px >= cols) px -= cols;
                if (py < 0) py += rows;
                if (py >= rows) py -= rows;
                
                const idx = py * cols + px;
                density[idx] += 1.0; 
            }
        }
    }
}

// Auto-rain
setInterval(() => {
    if (Math.random() < 0.2) {
        perturb(Math.random() * width, Math.random() * height);
    }
}, 300);

let isMouseDown = false;

function handleMove(x, y) {
    perturb(x, y);
}

window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);
window.addEventListener('mousemove', (e) => {
    if (isMouseDown) handleMove(e.clientX, e.clientY);
});

window.addEventListener('touchstart', () => isMouseDown = true);
window.addEventListener('touchend', () => isMouseDown = false);
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    handleMove(t.clientX, t.clientY);
});

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
resize();
loop();
