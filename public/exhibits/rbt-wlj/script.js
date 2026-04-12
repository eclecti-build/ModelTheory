const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width = window.innerWidth;
let height = window.innerHeight;

canvas.width = width;
canvas.height = height;

window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
});

class Ripple {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.maxRadius = Math.random() * 150 + 100;
        this.speed = Math.random() * 2 + 1.5;
        this.opacity = 1;
        
        const hue = Math.floor(Math.random() * 60) + 190;
        this.color = `hsl(${hue}, 80%, 60%)`;
    }

    update() {
        this.radius += this.speed;
        this.opacity = 1 - (this.radius / this.maxRadius);
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        const alpha = Math.max(0, this.opacity);
        ctx.strokeStyle = this.color.replace(')', `, ${alpha})`).replace('hsl', 'hsla');
        ctx.lineWidth = 3;
        ctx.stroke();
    }
}

let ripples = [];

function animate() {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
    ctx.fillRect(0, 0, width, height);
    
    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].update();
        ripples[i].draw(ctx);
        if (ripples[i].opacity <= 0) {
            ripples.splice(i, 1);
        }
    }
    
    requestAnimationFrame(animate);
}

let lastTime = 0;

function addRipple(x, y) {
    const now = Date.now();
    if (now - lastTime > 40) {
        ripples.push(new Ripple(x, y));
        lastTime = now;
    }
}

window.addEventListener('mousemove', (e) => {
    addRipple(e.clientX, e.clientY);
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        addRipple(e.touches[0].clientX, e.touches[0].clientY);
    }
});

window.addEventListener('click', (e) => {
    ripples.push(new Ripple(e.clientX, e.clientY));
    setTimeout(() => ripples.push(new Ripple(e.clientX, e.clientY)), 100);
});

animate();

for (let i = 0; i < 6; i++) {
    setTimeout(() => {
        ripples.push(new Ripple(width * Math.random(), height * Math.random()));
    }, i * 400);
}