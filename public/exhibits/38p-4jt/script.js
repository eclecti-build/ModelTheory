const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let points = [];
let cols, rows;
const spacing = 40;
const mouseRadius = 200;
const mouseForce = 3.5;
const returnForce = 0.08;
const damping = 0.90;

// Palettes
const palettes = [
    ['#00ffff', '#ff00ff', '#ffff00'], // CMY
    ['#ff5f5f', '#5fafff', '#5fff5f'], // Pastel RGB
    ['#ffffff', '#aaaaaa', '#555555'], // Grayscale
    ['#ff9a9e', '#fecfef', '#a1c4fd']  // Cotton Candy
];
let currentPaletteIndex = 0;

let mouse = { x: -1000, y: -1000 };

class Point {
    constructor(x, y) {
        this.homeX = x;
        this.homeY = y;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
    }

    update() {
        // Calculate distance to mouse
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Mouse repulsion
        if (dist < mouseRadius) {
            const force = (mouseRadius - dist) / mouseRadius;
            const angle = Math.atan2(dy, dx);
            const repulse = force * mouseForce;
            this.vx += Math.cos(angle) * repulse;
            this.vy += Math.sin(angle) * repulse;
        }

        // Return to home spring force
        const homeDx = this.homeX - this.x;
        const homeDy = this.homeY - this.y;
        this.vx += homeDx * returnForce;
        this.vy += homeDy * returnForce;

        // Damping
        this.vx *= damping;
        this.vy *= damping;

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;
    }

    draw(colIndex, rowIndex, palette) {
        const velocity = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const maxVel = 8;
        const normalizedVel = Math.min(velocity / maxVel, 1);
        
        // Color interpolation based on velocity
        // We cycle through palette colors based on velocity intensity
        const colorIndex = Math.floor(normalizedVel * (palette.length - 1));
        // Ensure index is within bounds
        const safeIndex = Math.max(0, Math.min(colorIndex, palette.length - 1));
        const color = palette[safeIndex];

        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1 + normalizedVel * 3;
        ctx.lineCap = 'round';

        // Connect to neighbors
        // Right
        if (colIndex < cols - 1) {
            const rightIndex = colIndex + 1 + rowIndex * cols;
            if (points[rightIndex]) {
                const right = points[rightIndex];
                ctx.beginPath();
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(right.x, right.y);
                ctx.stroke();
            }
        }

        // Bottom
        if (rowIndex < rows - 1) {
            const bottomIndex = colIndex + (rowIndex + 1) * cols;
            if (points[bottomIndex]) {
                const bottom = points[bottomIndex];
                ctx.beginPath();
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(bottom.x, bottom.y);
                ctx.stroke();
            }
        }

        // Draw point
        const radius = 2 + normalizedVel * 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;

    cols = Math.ceil(width / spacing) + 1;
    rows = Math.ceil(height / spacing) + 1;

    points = [];
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            points.push(new Point(x * spacing, y * spacing));
        }
    }
}

function animate() {
    // Fade effect for trails
    // ctx.fillStyle = 'rgba(15, 17, 26, 0.3)';
    // ctx.fillRect(0, 0, width, height);
    // Actually, clearRect is better for this specific look, crisp lines
    ctx.clearRect(0, 0, width, height);

    const palette = palettes[currentPaletteIndex];

    for (let i = 0; i < points.length; i++) {
        points[i].update();
    }

    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const index = x + y * cols;
            if (points[index]) {
                points[index].draw(x, y, palette);
            }
        }
    }

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', init);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('touchmove', (e) => {
    // e.preventDefault(); // allow scrolling if needed, but for full screen canvas maybe not
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('click', () => {
    currentPaletteIndex = (currentPaletteIndex + 1) % palettes.length;
});

// Start
init();
animate();
