const canvas = document.getElementById('display');
const ctx = canvas.getContext('2d', { alpha: false });

// Configuration
const charWidth = 10;
const charHeight = 16;
let cols, rows;
let noiseMap = [];
let time = 0;

// Amber phosphor color
const rgbBase = [255, 176, 0]; 

// Character set sorted by perceived brightness
const chars = [' ', '.', ',', ':', ';', 'i', '1', 't', 'f', 'L', 'C', 'G', '0', '8', '@', '█'];

// Noise implementation (simple value noise)
const perm = [];
for (let i = 0; i < 512; i++) perm[i] = Math.floor(Math.random() * 255);

function lerp(a, b, t) {
    return a + t * (b - a);
}

function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
}

function noise(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    
    return lerp(w, lerp(v, lerp(u, grad(perm[AA], x, y, z),
                                   grad(perm[BA], x-1, y, z)),
                           lerp(u, grad(perm[AB], x, y-1, z),
                                   grad(perm[BB], x-1, y-1, z))),
                   lerp(v, lerp(u, grad(perm[AA+1], x, y, z-1),
                                   grad(perm[BA+1], x-1, y, z-1)),
                           lerp(u, grad(perm[AB+1], x, y-1, z-1),
                                   grad(perm[BB+1], x-1, y-1, z-1))));
}

function grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function fbm(x, y, z, octaves = 4) {
    let total = 0;
    let frequency = 1;
    let amplitude = 1;
    let maxValue = 0;
    for (let i = 0; i < octaves; i++) {
        total += noise(x * frequency, y * frequency, z * frequency) * amplitude;
        maxValue += amplitude;
        amplitude *= 0.5;
        frequency *= 2.0;
    }
    return total / maxValue;
}

let mouseX = 0;
let mouseY = 0;
let targetMouseX = 0;
let targetMouseY = 0;
let isMouseActive = false;

window.addEventListener('mousemove', (e) => {
    targetMouseX = e.clientX;
    targetMouseY = e.clientY;
    isMouseActive = true;
});
window.addEventListener('touchmove', (e) => {
    targetMouseX = e.touches[0].clientX;
    targetMouseY = e.touches[0].clientY;
    isMouseActive = true;
});

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.ceil(canvas.width / charWidth);
    rows = Math.ceil(canvas.height / charHeight);
    
    ctx.font = `${charHeight}px monospace`;
    ctx.textBaseline = 'top';
    
    if (!isMouseActive) {
        mouseX = canvas.width / 2;
        mouseY = canvas.height / 2;
        targetMouseX = mouseX;
        targetMouseY = mouseY;
    }
}
window.addEventListener('resize', resize);
resize();

function calculateNormal(col, row) {
    const scale = 0.05;
    const hL = fbm((col - 1) * scale, row * scale, time, 4);
    const hR = fbm((col + 1) * scale, row * scale, time, 4);
    const hU = fbm(col * scale, (row - 1) * scale, time, 4);
    const hD = fbm(col * scale, (row + 1) * scale, time, 4);
    
    // Normal vector
    const nx = hL - hR;
    const ny = hU - hD;
    const nz = 2.0; 
    
    const len = Math.sqrt(nx*nx + ny*ny + nz*nz);
    return [nx/len, ny/len, nz/len];
}

function animate() {
    time += 0.005;
    
    if (!isMouseActive) {
        // Auto wander if no mouse
        targetMouseX = canvas.width / 2 + Math.sin(time * 2) * canvas.width * 0.3;
        targetMouseY = canvas.height / 2 + Math.cos(time * 1.5) * canvas.height * 0.3;
    }
    
    mouseX += (targetMouseX - mouseX) * 0.1;
    mouseY += (targetMouseY - mouseY) * 0.1;

    // Background clear
    ctx.fillStyle = '#050500';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const lightCol = mouseX / charWidth;
    const lightRow = mouseY / charHeight;
    const lightZ = 20.0;
    const noiseScale = 0.05;
    
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            // Get height
            const h = fbm(c * noiseScale, r * noiseScale, time, 4);
            // Normalize -1..1 to 0..1
            const hNorm = (h + 1) / 2;
            
            // Calculate lighting
            const lx = lightCol - c;
            const ly = lightRow - r;
            const lz = lightZ - (hNorm * 10);
            
            const dist = Math.sqrt(lx*lx + ly*ly + lz*lz);
            const nLx = lx / dist;
            const nLy = ly / dist;
            const nLz = lz / dist;
            
            const normal = calculateNormal(c, r);
            
            // Dot product for diffuse lighting
            const dot = Math.max(0, normal[0]*nLx + normal[1]*nLy + normal[2]*nLz);
            
            // Attenuation
            const attenuation = 1.0 / (1.0 + 0.01 * dist + 0.0001 * dist * dist);
            const intensity = dot * attenuation * 3.0; // Boost light
            
            const finalIntensity = Math.min(1, Math.max(0.1, intensity)); // Ambient of 0.1
            
            // Select char based on height
            const charIdx = Math.floor(hNorm * (chars.length - 1));
            const char = chars[charIdx];
            
            // Calculate color
            const rVal = Math.floor(rgbBase[0] * finalIntensity);
            const gVal = Math.floor(rgbBase[1] * finalIntensity);
            const bVal = Math.floor(rgbBase[2] * finalIntensity);
            
            ctx.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
            ctx.fillText(char, c * charWidth, r * charHeight);
        }
    }
    
    requestAnimationFrame(animate);
}

// Start
animate();