const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let plants = [];
const colors = [
    '#FF5E5B', '#D8D8D8', '#FFFFEA', '#00CECB', '#FFED66'
];

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

window.addEventListener('resize', resize);
resize();

// Let's rewrite the logic to be tip-based for better performance and branching.

class Tip {
    constructor(x, y, angle, life, color, width, generation) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.life = life; // Steps remaining
        this.color = color;
        this.width = width;
        this.generation = generation;
        this.speed = 2;
    }

    update() {
        if (this.life <= 0) return [];

        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;
        this.life--;

        // Random wiggle
        this.angle += (Math.random() - 0.5) * 0.2;

        // Damping
        // this.speed *= 0.99; 

        // Draw
        ctx.beginPath();
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.width;
        ctx.globalAlpha = Math.max(0.1, this.life / 150);
        ctx.moveTo(this.x - Math.cos(this.angle) * this.speed, this.y - Math.sin(this.angle) * this.speed);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        const newTips = [];

        // Branching chance
        // Higher chance if it's been growing for a while, but not too late
        if (this.life > 10 && Math.random() < 0.03 && this.generation < 4) {
            const branchAngle = this.angle + (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 4 + Math.random() * 0.5);
            newTips.push(new Tip(
                this.x, 
                this.y, 
                branchAngle, 
                this.life * 0.6, 
                this.color, 
                this.width * 0.7,
                this.generation + 1
            ));
        }

        if (this.life > 0) {
            newTips.push(this); // Keep self alive
        }

        return newTips;
    }
}

let tips = [];

function addPlant(x, y) {
    const color = colors[Math.floor(Math.random() * colors.length)];
    const life = 100 + Math.random() * 100;
    const width = 2 + Math.random() * 3;
    // Start multiple tips from the root for a bushier look
    const count = 3 + Math.floor(Math.random() * 3);
    
    for(let i=0; i<count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
        tips.push(new Tip(x, y, angle, life, color, width, 0));
    }
}

function loop() {
    requestAnimationFrame(loop);

    // Fade effect for trails? No, let's keep it persistent.
    // But maybe very subtle fade to black to prevent overcrowding over LONG time?
    // ctx.fillStyle = 'rgba(5, 5, 5, 0.01)';
    // ctx.fillRect(0, 0, width, height);

    let nextTips = [];
    tips.forEach(tip => {
        const result = tip.update();
        nextTips = nextTips.concat(result);
    });
    tips = nextTips;
}

canvas.addEventListener('mousedown', (e) => {
    addPlant(e.clientX, e.clientY);
    
    // Simple Web Audio for interaction
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContext();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(200 + Math.random() * 400, audioCtx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(50, audioCtx.currentTime + 1);
        
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1);
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 1);
    } catch (e) {
        // Ignore audio errors
    }
});

// Start with one in the middle
addPlant(window.innerWidth / 2, window.innerHeight * 0.8);

loop();
