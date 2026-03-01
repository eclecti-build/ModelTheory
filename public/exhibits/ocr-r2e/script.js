const canvas = document.getElementById('glyphCanvas');
const ctx = canvas.getContext('2d');
const regenerateBtn = document.getElementById('regenerate');

let width, height;
let cols, rows;
const cellSize = 50; // Smaller cells for density
const padding = 8;
let glyphs = [];
let scanLineY = 0;
const scanSpeed = 3;

class Glyph {
    constructor(x, y, size) {
        this.x = x;
        this.y = y;
        this.size = size;
        this.points = [];
        this.colorHue = Math.random() * 60 + 160; // Cyan/Teal range
        this.active = false;
        this.activationTimer = 0;
        this.generate();
    }

    generate() {
        this.points = [];
        const gridSize = 3;
        const step = this.size / gridSize;
        
        // Start point
        let cx = Math.floor(Math.random() * (gridSize + 1));
        let cy = Math.floor(Math.random() * (gridSize + 1));
        this.points.push({x: cx * step, y: cy * step});

        const numSegments = Math.floor(Math.random() * 4) + 2;
        
        for (let i = 0; i < numSegments; i++) {
            // Move to a random adjacent point or stay
            const moves = [
                {dx: 1, dy: 0}, {dx: -1, dy: 0},
                {dx: 0, dy: 1}, {dx: 0, dy: -1},
                {dx: 1, dy: 1}, {dx: -1, dy: -1},
                {dx: 1, dy: -1}, {dx: -1, dy: 1}
            ];
            const move = moves[Math.floor(Math.random() * moves.length)];
            
            cx = Math.max(0, Math.min(gridSize, cx + move.dx));
            cy = Math.max(0, Math.min(gridSize, cy + move.dy));
            
            this.points.push({x: cx * step, y: cy * step});
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Styling based on state
        const isScanHit = this.active;
        const alpha = isScanHit ? 1.0 : 0.3;
        const lineWidth = isScanHit ? 2.5 : 1.5;
        const color = `hsla(${this.colorHue}, 80%, 60%, ${alpha})`;
        
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        if (isScanHit) {
            ctx.shadowBlur = 10;
            ctx.shadowColor = `hsla(${this.colorHue}, 80%, 60%, 0.8)`;
        } else {
            ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        if (this.points.length > 0) {
            ctx.moveTo(this.points[0].x, this.points[0].y);
            for (let i = 1; i < this.points.length; i++) {
                ctx.lineTo(this.points[i].x, this.points[i].y);
            }
        }
        ctx.stroke();

        // Draw dots at vertices
        if (isScanHit) {
            ctx.fillStyle = '#fff';
            this.points.forEach(p => {
                ctx.beginPath();
                ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        ctx.restore();
    }

    update(scanY) {
        // Check intersection with scan line
        // Scan line is horizontal at scanY
        // Glyph area is y to y + size
        if (scanY >= this.y && scanY <= this.y + this.size) {
            if (!this.active) {
                this.active = true;
                this.activationTimer = 20; // Frames to stay active
                // Chance to mutate
                if (Math.random() > 0.7) {
                    this.generate();
                }
            }
        }

        if (this.active) {
            this.activationTimer--;
            if (this.activationTimer <= 0) {
                this.active = false;
            }
        }
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    init();
}

function init() {
    glyphs = [];
    cols = Math.ceil(width / (cellSize + padding));
    rows = Math.ceil(height / (cellSize + padding));

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const gx = c * (cellSize + padding) + padding;
            const gy = r * (cellSize + padding) + padding;
            glyphs.push(new Glyph(gx, gy, cellSize));
        }
    }
    scanLineY = 0;
}

function animate() {
    // Fade background
    ctx.fillStyle = 'rgba(13, 13, 13, 0.15)';
    ctx.fillRect(0, 0, width, height);

    // Move scan line
    scanLineY += scanSpeed;
    if (scanLineY > height) {
        scanLineY = 0;
    }

    // Draw scan line
    ctx.beginPath();
    ctx.moveTo(0, scanLineY);
    ctx.lineTo(width, scanLineY);
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'cyan';
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Update and draw glyphs
    glyphs.forEach(glyph => {
        glyph.update(scanLineY);
        glyph.draw(ctx);
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
regenerateBtn.addEventListener('click', () => {
    glyphs.forEach(g => g.generate());
});

// Start
resize();
animate();
