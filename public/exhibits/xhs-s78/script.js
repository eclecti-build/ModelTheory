const canvas = document.getElementById('cityCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let builders = [];
const maxBuilders = 60;
let mouseX = window.innerWidth / 2;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

class Builder {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = height + Math.random() * 50;
        this.w = Math.random() * 25 + 5;
        this.targetH = Math.random() * (height * 0.9) + 50;
        this.speed = Math.random() * 4 + 1;
        
        // Neon Palette
        const colors = [
            '#00ffcc', // Cyan
            '#ff00ff', // Magenta
            '#cc00ff', // Purple
            '#00ccff', // Light Blue
            '#ffffff'  // White
        ];
        this.color = colors[Math.floor(Math.random() * colors.length)];
        
        this.state = 'growing'; 
    }

    update() {
        if (this.state === 'growing') {
            this.y -= this.speed;

            // Subtle drift based on mouse
            const drift = (mouseX - width/2) / (width * 0.8);
            this.x += drift * 3 + (Math.random() - 0.5);

            // Stop growing if too high or randomly
            if (this.y < height - this.targetH || Math.random() > 0.995) {
                this.state = 'finished';
                // Respawn after delay
                setTimeout(() => this.reset(), Math.random() * 1000 + 500);
            }
        }
    }

    draw() {
        if (this.state === 'growing') {
            ctx.fillStyle = this.color;
            ctx.globalAlpha = 0.8;
            ctx.fillRect(this.x, this.y, this.w, this.speed);

            // Add "windows" (dark spots)
            if (Math.random() > 0.7) {
                ctx.fillStyle = '#000';
                ctx.globalAlpha = 0.6;
                const wx = this.x + Math.random() * (this.w - 4) + 2;
                const wy = this.y;
                const ww = Math.random() * (this.w / 2);
                const wh = Math.random() * this.speed;
                ctx.fillRect(wx, wy, ww, wh);
            }
        }
    }
}

function init() {
    resize();
    mouseX = width / 2;
    for (let i = 0; i < maxBuilders; i++) {
        builders.push(new Builder());
    }

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
    });
    
    // Click to clear/reset
    window.addEventListener('click', () => {
        ctx.fillStyle = '#050505';
        ctx.fillRect(0, 0, width, height);
        builders.forEach(b => b.reset());
    });

    animate();
}

function animate() {
    // Fade background to create trails/ghosting
    ctx.fillStyle = 'rgba(5, 5, 5, 0.08)';
    ctx.fillRect(0, 0, width, height);

    builders.forEach(b => {
        b.update();
        b.draw();
    });

    requestAnimationFrame(animate);
}

init();
