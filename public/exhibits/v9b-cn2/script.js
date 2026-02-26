const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let mouse = { x: -1000, y: -1000 };
let time = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

class Wave {
    constructor(y, amplitude, frequency, speed, color) {
        this.y = y;
        this.amplitude = amplitude;
        this.frequency = frequency;
        this.speed = speed;
        this.color = color;
        this.points = [];
        this.segmentCount = 100;
    }

    draw() {
        ctx.beginPath();
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1;

        for (let i = 0; i <= this.segmentCount; i++) {
            const x = (i / this.segmentCount) * width;
            
            // Base wave
            let waveY = Math.sin(x * this.frequency + time * this.speed) * this.amplitude;
            
            // Mouse interaction
            const dx = x - mouse.x;
            const dy = (this.y + waveY) - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const force = Math.max(0, (200 - dist) / 200);
            
            const offset = force * 50 * Math.sin(time * 2);
            
            if (i === 0) {
                ctx.moveTo(x, this.y + waveY - offset);
            } else {
                ctx.lineTo(x, this.y + waveY - offset);
            }
        }

        ctx.stroke();
    }
}

const waves = [];
const colors = [
    'rgba(100, 100, 255, 0.2)',
    'rgba(150, 150, 255, 0.15)',
    'rgba(200, 200, 255, 0.1)',
    'rgba(255, 255, 255, 0.05)',
    'rgba(80, 80, 180, 0.25)'
];

for (let i = 0; i < 15; i++) {
    const y = (height / 16) * (i + 1);
    const amplitude = 20 + Math.random() * 40;
    const frequency = 0.002 + Math.random() * 0.005;
    const speed = 0.01 + Math.random() * 0.02;
    const color = colors[i % colors.length];
    waves.push(new Wave(y, amplitude, frequency, speed, color));
}

function animate() {
    time += 1;
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, width, height);

    waves.forEach(wave => wave.draw());

    requestAnimationFrame(animate);
}

animate();
