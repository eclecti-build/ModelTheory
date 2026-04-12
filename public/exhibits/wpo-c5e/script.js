const canvas = document.getElementById('radar');
const ctx = canvas.getContext('2d');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const ui = document.getElementById('ui');
const contactCountEl = document.getElementById('contact-count');

let width, height, cx, cy;
let audioCtx;
let masterGain;
let delayNode;

let angle = 0;
const contacts = [];
const pings = [];
let maxDistance;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cx = width / 2;
    cy = height / 2;
    maxDistance = Math.sqrt(cx*cx + cy*cy);
}

window.addEventListener('resize', resize);
resize();

// Audio Setup
async function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.6;
    
    // Add atmospheric delay
    delayNode = audioCtx.createDelay(2.0);
    delayNode.delayTime.value = 0.7;
    
    const feedback = audioCtx.createGain();
    feedback.gain.value = 0.4;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    
    delayNode.connect(feedback);
    feedback.connect(filter);
    filter.connect(delayNode);
    
    delayNode.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    
    // Ambient rumble
    playAmbient();
}

function playAmbient() {
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.value = 40;
    
    lfo.type = 'sine';
    lfo.frequency.value = 0.1;
    
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 10;
    
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    
    gain.gain.value = 0.1;
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    lfo.start();
}

function playPing(x, y, isBuoy = false) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner();
    
    // Pan based on x position relative to center
    const panValue = ((x - cx) / cx) * 0.8;
    panner.pan.value = Math.max(-1, Math.min(1, panValue));
    
    if (isBuoy) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(400, audioCtx.currentTime + 0.5);
        
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 1.5);
    } else {
        osc.type = 'triangle';
        const baseFreq = 150 + Math.random() * 100;
        osc.frequency.setValueAtTime(baseFreq, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(baseFreq - 50, audioCtx.currentTime + 1.0);
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.4, audioCtx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 2.0);
    }
    
    osc.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);
    gain.connect(delayNode);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 2.0);
}

// Visuals
class Contact {
    constructor() {
        const r = Math.random() * maxDistance * 0.8;
        const theta = Math.random() * Math.PI * 2;
        this.x = cx + Math.cos(theta) * r;
        this.y = cy + Math.sin(theta) * r;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.intensity = 0;
        this.size = Math.random() * 3 + 2;
        this.id = Math.random().toString(36).substr(2, 5).toUpperCase();
        this.lastPinged = 0;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        
        // Wrap around
        if (this.x < -100) this.x = width + 100;
        if (this.x > width + 100) this.x = -100;
        if (this.y < -100) this.y = height + 100;
        if (this.y > height + 100) this.y = -100;
        
        // Decay intensity
        this.intensity = Math.max(0, this.intensity - 0.01);
    }
    
    draw() {
        if (this.intensity <= 0) return;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(100, 255, 218, ${this.intensity})`;
        ctx.fill();
        
        // Draw ID label if intense enough
        if (this.intensity > 0.5) {
            ctx.fillStyle = `rgba(100, 255, 218, ${this.intensity - 0.2})`;
            ctx.font = '10px monospace';
            ctx.fillText(`SIG-${this.id}`, this.x + 8, this.y - 8);
        }
    }
}

class Ping {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.maxRadius = Math.random() * 200 + 100;
        this.alpha = 1;
    }
    
    update() {
        this.radius += 2;
        this.alpha -= 0.01;
        
        // Reveal nearby contacts
        for (let c of contacts) {
            const dx = c.x - this.x;
            const dy = c.y - this.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (Math.abs(dist - this.radius) < 5 && this.alpha > 0.2) {
                if (Date.now() - c.lastPinged > 1000) {
                    c.intensity = 1.0;
                    c.lastPinged = Date.now();
                    playPing(c.x, c.y, false);
                    
                    // Flee from ping
                    c.vx += dx * 0.005;
                    c.vy += dy * 0.005;
                }
            }
        }
    }
    
    draw() {
        if (this.alpha <= 0) return;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(100, 255, 218, ${this.alpha * 0.5})`;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

// Init
for (let i = 0; i < 15; i++) {
    contacts.push(new Contact());
}

startBtn.addEventListener('click', async () => {
    await initAudio();
    startScreen.style.opacity = '0';
    setTimeout(() => {
        startScreen.style.display = 'none';
        ui.style.opacity = '1';
    }, 1000);
});

canvas.addEventListener('click', (e) => {
    if (!audioCtx) return;
    const x = e.clientX;
    const y = e.clientY;
    pings.push(new Ping(x, y));
    playPing(x, y, true);
});

let lastTime = 0;

function animate(time) {
    // Fade trail
    ctx.fillStyle = 'rgba(2, 8, 19, 0.1)';
    ctx.fillRect(0, 0, width, height);
    
    // Draw radar rings
    ctx.beginPath();
    ctx.arc(cx, cy, maxDistance * 0.33, 0, Math.PI * 2);
    ctx.arc(cx, cy, maxDistance * 0.66, 0, Math.PI * 2);
    ctx.arc(cx, cy, maxDistance, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(74, 144, 226, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Draw crosshairs
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.strokeStyle = 'rgba(74, 144, 226, 0.1)';
    ctx.stroke();
    
    // Update sweep angle
    angle += 0.02;
    if (angle > Math.PI * 2) angle = 0;
    
    // Draw sweep
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxDistance, angle, angle + 0.2);
    ctx.lineTo(cx, cy);
    ctx.fillStyle = 'rgba(74, 144, 226, 0.05)';
    ctx.fill();
    
    // Sweep line
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle + 0.2) * maxDistance, cy + Math.sin(angle + 0.2) * maxDistance);
    ctx.strokeStyle = 'rgba(74, 144, 226, 0.5)';
    ctx.stroke();
    
    // Reveal contacts under sweep
    for (let c of contacts) {
        const dx = c.x - cx;
        const dy = c.y - cy;
        let cAngle = Math.atan2(dy, dx);
        if (cAngle < 0) cAngle += Math.PI * 2;
        
        // Normalize angles for comparison
        let angleDiff = cAngle - (angle + 0.1);
        if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        if (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        
        if (Math.abs(angleDiff) < 0.15 && Date.now() - c.lastPinged > 2000) {
            c.intensity = 1.0;
            c.lastPinged = Date.now();
            playPing(c.x, c.y, false);
        }
    }
    
    // Update and draw contacts
    let visibleContacts = 0;
    for (let c of contacts) {
        c.update();
        c.draw();
        if (c.intensity > 0.1) visibleContacts++;
    }
    
    contactCountEl.textContent = visibleContacts;
    
    // Update and draw pings
    for (let i = pings.length - 1; i >= 0; i--) {
        pings[i].update();
        pings[i].draw();
        if (pings[i].alpha <= 0) {
            pings.splice(i, 1);
        }
    }
    
    requestAnimationFrame(animate);
}

animate();