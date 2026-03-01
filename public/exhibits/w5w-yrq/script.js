// Web Audio Context - initialize on user interaction
let audioCtx;
let masterGain;

class SoundEngine {
    constructor() {
        this.baseFreq = 220;
        this.detune = 0;
        this.delay = null;
        this.reverb = null;
    }

    init() {
        if (audioCtx) return;
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.5;
        masterGain.connect(audioCtx.destination);

        // Setup delay
        this.delay = audioCtx.createDelay();
        this.delay.delayTime.value = 0.4;
        const delayFeedback = audioCtx.createGain();
        delayFeedback.gain.value = 0.4;
        
        // Simple reverb using convolution if possible, or just feedback delay
        // For simplicity and compatibility, we'll stick to a nice stereo delay
        const delayL = audioCtx.createDelay();
        const delayR = audioCtx.createDelay();
        const feedL = audioCtx.createGain();
        const feedR = audioCtx.createGain();
        const merger = audioCtx.createChannelMerger(2);

        delayL.delayTime.value = 0.3;
        delayR.delayTime.value = 0.45;
        feedL.gain.value = 0.3;
        feedR.gain.value = 0.3;

        // Routing for stereo delay
        // Signal -> Split -> L/R Delay -> Feedback -> Merge -> Master
        // But for per-particle sound, we'll just connect to this bus
        
        this.busInput = audioCtx.createGain();
        this.busInput.connect(masterGain);
        this.busInput.connect(delayL);
        this.busInput.connect(delayR);
        
        delayL.connect(feedL);
        feedL.connect(delayL);
        delayL.connect(merger, 0, 0);

        delayR.connect(feedR);
        feedR.connect(delayR);
        delayR.connect(merger, 0, 1);
        
        merger.connect(masterGain);
    }

    playTone(x, y) {
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const panner = audioCtx.createStereoPanner();

        // Frequency based on Y position (higher Y = lower pitch generally, but let's invert for intuition)
        // Map 0-1 Y to freq range
        const minFreq = 100;
        const maxFreq = 800;
        // Invert Y so top of screen is high pitch
        const freq = minFreq + (1 - y) * (maxFreq - minFreq);
        
        // Pan based on X
        const pan = (x * 2) - 1; // -1 to 1

        osc.type = 'sine';
        osc.frequency.value = freq;
        
        // Envelope
        const now = audioCtx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

        panner.pan.value = pan;

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(this.busInput);

        osc.start(now);
        osc.stop(now + 2);
        
        // Clean up nodes after playing
        setTimeout(() => {
            osc.disconnect();
            gain.disconnect();
            panner.disconnect();
        }, 2000);
    }
}

class Particle {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        // Random velocity
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 2 + 0.5;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        
        this.life = 1.0;
        this.decay = Math.random() * 0.01 + 0.005;
        this.size = Math.random() * 3 + 2;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.size *= 0.99; // Shrink slightly
    }

    draw(ctx) {
        ctx.beginPath();
        // Use HSL for easy color manipulation
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, ${this.life})`;
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

class App {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.soundEngine = new SoundEngine();
        this.particles = [];
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.hue = 0;
        this.lastX = 0;
        this.lastY = 0;
        this.isInteracting = false;
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        // Interaction listeners
        this.canvas.addEventListener('mousemove', (e) => this.handleMove(e.clientX, e.clientY));
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.handleMove(touch.clientX, touch.clientY);
        }, { passive: false });
        
        this.canvas.addEventListener('mousedown', () => this.isInteracting = true);
        this.canvas.addEventListener('mouseup', () => this.isInteracting = false);
        this.canvas.addEventListener('touchstart', () => this.isInteracting = true);
        this.canvas.addEventListener('touchend', () => this.isInteracting = false);

        // Overlay handling
        const overlay = document.getElementById('overlay');
        overlay.addEventListener('click', () => {
            if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
            } else {
                this.soundEngine.init();
            }
            overlay.classList.add('hidden');
        });
        
        // Start loop immediately
        this.loop();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    handleMove(x, y) {
        // Normalize coordinates for sound
        const normX = x / this.width;
        const normY = y / this.height;
        
        // Spawn particles
        const count = 3;
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, this.hue));
        }

        // Play sound throttled roughly
        if (Math.random() > 0.8) { // Don't play on every single frame/move event
             this.soundEngine.playTone(normX, normY);
        }
        
        this.hue += 0.5;
    }

    loop() {
        // Trail effect
        this.ctx.fillStyle = 'rgba(15, 23, 42, 0.2)'; // Dark blue background with transparency
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Update and draw particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.update();
            p.draw(this.ctx);
            
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }

        requestAnimationFrame(() => this.loop());
    }
}

// Start app
const app = new App();
