const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let width, height;
let strings = [];
const numStrings = 24;
// Mouse state
let mouse = { x: -1000, y: -1000, prevX: -1000, prevY: -1000 };
let audioCtx;
let isAudioStarted = false;

// Pentatonic frequencies
const getFreq = (i) => {
    const scale = [0, 2, 4, 7, 9]; // Major Pentatonic intervals
    const octave = Math.floor(i / 5);
    const degree = i % 5;
    const semitones = octave * 12 + scale[degree];
    // Base C3 = 130.81
    return 130.81 * Math.pow(2, semitones / 12);
};

class GuitarString {
    constructor(index, x) {
        this.index = index;
        this.baseX = x;
        this.x = x;
        this.vel = 0;
        this.amp = 0; 
        this.phase = 0;
        this.freq = getFreq(index);
        this.color = `hsl(${200 + index * 5}, 80%, 60%)`;
    }

    update() {
        // Physics: Spring-Damper
        const k = 0.05; // Stiffness
        const d = 0.05; // Damping
        const acc = -k * (this.x - this.baseX) - d * this.vel;
        this.vel += acc;
        this.x += this.vel;

        // Interaction
        const speed = Math.abs(mouse.x - mouse.prevX);
        const dist = Math.abs(mouse.x - this.x);
        
        // Repulsion / Pluck
        if (dist < 50 && speed > 2) {
             const force = (mouse.x - mouse.prevX) * 0.2;
             this.vel += force;
             this.amp = Math.abs(force) * 5;
             
             // Trigger sound if we cross the center
             if ((mouse.prevX < this.x && mouse.x > this.x) || (mouse.prevX > this.x && mouse.x < this.x)) {
                 this.play(Math.min(speed / 20, 1));
             }
        }
        
        // Vibration decay
        this.amp *= 0.95;
        this.phase += this.freq * 0.0005; // Visual oscillation
    }

    play(volume) {
        if (!isAudioStarted || !audioCtx) return;
        
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const panner = audioCtx.createStereoPanner();
        
        osc.frequency.value = this.freq;
        osc.type = 'sine'; // Pure tone
        
        const pan = (this.baseX / width) * 2 - 1;
        panner.pan.value = pan;
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(volume * 0.5, audioCtx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.0);
        
        osc.connect(panner);
        panner.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start();
        osc.stop(audioCtx.currentTime + 1.0);
    }

    draw(ctx) {
        ctx.beginPath();
        const vibration = Math.sin(this.phase) * this.amp;
        
        ctx.moveTo(this.baseX, 0);
        
        // Midpoint
        const midY = height / 2;
        const midX = this.x + vibration;
        
        ctx.quadraticCurveTo(midX, midY, this.baseX, height);
        
        ctx.strokeStyle = this.color;
        
        // Line width varies with amplitude
        ctx.lineWidth = 1 + Math.abs(this.amp);
        
        // Glow if moving
        if (Math.abs(this.vel) > 0.5) {
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
        } else {
            ctx.shadowBlur = 0;
        }
        
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    strings = [];
    const step = width / (numStrings + 1);
    for(let i=0; i<numStrings; i++) {
        strings.push(new GuitarString(i, step * (i + 1)));
    }
}

function animate() {
    // Clear with trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    ctx.globalCompositeOperation = 'lighter';
    
    strings.forEach(s => {
        s.update();
        s.draw(ctx);
    });
    
    ctx.globalCompositeOperation = 'source-over';
    
    mouse.prevX = mouse.x;
    mouse.prevY = mouse.y;
    
    requestAnimationFrame(animate);
}

window.addEventListener('resize', init);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });

const start = () => {
    if (isAudioStarted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioStarted = true;
    instruction.style.opacity = 0;
};

window.addEventListener('click', start);
window.addEventListener('touchstart', start);

init();
animate();
