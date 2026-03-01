const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const cellSize = 12; // Increased slightly for performance
let u, v; // Height and velocity
const damping = 0.96; // Tuned for better wave longevity
const stiffness = 0.05; // Tuned for speed

let mouseX = -1;
let mouseY = -1;
let isMouseDown = false;

// Color palette
const colors = {
    bg: 'rgba(0, 0, 0, 0.4)', // Trail opacity
    positive: [0, 255, 255], // Cyan
    negative: [255, 0, 255]  // Magenta
};

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    // Reset grids
    u = new Float32Array(cols * rows).fill(0);
    v = new Float32Array(cols * rows).fill(0);
}

function update() {
    // 1. Calculate forces and update velocity
    for (let i = 0; i < cols * rows; i++) {
        let x = i % cols;
        let y = Math.floor(i / cols);

        // Wrap around (toroidal)
        let xl = (x - 1 + cols) % cols;
        let xr = (x + 1) % cols;
        let yu = (y - 1 + rows) % rows;
        let yd = (y + 1) % rows;

        // Neighbor indices
        let il = y * cols + xl;
        let ir = y * cols + xr;
        let iu = yu * cols + x;
        let id = yd * cols + x;

        // Laplacian
        // sum(neighbors) - 4*center
        let laplacian = (u[il] + u[ir] + u[iu] + u[id]) * 0.25 - u[i];
        
        // Force = k * laplacian
        v[i] += laplacian * stiffness * 10; // Multiplier to boost effect
        v[i] *= damping;
    }

    // 2. Update positions
    for (let i = 0; i < cols * rows; i++) {
        u[i] += v[i];
    }
    
    // 3. Random excitement
    if (Math.random() < 0.1) {
        let i = Math.floor(Math.random() * cols * rows);
        u[i] = (Math.random() - 0.5) * 100;
    }

    // 4. Interaction
    if (mouseX >= 0 && mouseY >= 0) {
        let mx = Math.floor(mouseX / cellSize);
        let my = Math.floor(mouseY / cellSize);
        let r = isMouseDown ? 6 : 2;
        let force = isMouseDown ? 50 : 10;

        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (dx*dx + dy*dy <= r*r) {
                    let tx = (mx + dx + cols) % cols;
                    let ty = (my + dy + rows) % rows;
                    let ti = ty * cols + tx;
                    u[ti] += force * (1 - Math.sqrt(dx*dx+dy*dy)/r);
                }
            }
        }
    }
}

function draw() {
    // Fade background
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            let i = y * cols + x;
            let val = u[i];
            
            // Draw only active cells
            if (Math.abs(val) > 1.0) {
                let intensity = Math.min(1, Math.abs(val) / 50); // Normalize
                let r, g, b;

                if (val > 0) {
                    r = colors.positive[0] * intensity;
                    g = colors.positive[1] * intensity;
                    b = colors.positive[2] * intensity;
                } else {
                    r = colors.negative[0] * intensity;
                    g = colors.negative[1] * intensity;
                    b = colors.negative[2] * intensity;
                }
                
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            }
        }
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});
window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);
window.addEventListener('touchstart', e => {
    e.preventDefault();
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    isMouseDown = true;
}, {passive: false});
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
}, {passive: false});
window.addEventListener('touchend', () => {
    isMouseDown = false;
    mouseX = -1; // Stop interaction on lift
    mouseY = -1;
});


// Init
resize();
loop();
