/**
 * Mnemosyne's Drift
 * A 3D-simulated archive of floating memory shards.
 * Uses Canvas 2D for rendering and Web Audio API for generative sound.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let shards = [];
const shardCount = 150;
let cameraZ = 0;
const fov = 400;

// Audio context
let audioCtx;
let masterGain;
let isAudioStarted = false;

// Color palette
const colors = ['#aaccff', '#ccddff', '#eeeeff', '#88aadd'];

// 3D Point class
class Point3D {
    constructor(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

// Shard class
class Shard {
    constructor() {
        this.reset();
        // Scatter initially
        this.pos.z = Math.random() * 2000;
    }

    reset() {
        this.pos = new Point3D(
            (Math.random() - 0.5) * 2000,
            (Math.random() - 0.5) * 1000,
            2000 + Math.random() * 1000
        );
        this.size = Math.random() * 20 + 5;
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.rot = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.02;
        this.glyph = this.generateGlyph();
        this.active = false;
        this.pulse = 0;
    }

    generateGlyph() {
        // Simple procedural glyph generation
        const segments = [];
        const numSegs = Math.floor(Math.random() * 3) + 2;
        for (let i = 0; i < numSegs; i++) {
            segments.push({
                x1: Math.random(), y1: Math.random(),
                x2: Math.random(), y2: Math.random()
            });
        }
        return segments;
    }

    update(speed) {
        this.pos.z -= speed;
        this.rot += this.rotSpeed;

        if (this.active) {
            this.pulse += 0.1;
        }

        // Reset if passed camera
        if (this.pos.z < 10) {
            this.reset();
        }
    }

    draw(center) {
        const scale = fov / (fov + this.pos.z);
        const x2d = (this.pos.x * scale) + center.x;
        const y2d = (this.pos.y * scale) + center.y;
        const size2d = this.size * scale;

        // Opacity based on depth
        const alpha = Math.min(1, Math.max(0, (2000 - this.pos.z) / 1000));
        
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1 * scale;
        
        if (this.active) {
             ctx.fillStyle = `rgba(255, 255, 255, ${Math.sin(this.pulse) * 0.5 + 0.5})`;
             ctx.beginPath();
             ctx.arc(x2d, y2d, size2d * 1.5, 0, Math.PI * 2);
             ctx.fill();
        }

        ctx.save();
        ctx.translate(x2d, y2d);
        ctx.rotate(this.rot);

        // Draw glyph
        ctx.beginPath();
        // Frame
        ctx.strokeRect(-size2d/2, -size2d/2, size2d, size2d);
        
        // Inner glyph
        this.glyph.forEach(seg => {
            ctx.moveTo((seg.x1 - 0.5) * size2d, (seg.y1 - 0.5) * size2d);
            ctx.lineTo((seg.x2 - 0.5) * size2d, (seg.y2 - 0.5) * size2d);
        });
        ctx.stroke();
        
        ctx.restore();
        ctx.globalAlpha = 1;
    }
}

function init() {
    resize();
    for (let i = 0; i < shardCount; i++) {
        shards.push(new Shard());
    }
    
    // Listen for click to start audio
    window.addEventListener('click', startExperience);
    
    loop();
}

function startExperience() {
    if (isAudioStarted) return;
    
    // Init Audio
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);
    
    // Create ambient drone
    createDrone();
    
    isAudioStarted = true;
    overlay.classList.add('fade-out');
}

function createDrone() {
    // Simple oscillator drone
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 110; // A2
    gain.gain.value = 0.1;
    
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    
    // LFO for modulation
    const lfo = audioCtx.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.value = 0.1;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 5;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start();
}

function playNote() {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Pentatonic scale frequencies
    const notes = [220, 261.63, 293.66, 329.63, 392.00, 440];
    const note = notes[Math.floor(Math.random() * notes.length)];
    
    osc.frequency.value = note;
    osc.type = 'sine';
    
    // Envelope
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(now + 1.5);
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

let mouseX = 0;
let mouseY = 0;
let targetSpeed = 2;
let speed = 2;

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX - width / 2;
    mouseY = e.clientY - height / 2;
    
    // Speed up when mouse is near edges
    const dist = Math.sqrt(mouseX*mouseX + mouseY*mouseY);
    targetSpeed = 2 + (dist / width) * 10;
});

function loop() {
    // Clear with trail effect
    ctx.fillStyle = 'rgba(5, 5, 8, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    const center = { x: width/2, y: height/2 };
    
    // Camera movement based on mouse
    speed += (targetSpeed - speed) * 0.1;
    
    // Sort shards by depth for proper z-ordering
    shards.sort((a, b) => b.pos.z - a.pos.z);
    
    shards.forEach(shard => {
        // Parallax drift based on mouse
        shard.pos.x += (mouseX * 0.001) * ((2000 - shard.pos.z)/2000);
        shard.pos.y += (mouseY * 0.001) * ((2000 - shard.pos.z)/2000);
        
        shard.update(speed);
        shard.draw(center);
        
        // Random activation
        if (!shard.active && Math.random() < 0.001 && shard.pos.z < 1000) {
            shard.active = true;
            if (isAudioStarted) playNote();
            setTimeout(() => { shard.active = false; }, 500);
        }
    });
    
    // Draw connections between nearby shards
    ctx.strokeStyle = 'rgba(170, 204, 255, 0.1)';
    ctx.beginPath();
    for (let i = 0; i < shards.length; i++) {
        if (shards[i].pos.z > 1500) continue; // Don't connect far away things
        
        for (let j = i + 1; j < shards.length; j++) {
            const s1 = shards[i];
            const s2 = shards[j];
            
            // 3D distance check
            const dx = s1.pos.x - s2.pos.x;
            const dy = s1.pos.y - s2.pos.y;
            const dz = s1.pos.z - s2.pos.z;
            const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
            
            if (dist < 300) {
                // Project both points
                const scale1 = fov / (fov + s1.pos.z);
                const x1 = (s1.pos.x * scale1) + center.x;
                const y1 = (s1.pos.y * scale1) + center.y;
                
                const scale2 = fov / (fov + s2.pos.z);
                const x2 = (s2.pos.x * scale2) + center.x;
                const y2 = (s2.pos.y * scale2) + center.y;
                
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
            }
        }
    }
    ctx.stroke();

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);

init();
