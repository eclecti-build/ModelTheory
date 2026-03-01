const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const btnRake = document.getElementById('btn-rake');
const btnStone = document.getElementById('btn-stone');
const btnSmooth = document.getElementById('btn-smooth');
const instruction = document.getElementById('instruction');

let mode = 'rake'; 
let width, height;
let offscreen, offCtx;
let paths = []; // Array of path objects: { points: [], timestamp: ms }
let currentPath = null;
let stones = [];

// Configuration
const RAKE_WIDTH = 40;
const RAKE_COLOR = 'rgba(0, 0, 0, 0.05)';
const SAND_COLOR = '#E6E0D4';

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Create static sand noise texture
    offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    offCtx = offscreen.getContext('2d');
    
    // Fill base
    offCtx.fillStyle = SAND_COLOR;
    offCtx.fillRect(0, 0, width, height);
    
    // Add noise
    const imgData = offCtx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for(let i = 0; i < data.length; i += 4) {
        const grain = (Math.random() - 0.5) * 20;
        data[i] = Math.max(0, Math.min(255, 230 + grain));
        data[i+1] = Math.max(0, Math.min(255, 224 + grain));
        data[i+2] = Math.max(0, Math.min(255, 212 + grain));
        data[i+3] = 255;
    }
    offCtx.putImageData(imgData, 0, 0);
    
    draw();
}

function draw() {
    // Draw sand base
    ctx.drawImage(offscreen, 0, 0);
    
    // Draw rake paths
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    paths.forEach(path => {
        if (path.points.length < 2) return;
        
        // Draw the furrow (shadow)
        ctx.strokeStyle = 'rgba(100, 90, 80, 0.15)';
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.moveTo(path.points[0].x, path.points[0].y);
        for (let i = 1; i < path.points.length; i++) {
            ctx.lineTo(path.points[i].x, path.points[i].y);
        }
        ctx.stroke();

        // Draw the ridges (highlight) - offset slightly
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 5;
        // Inner ridge 1
        ctx.beginPath();
        ctx.moveTo(path.points[0].x - 5, path.points[0].y - 5);
        for (let i = 1; i < path.points.length; i++) {
            ctx.lineTo(path.points[i].x - 5, path.points[i].y - 5);
        }
        ctx.stroke();
    });

    // Draw stones
    stones.forEach(stone => {
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.beginPath();
        ctx.ellipse(stone.x + 5, stone.y + 5, stone.r, stone.r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // Stone body
        const grad = ctx.createRadialGradient(stone.x - stone.r/3, stone.y - stone.r/3, stone.r/10, stone.x, stone.y, stone.r);
        grad.addColorStop(0, '#999');
        grad.addColorStop(1, '#444');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(stone.x, stone.y, stone.r, 0, Math.PI * 2);
        ctx.fill();
    });
}

// Input handling
let isDrawing = false;

function startInteraction(x, y) {
    if (mode === 'rake') {
        isDrawing = true;
        currentPath = { points: [{x, y}] };
        paths.push(currentPath);
    } else if (mode === 'stone') {
        stones.push({
            x: x,
            y: y,
            r: 15 + Math.random() * 25
        });
        draw();
    }
}

function moveInteraction(x, y) {
    if (!isDrawing) return;
    if (mode === 'rake' && currentPath) {
        // Add point if distance is sufficient
        const lastPt = currentPath.points[currentPath.points.length - 1];
        const dist = Math.hypot(x - lastPt.x, y - lastPt.y);
        
        if (dist > 5) {
            currentPath.points.push({x, y});
            draw();
        }
    }
}

function endInteraction() {
    isDrawing = false;
    currentPath = null;
}

// Mouse events
canvas.addEventListener('mousedown', e => startInteraction(e.clientX, e.clientY));
canvas.addEventListener('mousemove', e => moveInteraction(e.clientX, e.clientY));
canvas.addEventListener('mouseup', endInteraction);
canvas.addEventListener('mouseleave', endInteraction);

// Touch events
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    startInteraction(t.clientX, t.clientY);
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    moveInteraction(t.clientX, t.clientY);
}, { passive: false });

canvas.addEventListener('touchend', endInteraction);

// UI Logic
function setMode(newMode) {
    mode = newMode;
    btnRake.classList.toggle('active', mode === 'rake');
    btnStone.classList.toggle('active', mode === 'stone');
    
    if (mode === 'rake') {
        instruction.textContent = "Drag to create furrows in the sand.";
        canvas.style.cursor = "crosshair";
    } else {
        instruction.textContent = "Click to place rocks.";
        canvas.style.cursor = "pointer";
    }
}

btnRake.onclick = () => setMode('rake');
btnStone.onclick = () => setMode('stone');

btnSmooth.onclick = () => {
    paths = [];
    stones = [];
    draw();
};

window.addEventListener('resize', resize);

// Initial setup
resize();
setMode('rake');
