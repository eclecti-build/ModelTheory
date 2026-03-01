// Configuration
const CONFIG = {
    nodeCount: 60,
    connectionDistance: 150,
    triggerDistance: 145, // Slightly less than connection to debounce
    baseSpeed: 0.5,
    mouseRepulsion: 100,
    colors: ['#00ffff', '#ff00ff', '#ffff00']
};

// Audio Context
let audioCtx;
let isAudioStarted = false;

// Scale (Pentatonic Minor C)
const NOTES = [
    261.63, // C4
    311.13, // Eb4
    349.23, // F4
    392.00, // G4
    466.16, // Bb4
    523.25, // C5
    622.25, // Eb5
    698.46, // F5
];

class Node {
    constructor(canvasWidth, canvasHeight) {
        this.x = Math.random() * canvasWidth;
        this.y = Math.random() * canvasHeight;
        this.vx = (Math.random() - 0.5) * CONFIG.baseSpeed;
        this.vy = (Math.random() - 0.5) * CONFIG.baseSpeed;
        this.radius = Math.random() * 2 + 1;
        this.connections = new Set(); // Track current connections
        this.baseColor = CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];
        this.brightness = 0.5;
    }

    update(width, height, mouse) {
        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Bounce
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Keep bounds
        this.x = Math.max(0, Math.min(width, this.x));
        this.y = Math.max(0, Math.min(height, this.y));

        // Mouse interaction
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < CONFIG.mouseRepulsion) {
            const angle = Math.atan2(dy, dx);
            const force = (CONFIG.mouseRepulsion - dist) / CONFIG.mouseRepulsion;
            this.vx += Math.cos(angle) * force * 0.1;
            this.vy += Math.sin(angle) * force * 0.1;
        }

        // Dampen velocity
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > CONFIG.baseSpeed * 4) {
            this.vx *= 0.95;
            this.vy *= 0.95;
        } else if (speed < CONFIG.baseSpeed) {
            this.vx *= 1.05;
            this.vy *= 1.05;
        }
        
        // Decay brightness
        this.brightness = Math.max(0.2, this.brightness - 0.01);
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.baseColor;
        ctx.globalAlpha = this.brightness;
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    
    pulse() {
        this.brightness = 1.0;
    }
}

// Audio System - Simple Pluck Synthesis
function playTone(freq, volume = 0.1) {
    if (!audioCtx || !isAudioStarted) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 2);
}

// Main Application
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width, height;
let nodes = [];
const mouse = { x: -1000, y: -1000 };

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Re-initialize if empty
    if (nodes.length === 0) {
        for (let i = 0; i < CONFIG.nodeCount; i++) {
            nodes.push(new Node(width, height));
        }
    }
}

function initAudio() {
    if (isAudioStarted) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    isAudioStarted = true;
    document.getElementById('intro').classList.add('fade-out');
    
    // Initial drone or startup sound
    playTone(NOTES[0], 0.05);
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    // Update nodes
    nodes.forEach(node => node.update(width, height, mouse));

    // Check connections and draw
    for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        
        for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONFIG.connectionDistance) {
                // Draw line
                const opacity = 1 - (dist / CONFIG.connectionDistance);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.strokeStyle = `rgba(200, 255, 255, ${opacity * 0.3})`;
                ctx.lineWidth = 1;
                ctx.stroke();

                // Check for new connection (trigger sound)
                if (!a.connections.has(b)) {
                    a.connections.add(b);
                    b.connections.add(a);
                    
                    // Trigger logic
                    if (isAudioStarted) {
                        const note = NOTES[Math.floor(Math.random() * NOTES.length)];
                        const vol = (1 - (dist / CONFIG.connectionDistance)) * 0.05;
                        playTone(note, vol);
                        a.pulse();
                        b.pulse();
                    }
                }
            } else {
                // Disconnect
                if (a.connections.has(b)) {
                    a.connections.delete(b);
                    b.connections.delete(a);
                }
            }
        }
        
        a.draw(ctx);
    }

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('click', initAudio);
window.addEventListener('touchstart', (e) => {
    e.preventDefault(); // Prevent scrolling
    initAudio();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });

// Start
resize();
animate();