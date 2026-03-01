// Typographic Entropy
// A study in order and chaos

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const ui = document.getElementById('ui');

let width, height;
let particles = [];
let targets = [];
let mouse = { x: -1000, y: -1000, active: false };
let messageIndex = 0;
const messages = ["ENTROPY", "SYSTEM", "FAIL", "REBOOT", "SILENCE", "ECHO", "VOID", "NULL"];
let frameCount = 0;

// Settings
const FONT_SIZE = 12;
const SPACING = 6; // Grid spacing
const RETURN_SPEED = 0.08;
const FRICTION = 0.92;
const REPULSION_RADIUS = 100;
const REPULSION_STRENGTH = 1.5;

class Particle {
    constructor(x, y) {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.originX = x;
        this.originY = y;
        this.vx = 0;
        this.vy = 0;
        this.char = String.fromCharCode(0x30A0 + Math.random() * 96); // Katakana for glitch aesthetic
        this.color = '#fff';
        this.size = FONT_SIZE;
        this.chaos = 0; 
    }

    update() {
        // Force to return to origin
        const dx = this.originX - this.x;
        const dy = this.originY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist > 0.5) {
            const force = dist * 0.005; 
            this.vx += dx * 0.005; // Spring
            this.vy += dy * 0.005;
        }

        // Mouse repulsion
        const mdx = mouse.x - this.x;
        const mdy = mouse.y - this.y;
        const mDist = Math.sqrt(mdx * mdx + mdy * mdy);

        if (mDist < REPULSION_RADIUS) {
            const force = (REPULSION_RADIUS - mDist) / REPULSION_RADIUS;
            const angle = Math.atan2(mdy, mdx);
            this.vx -= Math.cos(angle) * force * REPULSION_STRENGTH;
            this.vy -= Math.sin(angle) * force * REPULSION_STRENGTH;
            this.chaos = 1.0;
        }

        // Physics
        this.vx *= FRICTION;
        this.vy *= FRICTION;
        this.x += this.vx;
        this.y += this.vy;
        
        // Chaos decay
        this.chaos *= 0.95;

        // Color
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const val = Math.max(50, 255 - speed * 40);
        this.color = `rgb(${val}, ${val}, ${val})`;
    }

    draw() {
        ctx.fillStyle = this.color;
        // Random char flicker if chaotic
        if (this.chaos > 0.5 && Math.random() > 0.8) {
            this.char = String.fromCharCode(0x30A0 + Math.random() * 96);
        }
        ctx.font = `${this.size}px monospace`;
        ctx.fillText(this.char, this.x, this.y);
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        mouse.active = true;
    });
    
    // Cycle messages on click
    window.addEventListener('mousedown', () => {
        messageIndex = (messageIndex + 1) % messages.length;
        createTargets(messages[messageIndex]);
    });
    
    // Touch support
    window.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - rect.left;
        mouse.y = e.touches[0].clientY - rect.top;
        mouse.active = true;
    }, { passive: false });
    
    window.addEventListener('touchstart', (e) => {
        e.preventDefault();
        messageIndex = (messageIndex + 1) % messages.length;
        createTargets(messages[messageIndex]);
    });

    createTargets(messages[0]);
    animate();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    createTargets(messages[messageIndex]);
}

function createTargets(text) {
    // 1. Render text to temporary canvas to find pixel positions
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tCtx = tempCanvas.getContext('2d');
    
    tCtx.fillStyle = '#000';
    tCtx.fillRect(0, 0, width, height);
    tCtx.fillStyle = '#fff';
    
    // Adjust font size to fit width
    let fontSize = 200;
    tCtx.font = `bold ${fontSize}px monospace`;
    let textWidth = tCtx.measureText(text).width;
    while (textWidth > width * 0.8) {
        fontSize -= 10;
        tCtx.font = `bold ${fontSize}px monospace`;
        textWidth = tCtx.measureText(text).width;
    }
    
    tCtx.textAlign = 'center';
    tCtx.textBaseline = 'middle';
    tCtx.fillText(text, width / 2, height / 2);
    
    // 2. Scan for pixels
    const idata = tCtx.getImageData(0, 0, width, height);
    const data = idata.data;
    targets = [];
    
    const step = 8; // Density
    
    for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
            const index = (y * width + x) * 4;
            if (data[index] > 128) {
                targets.push({ x, y });
            }
        }
    }
    
    // 3. Manage particles
    // If we have more targets than particles, add particles
    if (targets.length > particles.length) {
        const diff = targets.length - particles.length;
        for (let i = 0; i < diff; i++) {
            particles.push(new Particle(width/2, height/2));
        }
    } else {
        // If we have fewer targets, remove extra particles
        particles.splice(targets.length);
    }
    
    // 4. Assign targets to particles
    // Shuffle targets to make the transition interesting
    targets.sort(() => Math.random() - 0.5);
    
    for (let i = 0; i < particles.length; i++) {
        particles[i].originX = targets[i].x;
        particles[i].originY = targets[i].y;
        // Reset chaos slightly to trigger movement
        particles[i].chaos = 0.5;
    }
    
    ui.innerText = `SYSTEM STATUS: ${text} // NODES: ${particles.length}`;
}

function animate() {
    // Fade out trail
    ctx.fillStyle = 'rgba(10, 10, 10, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    // Occasional scanline glitch
    if (Math.random() < 0.02) {
        const y = Math.random() * height;
        const h = Math.random() * 20 + 2;
        const drift = (Math.random() - 0.5) * 50;
        try {
            const snippet = ctx.getImageData(0, y, width, h);
            ctx.putImageData(snippet, drift, y);
        } catch(e) {} // Ignore cross-origin issues if they somehow happen (shouldn't here)
    }

    requestAnimationFrame(animate);
}

init();
