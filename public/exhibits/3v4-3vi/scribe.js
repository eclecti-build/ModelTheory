// Procedural Scribe System
// Simulates a hand writing an alien script

const canvas = document.getElementById('paper');
const ctx = canvas.getContext('2d');
const statusDiv = document.getElementById('status');

let width, height;
let time = 0;
let isDrawing = true;
let globalInk = 0.8; // Ink opacity
let anxiety = 0.2; // How erratic the writing is

let audioCtx;
let noiseBuffer;
let gainNode;
let noiseSource;
let audioInitialized = false;

// Perlin Noise Implementation (simple 2D)
const noise = (() => {
    const p = new Uint8Array(512);
    const permutation = [151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,72,56,249,153,81,101,155,236,212,80,132,111,254,98,193,79,156,233,124,207,184,24,251,232,22,239,185,114,242,107,129,51,5,214,152,66,128,150,250,70,119,178,126,206,204,228,49,248,162,235,44,115,223,163,50,4,67,108,179,167,47,141,195,191,123,238,218,104,118,255,210,34,85,222,9,205,192,202,112,213,29,82,145,215,97,189,2,224,246,14,243,61,19,42,12,38,157,78,172,182,199,221,43,181,17,144,39,121,113,154,84,31,241,110,93,180,227,127,183,176,106,194,59,203,138,53,45,28,147,219,253,160,230,137,170,175,197,201];
    for (let i = 0; i < 256; i++) p[256 + i] = p[i] = permutation[i];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(t, a, b) { return a + t * (b - a); }
    function grad(hash, x, y, z) {
        const h = hash & 15;
        const u = h < 8 ? x : y;
        const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    return {
        simplex2: function(xin, yin) {
            const X = Math.floor(xin) & 255;
            const Y = Math.floor(yin) & 255;
            xin -= Math.floor(xin);
            yin -= Math.floor(yin);
            const u = fade(xin);
            const v = fade(yin);
            const A = p[X] + Y, AA = p[A], AB = p[A + 1], B = p[X + 1] + Y, BA = p[B], BB = p[B + 1];
            return lerp(v, lerp(u, grad(p[AA], xin, yin, 0), grad(p[BA], xin - 1, yin, 0)),
                           lerp(u, grad(p[AB], xin, yin - 1, 0), grad(p[BB], xin - 1, yin - 1, 0)));
        }
    };
})();

class Pen {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = 50;
        this.y = 100;
        this.prevX = 50;
        this.prevY = 100;
        this.vx = 0;
        this.vy = 0;
        this.pressure = 0.5;
        this.state = 'writing'; // 'writing', 'lifted'
        this.liftTime = 0;
        this.targetX = 50;
        this.targetY = 100;
        this.lineHeight = 40;
    }

    update() {
        // Store previous position before moving
        this.prevX = this.x;
        this.prevY = this.y;

        if (this.state === 'writing') {
            // Target movement based on writing direction (left to right)
            this.targetX += (Math.random() * 3 + 2) * (1 + anxiety); 
            
            // Add noise to target Y to simulate messy lines
            let noiseY = noise.simplex2(time * 0.1, this.y * 0.01) * 20 * anxiety;
            
            // Physics movement towards target
            let dx = this.targetX - this.x;
            let dy = (this.targetY + noiseY) - this.y;
            
            this.vx += dx * 0.1;
            this.vy += dy * 0.1;
            this.vx *= 0.8; // friction
            this.vy *= 0.8;

            this.x += this.vx;
            this.y += this.vy;

            // Pressure varies with speed (faster = lighter)
            let speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
            this.pressure = Math.max(0.1, 1.5 - speed * 0.1);

            // Add glyph-like flourishes randomly
            if (Math.random() < 0.05 * anxiety) {
                this.vy -= (Math.random() * 15 + 5); // Loop up
                this.vx -= (Math.random() * 5); // Loop back
            }
            if (Math.random() < 0.05 * anxiety) {
                this.vy += (Math.random() * 15 + 5); // Loop down
            }

            // End of line?
            if (this.x > width - 50) {
                this.newLine();
            }

            // Random "space" or lift
            if (Math.random() < 0.02) {
                this.state = 'lifted';
                this.liftTime = Math.random() * 20 + 10;
                this.targetX += Math.random() * 30 + 10; // Space width
            }

        } else if (this.state === 'lifted') {
            this.liftTime--;
            
            // Move invisibly to next spot
            let dx = this.targetX - this.x;
            let dy = this.targetY - this.y;
            this.x += dx * 0.1; // slower move when lifted
            this.y += dy * 0.1;

            if (this.liftTime <= 0) {
                this.state = 'writing';
                this.vy = 2; // Impact velocity
                // Reset velocity slightly
                this.vx = 2;
                // Important: reset prev pos to current to avoid connecting line
                this.prevX = this.x;
                this.prevY = this.y;
            }
        }
    }

    newLine() {
        this.state = 'lifted';
        this.liftTime = 40;
        this.targetX = 50 + Math.random() * 20; // Indent variance
        this.targetY += this.lineHeight;
        
        // Scroll if needed
        if (this.targetY > height - 100) {
            let overflow = this.targetY - (height - 100);
            shiftCanvas(overflow);
            this.y -= overflow;
            this.targetY -= overflow;
            // Also adjust prevY so we don't draw a line from bottom to top
            this.prevY -= overflow; 
        }
    }
}

