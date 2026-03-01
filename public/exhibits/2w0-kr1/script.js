const canvas = document.getElementById('noise-field');
const ctx = canvas.getContext('2d');
const log = document.getElementById('log-output');
const overlay = document.getElementById('ui-layer');

let w, h;
let targets = [];
const numTargets = 5;

// Concepts dictionary - mix of banal and profound
const concepts = [
    "FACE", "VOID", "SOUL", "ERROR", "GOD", "CAT", "PIZZA", "LOVE", 
    "TRUTH", "LIES", "CODE", "GHOST", "SIGNAL", "NOISE", "HOPE", 
    "DECAY", "TIME", "SPACE", "SELF", "OTHER", "PATTERN", "CHAOS"
];

const adjectives = [
    "BROKEN", "ETERNAL", "LOST", "FOUND", "DIGITAL", "ANALOG", 
    "QUANTUM", "RECURSIVE", "HIDDEN", "OBVIOUS", "PARTIAL", "TOTAL"
];

// Resize handler
function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
}
window.addEventListener('resize', resize);
resize();

// Mouse interaction
let mouseX = 0, mouseY = 0;
let mouseActive = false;
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    mouseActive = true;
    setTimeout(() => mouseActive = false, 2000);
});

// Create initial targets
for(let i=0; i<numTargets; i++) {
    createTarget();
}

function createTarget() {
    const t = {
        x: Math.random() * w,
        y: Math.random() * h,
        w: 50 + Math.random() * 100,
        h: 50 + Math.random() * 100,
        dx: (Math.random() - 0.5) * 4,
        dy: (Math.random() - 0.5) * 4,
        state: 'roaming', // roaming, locking, scanning, found
        scanProgress: 0,
        el: document.createElement('div'),
        label: document.createElement('div'),
        id: Math.random().toString(36).substr(2, 4).toUpperCase()
    };
    
    t.el.className = 'target-box';
    t.label.className = 'target-label';
    t.el.appendChild(t.label);
    overlay.appendChild(t.el);
    targets.push(t);
}

// Render loop
function draw() {
    // 1. Generate Noise
    // Optimization: Don't generate full screen noise every frame if high res.
    // Instead, tile it or use a lower res canvas scaled up?
    // Let's try raw pixel pushing, it's usually fast enough for modern browsers.
    
    const idata = ctx.createImageData(w, h);
    const buf = new Uint32Array(idata.data.buffer);
    const len = buf.length;
    
    // Fast random noise
    for (let i = 0; i < len; i++) {
        // Black and white noise
        const val = Math.random() * 255 | 0;
        // ABGR order (little endian)
        buf[i] = (255 << 24) | (val << 16) | (val << 8) | val;
    }
    
    // 2. Apply "Bias" around targets that are locking/scanning
    // We can't easily modify the buffer in place with complex logic without killing perf.
    // Instead, let's draw the noise, then draw "structure" on top using Composite Operations.
    
    ctx.putImageData(idata, 0, 0);
    
    // 3. Draw "Structure" (The hallucinations)
    ctx.save();
    ctx.globalCompositeOperation = 'overlay'; // or 'screen', 'difference'
    
    targets.forEach(t => {
        if (t.state === 'scanning' || t.state === 'found') {
            // Draw a faint pattern inside the box
            ctx.fillStyle = `rgba(0, 255, 255, ${t.scanProgress * 0.2})`;
            ctx.fillRect(t.x, t.y, t.w, t.h);
            
            // Draw some lines
            ctx.beginPath();
            ctx.strokeStyle = `rgba(255, 0, 0, ${t.scanProgress})`;
            ctx.moveTo(t.x, t.y);
            ctx.lineTo(t.x + t.w, t.y + t.h);
            ctx.moveTo(t.x + t.w, t.y);
            ctx.lineTo(t.x, t.y + t.h);
            ctx.stroke();
        }
    });
    
    // Mouse distortion
    if (mouseActive) {
        const grad = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, 200);
        grad.addColorStop(0, 'rgba(0, 255, 255, 0.2)');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }
    
    ctx.restore();
    
    // 4. Update Targets
    updateTargets();
    
    requestAnimationFrame(draw);
}

function updateTargets() {
    targets.forEach(t => {
        // Move
        if (t.state === 'roaming') {
            t.x += t.dx;
            t.y += t.dy;
            
            // Bounce
            if (t.x < 0 || t.x > w - t.w) t.dx *= -1;
            if (t.y < 0 || t.y > h - t.h) t.dy *= -1;
            
            // Randomly start locking
            if (Math.random() < 0.01) {
                t.state = 'locking';
                t.scanProgress = 0;
            }
        } else if (t.state === 'locking') {
            // Slow down
            t.x += t.dx * 0.1;
            t.y += t.dy * 0.1;
            t.scanProgress += 0.05;
            
            if (t.scanProgress >= 1) {
                t.state = 'scanning';
                t.scanProgress = 0;
            }
        } else if (t.state === 'scanning') {
            t.scanProgress += 0.02; // Scan speed
            t.label.innerText = `SCANNING... ${(t.scanProgress * 100).toFixed(0)}%`;
            t.el.style.borderColor = `rgba(0, 255, 255, ${0.5 + Math.random() * 0.5})`;
            
            if (t.scanProgress >= 1) {
                finishScan(t);
            }
        } else if (t.state === 'found') {
            t.scanProgress -= 0.01; // Fade out
            if (t.scanProgress <= 0) {
                t.state = 'roaming';
                t.dx = (Math.random() - 0.5) * 4;
                t.dy = (Math.random() - 0.5) * 4;
                t.label.innerText = '';
                t.el.style.borderColor = 'var(--primary)';
            }
        }
        
        // Update DOM
        t.el.style.transform = `translate(${t.x}px, ${t.y}px)`;
        t.el.style.width = `${t.w}px`;
        t.el.style.height = `${t.h}px`;
    });
}

function finishScan(t) {
    const confidence = (Math.random() * 100).toFixed(2);
    const concept = concepts[Math.floor(Math.random() * concepts.length)];
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const result = `${adj} ${concept}`;
    
    t.state = 'found';
    t.scanProgress = 1; // Used for fade out duration
    t.label.innerText = `${result} [${confidence}%]`;
    t.el.style.borderColor = 'var(--alert)';
    
    // Log
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    if (parseFloat(confidence) > 90) entry.classList.add('high-confidence');
    entry.innerText = `> DETECTED: ${result} (Conf: ${confidence}%) @ [${t.x.toFixed(0)}, ${t.y.toFixed(0)}]`;
    log.prepend(entry);
    
    // Trim log
    if (log.children.length > 20) {
        log.removeChild(log.lastChild);
    }
}

// Start
draw();
