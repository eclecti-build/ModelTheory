// Web Audio setup
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();

function playTone(freq, type = 'sine', duration = 0.5) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// Plant Logic
class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y; // Typically window.innerHeight
        this.element = document.createElement('div');
        this.element.className = 'plant';
        this.element.style.left = `${(x / window.innerWidth) * 100}%`;
        // Initial rotation
        this.angle = (Math.random() - 0.5) * 20; // -10 to 10 deg
        
        document.getElementById('garden').appendChild(this.element);
        
        this.height = 0;
        this.maxHeight = 100 + Math.random() * 200;
        this.segments = [];
        this.growing = true;
        
        // Play distinct tone for planting
        playTone(200 + Math.random() * 100, 'triangle', 1);
        
        this.growLoop();
    }
    
    growLoop() {
        if (!this.growing) return;
        
        if (this.height < this.maxHeight) {
            this.addSegment();
            setTimeout(() => this.growLoop(), 300 + Math.random() * 200);
        } else {
            this.bloom();
        }
    }
    
    addSegment() {
        const seg = document.createElement('div');
        seg.className = 'stem-segment';
        
        // Random slight variation
        const width = 8 - (this.segments.length * 0.5); // taper
        const height = 15 + Math.random() * 10;
        
        seg.style.setProperty('--width', `${Math.max(2, width)}px`);
        seg.style.setProperty('--height', `${height}px`);
        
        // Sway animation customization
        const duration = 2 + Math.random() * 2;
        const rotStart = -5 + Math.random() * 2;
        const rotEnd = 5 - Math.random() * 2;
        
        seg.style.setProperty('--sway-duration', `${duration}s`);
        seg.style.setProperty('--rot-start', `${rotStart}deg`);
        seg.style.setProperty('--rot-end', `${rotEnd}deg`);
        
        // Chance for leaf
        if (Math.random() > 0.6) {
            const leaf = document.createElement('div');
            leaf.className = `leaf ${Math.random() > 0.5 ? 'left' : 'right'}`;
            seg.appendChild(leaf);
        }
        
        this.element.appendChild(seg); // visual stack (flex-direction: column-reverse handles order)
        this.segments.push(seg);
        this.height += height;
        
        // Audio feedback - higher pitch as it grows
        const baseFreq = 300;
        const pitch = baseFreq + (this.segments.length * 50) + (Math.random() * 20);
        playTone(pitch, 'sine', 0.3);
    }
    
    bloom() {
        this.growing = false;
        const flower = document.createElement('div');
        flower.className = 'flower';
        
        // Random flower color
        const hues = [340, 50, 200, 280]; // pink, yellow, purple, violet
        const hue = hues[Math.floor(Math.random() * hues.length)];
        flower.style.backgroundColor = `hsl(${hue}, 70%, 80%)`;
        
        this.element.appendChild(flower); // Top of stack
        
        playTone(800 + Math.random() * 200, 'sine', 1.5);
    }
}

// Interaction
const garden = document.getElementById('garden');

garden.addEventListener('click', (e) => {
    // Resume audio context on first interaction if needed
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    const rect = garden.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = rect.height; // Always plant at bottom
    
    new Plant(x, y);
});

// Initial plant
setTimeout(() => {
    const w = window.innerWidth;
    new Plant(w / 2, window.innerHeight);
}, 1000);