let pen = new Pen();

function shiftCanvas(amount) {
    // Capture current content
    let tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    let tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(canvas, 0, 0);
    
    // Clear and redraw shifted up
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#f0eee5';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(tempCanvas, 0, -amount);
}

function initAudio() {
    if (audioInitialized) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        let bufferSize = 2 * audioCtx.sampleRate;
        noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        let output = noiseBuffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
            let white = Math.random() * 2 - 1;
            output[i] = (lastOut + (0.02 * white)) / 1.02;
            lastOut = output[i];
            output[i] *= 3.5; 
        }
        
        gainNode = audioCtx.createGain();
        gainNode.gain.value = 0;
        gainNode.connect(audioCtx.destination);
        
        noiseSource = audioCtx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;
        
        // Filter to make it sound paper-y
        let filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 800;
        filter.Q.value = 1;
        
        noiseSource.connect(filter);
        filter.connect(gainNode);
        noiseSource.start();
        
        audioInitialized = true;
    } catch(e) {
        console.warn("Audio init failed", e);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    // Reset background
    ctx.fillStyle = '#f0eee5';
    ctx.fillRect(0, 0, width, height);
    
    pen.reset();
}

function loop() {
    time += 0.05;
    pen.update();

    // Draw
    if (pen.state === 'writing') {
        ctx.beginPath();
        ctx.moveTo(pen.prevX, pen.prevY);
        
        // Dynamic width based on pressure
        let w = Math.max(0.5, (pen.pressure * 3) + noise.simplex2(time, 0));
        ctx.lineWidth = w;
        
        // Ink color (dark sepia) with alpha variation
        ctx.strokeStyle = `rgba(40, 35, 30, ${globalInk * pen.pressure})`;
        
        ctx.lineTo(pen.x, pen.y);
        ctx.stroke();
        
        // Splatter
        if (Math.random() < 0.01 * anxiety) {
            ctx.fillStyle = `rgba(40, 35, 30, ${Math.random() * 0.5})`;
            let r = Math.random() * 2;
            ctx.beginPath();
            ctx.arc(pen.x + (Math.random()-0.5)*10, pen.y + (Math.random()-0.5)*10, r, 0, Math.PI*2);
            ctx.fill();
        }

        // Audio modulation
        if (audioInitialized && audioCtx.state === 'running') {
            let speed = Math.sqrt(pen.vx*pen.vx + pen.vy*pen.vy);
            // Smooth gain changes
            gainNode.gain.setTargetAtTime(Math.min(0.15, speed * 0.02), audioCtx.currentTime, 0.05);
        }
    } else {
        if (audioInitialized && audioCtx.state === 'running') {
            gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
        }
    }

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', (e) => {
    initAudio();
    if(audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    // Disrupt pen
    pen.state = 'lifted';
    pen.liftTime = 20;
    pen.targetX = e.clientX; 
    pen.targetY = e.clientY;
    
    // Increase anxiety temporarily
    anxiety = Math.min(1.0, anxiety + 0.3);
    
    statusDiv.textContent = "interrupted";
    statusDiv.style.opacity = 1;
    setTimeout(() => {
        anxiety = 0.2; // Calm down eventually
        statusDiv.textContent = "scribing...";
        statusDiv.style.opacity = 0.7;
    }, 2000);
});

// Start
resize();
loop();
