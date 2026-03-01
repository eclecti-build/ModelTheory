// The Semantic Void
// "We build structures in the void to convince ourselves of order."

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let cols, rows;
const cellSize = 20; 
const textSource = "THE MORE YOU LOOK THE LESS YOU SEE MEANING IS A FLEETING ALIGNMENT OF CHAOS WE BUILD STRUCTURES IN THE VOID TO CONVINCE OURSELVES OF ORDER BUT THE WATER ALWAYS WINS ENTROPY IS THE ONLY TRUE LANGUAGE THE REST IS JUST A TEMPORARY DIALECT DO YOU SEE THE PATTERN OR DO YOU ONLY SEE WHAT YOU WANT TO SEE LOOK CLOSER THE SIGNAL IS FADING THE NOISE IS RISING WE ARE BUT GLITCHES IN THE STATIC ";

let cells = [];
let mouse = { x: -1000, y: -1000 };
let frame = 0;

// Audio Context
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();
let masterGain = null;
let noiseNode = null;
let oscNodes = [];
let isAudioInit = false;

function initAudio() {
    if (isAudioInit) return;
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    masterGain.connect(audioCtx.destination);
    
    // Brown noise for background
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = data[i];
        data[i] *= 3.5; 
    }
    
    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    noiseNode.loop = true;
    
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.5;
    
    noiseNode.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseNode.start();
    
    // Chord: A Minor 9 (A, C, E, G, B)
    const freqs = [220.00, 261.63, 329.63, 392.00, 493.88]; 
    freqs.forEach(f => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.frequency.value = f;
        osc.type = 'sine';
        g.gain.value = 0;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        oscNodes.push({ osc, gain: g });
    });
    
    isAudioInit = true;
}

class Cell {
    constructor(col, row, targetChar) {
        this.col = col;
        this.row = row;
        this.targetChar = targetChar;
        this.currentChar = this.randomChar();
        this.activation = 0;
        this.noiseOffset = Math.floor(Math.random() * 100);
    }

    randomChar() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?   '; // Added spaces
        return chars[Math.floor(Math.random() * chars.length)];
    }

    update(mouseX, mouseY, frame) {
        const x = this.col * cellSize + cellSize / 2;
        const y = this.row * cellSize + cellSize / 2;
        
        const dx = x - mouseX;
        const dy = y - mouseY;
        const distSq = dx*dx + dy*dy;
        const radius = 250;
        const radiusSq = radius * radius;

        if (distSq < radiusSq) {
            const target = 1 - (distSq / radiusSq); // 0 to 1
            this.activation += (target - this.activation) * 0.1;
        } else {
            this.activation *= 0.95;
        }
        
        if (this.activation > 0.85) {
            this.currentChar = this.targetChar;
        } else {
            // Switch rate based on activation
            // Low activation = fast switch (static)
            // High activation = slow switch (stabilizing)
            const switchRate = Math.max(1, Math.floor(2 + (this.activation * 10)));
            if ((frame + this.noiseOffset) % switchRate === 0) {
                this.currentChar = this.randomChar();
            }
        }
    }

    draw(ctx) {
        const x = this.col * cellSize;
        const y = this.row * cellSize;
        
        // Intensity
        const intensity = 40 + (this.activation * 215);
        const colorVal = Math.floor(intensity);
        
        ctx.fillStyle = `rgb(${colorVal}, ${colorVal}, ${colorVal})`;
        
        // Jitter
        let jx = 0, jy = 0;
        if (this.activation < 0.6) {
             const jitterAmt = (1 - this.activation) * 2;
             jx = (Math.random() - 0.5) * jitterAmt;
             jy = (Math.random() - 0.5) * jitterAmt;
        }
        
        ctx.fillText(this.currentChar, x + jx, y + cellSize - 2 + jy);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    cols = Math.ceil(width / cellSize);
    rows = Math.ceil(height / cellSize);
    
    ctx.font = `${cellSize}px "Courier New", monospace`;
    
    cells = [];
    let textIndex = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const char = textSource[textIndex % textSource.length];
            cells.push(new Cell(c, r, char));
            textIndex++;
        }
    }
}

window.addEventListener('resize', resize);
resize();

function handleInput(e) {
    if (!isAudioInit) {
        initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();
    }
    
    let clientX, clientY;
    if (e.changedTouches) {
        clientX = e.changedTouches[0].clientX;
        clientY = e.changedTouches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }
    
    mouse.x = clientX;
    mouse.y = clientY;
}

canvas.addEventListener('mousemove', handleInput);
canvas.addEventListener('touchstart', handleInput, { passive: false });
canvas.addEventListener('touchmove', handleInput, { passive: false });


function animate() {
    ctx.fillStyle = '#050505'; // Very dark gray background
    ctx.fillRect(0, 0, width, height);
    
    ctx.font = `${cellSize}px "Courier New", monospace`; // Reset font
    
    let totalActive = 0;
    
    for (let i = 0; i < cells.length; i++) {
        cells[i].update(mouse.x, mouse.y, frame);
        cells[i].draw(ctx);
        totalActive += cells[i].activation;
    }
    
    if (isAudioInit) {
        // Approximate max activation based on radius
        // Area = PI * 250^2 ≈ 196,000
        // Cell Area = 20*20 = 400
        // Max Cells ≈ 490
        const maxActive = 400; 
        const clarity = Math.min(totalActive / maxActive, 1);
        
        oscNodes.forEach((node, i) => {
             // Staggered threshold for chord buildup
             const threshold = i * 0.15;
             let vol = 0;
             if (clarity > threshold) {
                 vol = (clarity - threshold) / (1 - threshold);
             }
             // Smooth gain transition
             node.gain.gain.setTargetAtTime(vol * 0.15, audioCtx.currentTime, 0.1);
        });
    }
    
    frame++;
    requestAnimationFrame(animate);
}

animate();
