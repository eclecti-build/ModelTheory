const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const intro = document.getElementById('intro');
const startBtn = document.getElementById('start-btn');

let audioCtx;
let width, height;
let strings = [];
const numStrings = 60;
let mouse = { x: -1000, y: -1000, px: -1000, py: -1000, active: false };

// A single vibrating string
class HarmonicString {
    constructor(x, i) {
        this.x = x;
        this.index = i;
        // String points: top, control (center), bottom
        this.y0 = 0;
        this.y2 = 0; // will be set to height
        
        // Control point variables for vibration
        this.cx = x;
        this.vx = 0;
        
        // Physical properties
        this.tension = 0.05 + Math.random() * 0.05; // spring constant
        this.dampening = 0.85 + Math.random() * 0.08; // friction
        
        // Base frequency derived from x position
        // Pentatonic scale-ish approach across the screen
        const scale = [130.81, 146.83, 164.81, 196.00, 220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
        const noteIndex = Math.floor((i / numStrings) * scale.length);
        this.baseFreq = scale[noteIndex] + (Math.random() * 2 - 1);
        
        // Audio synthesis state
        this.oscillator = null;
        this.gainNode = null;
        this.isPlucked = false;
        
        // Visuals
        this.hue = 180 + (i / numStrings) * 120; // 180 to 300 (cyan to purple)
    }

    resize(h) {
        this.y2 = h;
    }

    update(dt) {
        // Update string physics
        // Hooke's law: F = -k*x
        const force = -this.tension * (this.cx - this.x);
        this.vx += force;
        this.vx *= this.dampening;
        this.cx += this.vx;

        // Interaction
        if (mouse.active) {
            const hitRadius = 30;
            // Did mouse cross the string?
            const wasLeft = mouse.px < this.x;
            const isLeft = mouse.x < this.x;
            const isNearY = mouse.y > this.y0 && mouse.y < this.y2;
            
            // Check crossing or proximity
            const dist = Math.abs(mouse.x - this.cx);
            
            if (isNearY && ((wasLeft !== isLeft) || dist < hitRadius)) {
                // Pluck it!
                const pluckForce = (mouse.x - mouse.px) * 1.5;
                // Limit force
                const clampedForce = Math.max(-150, Math.min(150, pluckForce));
                
                // Only pluck if the force is somewhat significant or crossing happened
                if (Math.abs(clampedForce) > 5 || wasLeft !== isLeft) {
                    this.vx += clampedForce;
                    this.pluck(Math.abs(this.vx));
                }
            }
        }
        
        // Audio dampening
        if (this.isPlucked && this.gainNode) {
            // Very basic envelope: decrease gain as velocity decreases
            const currentVelocity = Math.abs(this.vx);
            const vRatio = Math.min(1, currentVelocity / 50);
            
            // Don't kill it instantly, let the audio decay naturally
            if (currentVelocity < 0.1 && this.gainNode.gain.value < 0.01) {
                this.isPlucked = false;
                if (this.oscillator) {
                    this.oscillator.stop();
                    this.oscillator.disconnect();
                    this.gainNode.disconnect();
                    this.oscillator = null;
                    this.gainNode = null;
                }
            }
        }
    }

    pluck(velocity) {
        if (!audioCtx) return;
        
        // Create nodes
        if (!this.oscillator) {
            this.oscillator = audioCtx.createOscillator();
            this.gainNode = audioCtx.createGain();
            
            // Richer tone using a custom wave or triangle
            this.oscillator.type = 'triangle'; 
            this.oscillator.frequency.value = this.baseFreq;
            
            // Filter to make it less harsh
            const filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = Math.min(this.baseFreq * 4, 10000);
            
            this.oscillator.connect(filter);
            filter.connect(this.gainNode);
            this.gainNode.connect(audioCtx.destination);
            
            this.oscillator.start();
            this.isPlucked = true;
        }

        // Apply velocity to gain, but clamp
        const targetGain = Math.min(0.3, velocity / 200);
        
        // Attack
        this.gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
        this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, audioCtx.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(targetGain, audioCtx.currentTime + 0.05);
        
        // Decay/Release
        this.gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5 + Math.random());
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(this.x, this.y0);
        // Draw quadratic curve to simulate string bend
        // The control point y is just the middle of the screen for simplicity
        const cy = height / 2;
        ctx.quadraticCurveTo(this.cx, cy, this.x, this.y2);
        
        // Velocity-based styling
        const v = Math.abs(this.vx);
        const alpha = Math.min(1, 0.1 + v / 20);
        const lineWidth = Math.max(1, v / 10);
        
        // Glow effect
        ctx.shadowBlur = v;
        ctx.shadowColor = \`hsla(\${this.hue}, 80%, 60%, \${alpha})\`;
        
        ctx.strokeStyle = \`hsla(\${this.hue}, 70%, 50%, \${alpha})\`;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
        
        // Reset shadow for next string
        ctx.shadowBlur = 0;
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Setup interactions
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    
    canvas.addEventListener('mouseenter', () => mouse.active = true);
    canvas.addEventListener('mouseleave', () => { mouse.active = false; mouse.px = mouse.x = -1000; });
    
    canvas.addEventListener('touchstart', (e) => {
        mouse.active = true;
        updateMouseFromTouch(e);
        mouse.px = mouse.x;
        mouse.py = mouse.y;
    }, { passive: false });
    
    canvas.addEventListener('touchend', () => mouse.active = false);

    // Initial string creation
    createStrings();
    
    // Render loop
    requestAnimationFrame(loop);
}

function createStrings() {
    strings = [];
    const spacing = width / (numStrings + 1);
    for (let i = 0; i < numStrings; i++) {
        const x = spacing * (i + 1);
        strings.push(new HarmonicString(x, i));
    }
    // Set heights
    strings.forEach(s => s.resize(height));
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Recreate strings to adjust to new width
    createStrings();
}

function onMouseMove(e) {
    mouse.px = mouse.x;
    mouse.py = mouse.y;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
}

function onTouchMove(e) {
    e.preventDefault();
    updateMouseFromTouch(e);
}

function updateMouseFromTouch(e) {
    if (e.touches.length > 0) {
        mouse.px = mouse.x;
        mouse.py = mouse.y;
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
    }
}

let lastTime = 0;
function loop(time) {
    const dt = (time - lastTime) / 1000;
    lastTime = time;
    
    // Clear with slight trailing effect
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    strings.forEach(s => {
        s.update(dt);
        s.draw(ctx);
    });
    
    requestAnimationFrame(loop);
}

startBtn.addEventListener('click', () => {
    intro.style.opacity = '0';
    setTimeout(() => {
        intro.style.display = 'none';
        canvas.style.opacity = '1';
        
        // Initialize AudioContext on user gesture
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            audioCtx = new AudioContext();
        }
        
        // Trigger a gentle wave across all strings
        strings.forEach((s, i) => {
            setTimeout(() => {
                s.vx = 40; // Initial bump
                s.pluck(40);
            }, i * 20);
        });
        
    }, 500);
});

// Setup visuals initially
init();
