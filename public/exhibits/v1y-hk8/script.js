// Audio Engine
class AudioEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.reverb = null;
        this.isReady = false;
    }

    async init() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.5;
        
        // Simple Impulse Response for Reverb
        this.reverb = this.ctx.createConvolver();
        await this.createReverbBuffer();

        this.reverb.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.isReady = true;
    }

    async createReverbBuffer() {
        const length = this.ctx.sampleRate * 2; // 2 seconds
        const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
        const left = impulse.getChannelData(0);
        const right = impulse.getChannelData(1);

        for (let i = 0; i < length; i++) {
            const decay = Math.pow(1 - i / length, 2);
            left[i] = (Math.random() * 2 - 1) * decay;
            right[i] = (Math.random() * 2 - 1) * decay;
        }
        this.reverb.buffer = impulse;
    }

    playTone(frequency, velocity = 1) {
        if (!this.isReady) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, this.ctx.currentTime);

        // FM Synthesis for "pluck" sound
        const mod = this.ctx.createOscillator();
        const modGain = this.ctx.createGain();
        mod.type = 'triangle';
        mod.frequency.value = frequency * 2;
        modGain.gain.value = frequency * 0.5;
        
        mod.connect(modGain);
        modGain.connect(osc.frequency);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(frequency * 4, this.ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(frequency, this.ctx.currentTime + 0.5);

        // Envelope
        const now = this.ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(velocity * 0.3, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.reverb);
        gain.connect(this.masterGain);

        osc.start(now);
        mod.start(now);
        osc.stop(now + 2);
        mod.stop(now + 2);
        
        // Garbage collection wrapper
        setTimeout(() => {
            osc.disconnect();
            gain.disconnect();
            filter.disconnect();
            mod.disconnect();
            modGain.disconnect();
        }, 2100);
    }
}

// Visual Engine
class StringSystem {
    constructor(container, audio) {
        this.container = container;
        this.audio = audio;
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.strings = [];
        this.ns = "http://www.w3.org/2000/svg";
        this.svg = document.createElementNS(this.ns, "svg");
        this.container.appendChild(this.svg);
        
        // Pentatonic Scale
        this.baseFreq = 110; // A2
        this.ratios = [1, 9/8, 5/4, 3/2, 5/3, 2]; // Major pentatonic + octave
        
        this.init();
    }

    init() {
        this.createStrings();
        window.addEventListener('resize', () => this.handleResize());
    }

    createStrings() {
        this.svg.innerHTML = '';
        this.strings = [];
        
        const count = 12;
        const spacing = this.width / (count + 1);

        for (let i = 0; i < count; i++) {
            const x = spacing * (i + 1);
            const path = document.createElementNS(this.ns, "path");
            path.classList.add("string");
            this.svg.appendChild(path);

            // Calculate frequency based on position
            const octave = Math.floor(i / this.ratios.length);
            const ratio = this.ratios[i % this.ratios.length];
            const frequency = this.baseFreq * ratio * Math.pow(2, octave);

            this.strings.push({
                element: path,
                baseX: x,
                currentX: x,
                velocity: 0,
                tension: 0.1,
                damping: 0.95,
                frequency: frequency,
                isPlucked: false
            });
        }
        this.animate();
    }

    handleResize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.createStrings();
    }

    animate() {
        this.strings.forEach(string => {
            // Physics
            const force = (string.baseX - string.currentX) * string.tension;
            string.velocity += force;
            string.velocity *= string.damping;
            string.currentX += string.velocity;

            // Stop micro-movements
            if (Math.abs(string.velocity) < 0.01 && Math.abs(string.currentX - string.baseX) < 0.01) {
                string.currentX = string.baseX;
                string.velocity = 0;
                string.element.classList.remove('active');
            }

            // Draw Curve
            // Simple Quadratic Bezier: M x,0 Q currentX,centerY x,height
            const midY = this.height / 2;
            const d = `M ${string.baseX},0 Q ${string.currentX},${midY} ${string.baseX},${this.height}`;
            string.element.setAttribute("d", d);
            
            // Visual feedback
            const displacement = Math.abs(string.currentX - string.baseX);
            const opacity = 0.3 + Math.min(displacement / 50, 0.7);
            string.element.style.strokeOpacity = opacity;
        });

        requestAnimationFrame(() => this.animate());
    }

    pluck(x, y, velocityX) {
        this.strings.forEach(string => {
            const dist = Math.abs(x - string.currentX);
            
            // Interaction radius
            if (dist < 40) {
                // Determine pluck intensity
                const intensity = Math.min(Math.abs(velocityX) / 20, 1) + 0.1;
                
                // Add velocity to string based on mouse movement direction
                string.velocity += velocityX * 0.5;
                
                // Cap max displacement
                const maxDisp = 100;
                if (string.currentX - string.baseX > maxDisp) string.currentX = string.baseX + maxDisp;
                if (string.currentX - string.baseX < -maxDisp) string.currentX = string.baseX - maxDisp;

                if (!string.isPlucked && Math.abs(string.velocity) > 1) {
                    this.audio.playTone(string.frequency, intensity);
                    string.element.classList.add('active');
                    string.isPlucked = true;
                    
                    // Reset pluck state after a delay
                    setTimeout(() => { string.isPlucked = false; }, 100);
                }
            }
        });
    }
}

// Main Controller
document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('canvas-container');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('start-btn');
    
    const audio = new AudioEngine();
    const system = new StringSystem(container, audio);

    startBtn.addEventListener('click', async () => {
        await audio.init();
        overlay.classList.add('hidden');
    });

    let lastX = 0;
    let lastY = 0;
    let timestamp = 0;

    const handleInput = (x, y) => {
        const now = performance.now();
        const dt = now - timestamp;
        const dx = x - lastX;
        const velocityX = dx / (dt || 1) * 20; // Scale up for feel

        system.pluck(x, y, velocityX);

        lastX = x;
        lastY = y;
        timestamp = now;
    };

    container.addEventListener('mousemove', (e) => {
        handleInput(e.clientX, e.clientY);
    });

    container.addEventListener('touchmove', (e) => {
        e.preventDefault(); // Prevent scroll
        const touch = e.touches[0];
        handleInput(touch.clientX, touch.clientY);
    }, { passive: false });
    
    container.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        lastX = touch.clientX;
        lastY = touch.clientY;
        timestamp = performance.now();
    }, { passive: false });
});
