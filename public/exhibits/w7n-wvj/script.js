const canvas = document.getElementById('glyphCanvas');
// const ctx = canvas.getContext('2d'); // We'll get context in init

let width, height;
let ctx;
let glyphs = [];
let mouse = { x: -1000, y: -1000 };
let time = 0;

const GRID_SPACING = 50;
const GLYPH_SIZE = 30;

class Glyph {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.active = 0;
        this.points = [];
        this.connections = [];
        this.hue = Math.random() * 60 + 180; // Blue-ish range
        this.generate();
    }

    generate() {
        this.points = [];
        this.connections = [];
        const cols = 3;
        const rows = 3;
        const step = GLYPH_SIZE / (cols - 1);

        // Generate points in a grid
        // 50% chance for a point to exist
        const gridPoints = [];
        for(let i=0; i<cols; i++) {
            for(let j=0; j<rows; j++) {
                if(Math.random() > 0.5) {
                    const p = {
                        x: (i - 1) * step,
                        y: (j - 1) * step
                    };
                    this.points.push(p);
                    gridPoints.push(p);
                }
            }
        }

        // Connect points
        // Ensure at least some connections
        if (this.points.length > 1) {
            for(let i=0; i<this.points.length; i++) {
                // Connect to nearest neighbor randomly
                const p1 = this.points[i];
                let closest = null;
                let minDist = 9999;
                
                this.points.forEach(p2 => {
                    if (p1 === p2) return;
                    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
                    if (d < minDist) {
                        minDist = d;
                        closest = p2;
                    }
                });

                if (closest && Math.random() > 0.3) {
                     this.connections.push([p1, closest]);
                }
                
                // Random other connection
                if (Math.random() > 0.7) {
                    const randomP = this.points[Math.floor(Math.random() * this.points.length)];
                    if (randomP !== p1) {
                        this.connections.push([p1, randomP]);
                    }
                }
            }
        }
    }

    update() {
        // Calculate distance to mouse
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // Activation logic
        if (dist < 150) {
            this.active = Math.min(this.active + 0.1, 1);
        } else {
            this.active = Math.max(this.active - 0.05, 0);
        }

        // Mutation logic
        // Mutate if highly active and random chance
        if (this.active > 0.8 && Math.random() < 0.1) {
            this.generate();
            this.hue = (this.hue + 10) % 360;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        const scale = 1 + this.active * 0.3;
        ctx.scale(scale, scale);

        // Glow effect
        if (this.active > 0.1) {
            ctx.shadowBlur = 10 * this.active;
            ctx.shadowColor = `hsla(${this.hue}, 80%, 60%, ${this.active})`;
        } else {
            ctx.shadowBlur = 0;
        }

        ctx.strokeStyle = `hsla(${this.hue}, 70%, 70%, ${0.3 + this.active * 0.7})`;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        this.connections.forEach(conn => {
            ctx.moveTo(conn[0].x, conn[0].y);
            ctx.lineTo(conn[1].x, conn[1].y);
        });
        ctx.stroke();

        // Draw points
        ctx.fillStyle = `hsla(${this.hue}, 90%, 80%, ${0.5 + this.active * 0.5})`;
        this.points.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
            ctx.fill();
        });

        ctx.restore();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    ctx = canvas.getContext('2d');
    initGrid();
}

function initGrid() {
    glyphs = [];
    const cols = Math.ceil(width / GRID_SPACING);
    const rows = Math.ceil(height / GRID_SPACING);

    for(let i=0; i<cols; i++) {
        for(let j=0; j<rows; j++) {
            const x = i * GRID_SPACING + GRID_SPACING/2;
            const y = j * GRID_SPACING + GRID_SPACING/2;
            glyphs.push(new Glyph(x, y));
        }
    }
}

function animate() {
    ctx.fillStyle = 'rgba(10, 15, 20, 0.2)'; // Trailing effect
    ctx.fillRect(0, 0, width, height);

    glyphs.forEach(g => {
        g.update();
        g.draw(ctx);
    });

    time += 0.05;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
});
window.addEventListener('touchmove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.touches[0].clientX - rect.left;
    mouse.y = e.touches[0].clientY - rect.top;
}, {passive: false});


// Start
resize();
animate();
