const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const spacing = 15;
const damping = 0.985;

let buffer1;
let buffer2;

function init() {
    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('click', onClick);
    window.addEventListener('touchstart', onClick, { passive: false });
    
    onResize();
    
    // Initial splash
    disturb(width / 2, height / 2, 2000);
    
    loop();
}

function onResize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / spacing);
    rows = Math.ceil(height / spacing);
    
    const size = cols * rows;
    buffer1 = new Float32Array(size);
    buffer2 = new Float32Array(size);
}

function onClick(e) {
    let x, y;
    if (e.changedTouches) {
        const rect = canvas.getBoundingClientRect();
        x = e.changedTouches[0].clientX - rect.left;
        y = e.changedTouches[0].clientY - rect.top;
    } else {
        const rect = canvas.getBoundingClientRect();
        x = e.clientX - rect.left;
        y = e.clientY - rect.top;
    }
    disturb(x, y, 1000);
}

function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    disturb(e.clientX - rect.left, e.clientY - rect.top, 50);
}

function onTouchMove(e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    disturb(touch.clientX - rect.left, touch.clientY - rect.top, 50);
}

function disturb(x, y, strength) {
    if (!buffer1) return;
    
    const cx = Math.floor(x / spacing);
    const cy = Math.floor(y / spacing);
    const radius = 2;
    
    for (let i = -radius; i <= radius; i++) {
        for (let j = -radius; j <= radius; j++) {
            const col = cx + i;
            const row = cy + j;
            
            if (col >= 1 && col < cols - 1 && row >= 1 && row < rows - 1) {
                const dist = Math.sqrt(i*i + j*j);
                if (dist <= radius) {
                    const idx = row * cols + col;
                    buffer1[idx] += strength * (1 - dist/radius);
                }
            }
        }
    }
}

function update() {
    if (!buffer1 || !buffer2) return;
    
    for (let i = 1; i < cols - 1; i++) {
        for (let j = 1; j < rows - 1; j++) {
            const idx = j * cols + i;
            
            // Neighbor average
            const n = (buffer1[idx - 1] +
                       buffer1[idx + 1] +
                       buffer1[idx - cols] +
                       buffer1[idx + cols]) / 2;
            
            let val = n - buffer2[idx];
            val *= damping;
            
            buffer2[idx] = val;
        }
    }

    // Swap
    const temp = buffer1;
    buffer1 = buffer2;
    buffer2 = temp;
}

function draw() {
    if (!buffer1) return;
    
    // Trail effect
    ctx.fillStyle = 'rgba(10, 10, 10, 0.4)';
    ctx.fillRect(0, 0, width, height);
    
    for (let i = 1; i < cols - 1; i++) {
        for (let j = 1; j < rows - 1; j++) {
            const idx = j * cols + i;
            const val = buffer1[idx];
            
            if (Math.abs(val) > 0.1) {
                const x = i * spacing;
                const y = j * spacing;
                
                // Color mapping
                // Cyan for peaks, Magenta for troughs
                let r, g, b;
                const intensity = Math.min(60 + Math.abs(val) * 5, 255);
                
                if (val > 0) {
                    r = 0; 
                    g = intensity; 
                    b = intensity;
                } else {
                    r = intensity; 
                    g = 0; 
                    b = intensity;
                }
                
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                
                // Size mapping
                const size = Math.min(Math.abs(val), spacing * 0.9);
                
                ctx.fillRect(x - size/2, y - size/2, size, size);
            }
        }
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

init();
