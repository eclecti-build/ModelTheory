const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

let width, height;
let centerX, centerY;
let weavers = [];
let t = 0;
let mouse = { x: 0, y: 0, active: false };
let audioCtx, masterGain, osc1, osc2;
let isAudioInit = false;

const config = {
    count: 64,
    baseSpeed: 0.02,
    trailFade: 0.05,
    zoom: 1.01,
    rotation: 0.002,
    interactionRadius: 300
};

class Weaver {
    constructor() {
        this.reset();
    }

    reset() {
        this.phase = Math.random() * Math.PI * 2;
        this.freq = { 
            x: 1 + Math.random() * 3, 
            y: 1 + Math.random() * 3 
        };
        this.amp = { 
            x: width * 0.2 + Math.random() * width * 0.2, 
            y: height * 0.2 + Math.random() * height * 0.2 
        };
        const hue = Math.random() * 60 + 180; // Cyan to Purple
        this.color = `hsla(${hue}, 100%, 70%, 1)`;
        this.lastPos = null;
    }

    update() {
        // Lissajous
        let x = Math.sin(t * this.freq.x + this.phase) * this.amp.x;
        let y = Math.cos(t * this.freq.y + this.phase) * this.amp.y;

        // Mouse influence
        if (mouse.active) {
            const dx = (centerX + x) - mouse.x;
            const dy = (centerY + y) - mouse.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < config.interactionRadius) {
                const force = (1 - dist / config.interactionRadius);
                x += dx * force * 0.5;
                y += dy * force * 0.5;
            }
        }

        const px = centerX + x;
        const py = centerY + y;

        if (this.lastPos) {
            ctx.beginPath();
            ctx.strokeStyle = this.color;
            ctx.lineWidth = 2;
            ctx.moveTo(this.lastPos.x, this.lastPos.y);
            ctx.lineTo(px, py);
            ctx.stroke();
        }

        this.lastPos = { x: px, y: py };
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;
    
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    
    weavers = [];
    for(let i=0; i<config.count; i++) {
        weavers.push(new Weaver());
    }
}

function initAudio() {
    if (isAudioInit) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.05;
        masterGain.connect(audioCtx.destination);
        
        osc1 = audioCtx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.value = 110;
        osc1.connect(masterGain);
        osc1.start();
        
        osc2 = audioCtx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.value = 164.81;
        osc2.connect(masterGain);
        osc2.start();
        
        isAudioInit = true;
    } catch (e) { console.warn(e); }
}

function loop() {
    // 1. Feedback / Decay
    // Draw current canvas scaled up slightly (zoom effect)
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(config.zoom, config.zoom);
    ctx.rotate(config.rotation);
    ctx.translate(-centerX, -centerY);
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();

    // Fade out (darken)
    ctx.fillStyle = `rgba(0, 0, 0, ${config.trailFade})`;
    ctx.fillRect(0, 0, width, height);

    // 2. Draw Weavers
    ctx.globalCompositeOperation = 'lighter';
    t += config.baseSpeed;
    
    for (let w of weavers) {
        w.update();
    }
    
    ctx.globalCompositeOperation = 'source-over';

    // 3. Audio
    if (isAudioInit && mouse.active) {
        const pan = (mouse.x / width) * 2 - 1;
        // Simple detune based on mouse x
        osc1.detune.value = pan * 100;
        osc2.detune.value = -pan * 100;
    }

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('click', () => {
    initAudio();
    if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    // Burst
    config.rotation = -config.rotation;
    weavers.forEach(w => w.reset());
});

resize();
loop();
