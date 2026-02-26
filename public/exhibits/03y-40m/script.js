/**
 * Temporal Lattice — 03y-40m
 * A 4D hypercube projection and interactive particle lattice.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let mouse = { x: 0, y: 0, active: false };
let frame = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

// A tesseract has 16 vertices, each a 4-vector
const vertices = [];
for (let i = 0; i < 16; i++) {
    vertices.push([
        (i & 1) ? 1 : -1,
        (i & 2) ? 1 : -1,
        (i & 4) ? 1 : -1,
        (i & 8) ? 1 : -1
    ]);
}

// Connections for a tesseract
const edges = [];
for (let i = 0; i < 16; i++) {
    for (let j = i + 1; j < 16; j++) {
        let diff = 0;
        for (let k = 0; k < 4; k++) {
            if (((i >> k) & 1) !== ((j >> k) & 1)) diff++;
        }
        if (diff === 1) edges.push([i, j]);
    }
}

function rotate4D(v, theta, phi) {
    // Rotation in XW and YZ planes
    let [x, y, z, w] = v;

    // Rotate in XW plane
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    let x1 = x * cosT - w * sinT;
    let w1 = x * sinT + w * cosT;

    // Rotate in YZ plane
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    let y1 = y * cosP - z * sinP;
    let z1 = y * sinP + z * cosP;

    return [x1, y1, z1, w1];
}

function project(v) {
    let [x, y, z, w] = v;
    // Perspective projection from 4D to 3D, then 3D to 2D
    const distance4D = 2.5;
    const factor4D = 1 / (distance4D - w);
    const x3 = x * factor4D;
    const y3 = y * factor4D;
    const z3 = z * factor4D;

    const distance3D = 3;
    const factor3D = 1 / (distance3D - z3);
    const x2 = x3 * factor3D * width * 0.5;
    const y2 = y3 * factor3D * width * 0.5;

    return { x: x2 + width / 2, y: y2 + height / 2, w: factor4D };
}

function draw() {
    ctx.fillStyle = '#030308';
    ctx.fillRect(0, 0, width, height);

    frame++;
    const t = frame * 0.005;
    const mx = mouse.active ? (mouse.x / width - 0.5) * 4 : 0;
    const my = mouse.active ? (mouse.y / height - 0.5) * 4 : 0;

    const theta = t + mx;
    const phi = t * 0.7 + my;

    const projected = vertices.map(v => project(rotate4D(v, theta, phi)));

    // Draw background subtle grid
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 0.5;
    const gridSize = 80;
    for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }

    // Draw edges
    edges.forEach(([i, j]) => {
        const p1 = projected[i];
        const p2 = projected[j];
        const opacity = (p1.w + p2.w) * 0.5;
        
        ctx.beginPath();
        ctx.strokeStyle = `rgba(160, 160, 255, ${opacity * 0.4})`;
        ctx.lineWidth = 1 + opacity * 2;
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
    });

    // Draw vertices
    projected.forEach(p => {
        const size = 3 + p.w * 5;
        ctx.fillStyle = `rgba(232, 232, 237, ${p.w})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
        
        // Glow effect
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 4);
        gradient.addColorStop(0, `rgba(100, 100, 255, ${p.w * 0.2})`);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 4, 0, Math.PI * 2);
        ctx.fill();
    });

    requestAnimationFrame(draw);
}

draw();
