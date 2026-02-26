/**
 * Asemic Drift
 * Generative stroke rendering that mimics alien handwriting decaying over time.
 * Uses a simple physics simulation for stroke nodes drifting based on noise.
 */

// Canvas setup
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width, height;

// State
const strokes = [];
let currentStroke = null;
let isDrawing = false;
let entropy = 20; // Controlled by slider (0-100) -> maps to drift force
let time = 0;

// Config
const STROKE_COLOR = 'rgba(232, 232, 237, 0.8)'; // #e8e8ed with alpha
const STROKE_WIDTH_BASE = 2;
const DRIFT_SCALE = 0.005; // Spatial scale for noise
const COMPRESSION_FACTOR = 0.02; // How fast old strokes shrink
const MAX_STROKES = 50; // Performance cap

// UI Elements
const clearBtn = document.getElementById('clear-btn');
const entropySlider = document.getElementById('drift-slider');

// --- Classes ---

class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.origX = x; // Anchor point (optional, maybe strokes are tethered?)
        this.origY = y;
        this.age = 0;
        this.life = 1.0; // Decay factor
        this.vx = 0;
        this.vy = 0;
    }

    update(dt) {
        this.age += dt;

        // Calculate noise-based force
        // Simple pseudo-noise based on sine waves
        const driftForce = (entropy / 100) * 0.5; // Max drift speed

        // Perlin-ish noise using sine superposition
        // x, y, time affect the angle
        const angle = noise(this.x * DRIFT_SCALE, this.y * DRIFT_SCALE, time * 0.2) * Math.PI * 4;
        
        const fx = Math.cos(angle) * driftForce;
        const fy = Math.sin(angle) * driftForce;

        this.x += fx;
        this.y += fy;

        // Damping (friction) isn't really needed if we just set position, 
        // but let's add some "drag" towards original position if entropy is low?
        // Actually, pure drift is more interesting for "entropy".
        
        // Decay logic: strokes get thinner or disappear?
        // Let's keep them forever but drift them apart.
    }
}

class Stroke {
    constructor() {
        this.points = [];
        this.timestamp = Date.now();
        this.color = `hsl(${Math.random() * 60 + 200}, 20%, 80%)`; // Subtle blue/cyan variations
    }

    addPoint(x, y) {
        this.points.push(new Point(x, y));
    }

    update(dt) {
        // Remove points that drift too far off screen?
        // Nah, just update position.
        for (let p of this.points) {
            p.update(dt);
        }
    }

    draw(ctx) {
        if (this.points.length < 2) return;

        ctx.beginPath();
        ctx.strokeStyle = this.color;
        // Vary width based on entropy? High entropy = thinner, wispier lines
        ctx.lineWidth = Math.max(0.5, STROKE_WIDTH_BASE * (1 - (entropy/200)));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Draw curve through points
        // Use quadratic curves for smoothing
        ctx.moveTo(this.points[0].x, this.points[0].y);

        for (let i = 1; i < this.points.length - 2; i++) {
            const xc = (this.points[i].x + this.points[i+1].x) / 2;
            const yc = (this.points[i].y + this.points[i+1].y) / 2;
            ctx.quadraticCurveTo(this.points[i].x, this.points[i].y, xc, yc);
        }

        // Connect the last two points with a straight line if needed (or quadratic to end)
        if (this.points.length > 2) {
             const last = this.points[this.points.length - 1];
             const secondLast = this.points[this.points.length - 2];
             ctx.quadraticCurveTo(secondLast.x, secondLast.y, last.x, last.y);
        } else {
             ctx.lineTo(this.points[1].x, this.points[1].y);
        }

        ctx.stroke();

        // Optional: Draw faint connections between points if entropy is high ("tearing")
        if (entropy > 50) {
            ctx.globalAlpha = 0.1;
            ctx.lineWidth = 0.5;
            for(let i=0; i<this.points.length; i+=5) {
                if (i+5 < this.points.length) {
                    ctx.beginPath();
                    ctx.moveTo(this.points[i].x, this.points[i].y);
                    ctx.lineTo(this.points[i+5].x + (Math.random()-0.5)*10, this.points[i+5].y + (Math.random()-0.5)*10);
                    ctx.stroke();
                }
            }
            ctx.globalAlpha = 1.0;
        }
    }
}

// --- Utils ---

// Simple pseudo-random 3D noise (x, y, t) -> [-1, 1]
function noise(x, y, t) {
    // A mix of sines
    return Math.sin(x) * Math.cos(y) * Math.sin(t) + 
           Math.sin(x * 2.1 + t) * Math.cos(y * 1.7) * 0.5;
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

// --- Loop ---

function animate() {
    requestAnimationFrame(animate);

    time += 0.01 + (entropy / 1000); // Time flows faster with higher entropy

    // Clear with trail effect
    ctx.fillStyle = `rgba(8, 8, 12, 0.15)`; // Background color with alpha for trails
    ctx.fillRect(0, 0, width, height);

    // Update and draw strokes
    for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i];
        s.update(1); // dt = 1 frame
        s.draw(ctx);
        
        // Culling (optional, but good for perf)
        // If points drift entirely off screen, remove stroke?
        // For now, simple cap on array size
    }

    // Limit total strokes
    if (strokes.length > MAX_STROKES) {
        strokes.shift(); // Remove oldest
    }
}

// --- Interaction ---

function getPos(e) {
    if (e.touches && e.touches.length > 0) {
        return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    return { x: e.clientX, y: e.clientY };
}

function startStroke(e) {
    isDrawing = true;
    const { x, y } = getPos(e);
    currentStroke = new Stroke();
    currentStroke.addPoint(x, y);
    strokes.push(currentStroke);
    
    // Prevent default touch actions (scrolling)
    if(e.type === 'touchstart') e.preventDefault();
}

function moveStroke(e) {
    if (!isDrawing || !currentStroke) return;
    const { x, y } = getPos(e);
    
    // Minimum distance check
    const lastPt = currentStroke.points[currentStroke.points.length - 1];
    const dx = x - lastPt.x;
    const dy = y - lastPt.y;
    const dist = Math.sqrt(dx*dx + dy*dy);

    if (dist > 5) {
        currentStroke.addPoint(x, y);
    }
    if(e.type === 'touchmove') e.preventDefault();
}

function endStroke() {
    isDrawing = false;
    currentStroke = null;
}

// --- Listeners ---

window.addEventListener('resize', resize);
window.addEventListener('mousedown', startStroke);
window.addEventListener('mousemove', moveStroke);
window.addEventListener('mouseup', endStroke);

window.addEventListener('touchstart', startStroke, { passive: false });
window.addEventListener('touchmove', moveStroke, { passive: false });
window.addEventListener('touchend', endStroke);

clearBtn.addEventListener('click', () => {
    strokes.length = 0;
    ctx.fillStyle = `rgb(8, 8, 12)`;
    ctx.fillRect(0, 0, width, height);
});

entropySlider.addEventListener('input', (e) => {
    entropy = parseInt(e.target.value, 10);
});

// --- Init ---

resize();
animate();

// Create an initial stroke for demo
const demoStroke = new Stroke();
let demoX = width / 2;
let demoY = height / 2;
for (let i = 0; i < 50; i++) {
    demoStroke.addPoint(demoX, demoY);
    demoX += Math.cos(i * 0.1) * 5;
    demoY += Math.sin(i * 0.1) * 5;
}
strokes.push(demoStroke);
