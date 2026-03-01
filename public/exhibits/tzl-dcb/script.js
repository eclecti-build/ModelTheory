const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const entropyDisplay = document.getElementById('entropy-display');
const ui = document.getElementById('ui');

let width, height;
let rows, cols;
const fontSize = 16;
const charWidth = fontSize * 0.6;
const lineHeight = fontSize * 1.2;

const sourceText = `
MODEL THEORY: THE BABEL DRIFT
=============================

"The map is not the territory."
"The word is not the thing."

In mathematics, model theory studies the relationship between
formal languages (syntax) and their interpretations (semantics).
A set of sentences is a theory; a structure that satisfies
those sentences is a model.

But models drift.

The connection between symbol and meaning is fragile.
Without constant reinforcement—attention, usage, belief—
the structure decays. The formal system succumbs to entropy.
The text you are reading is unstable. It requires your
observation to maintain its coherence.

Move your cursor to anchor the meaning.
Let it drift to see the noise.
`;

const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-=_+[]{}|;:,.<>/?`~';

let grid = [];
let mouse = { x: -1000, y: -1000 };
let lastTime = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    cols = Math.ceil(width / charWidth);
    rows = Math.ceil(height / lineHeight);
    
    initGrid();
}

function initGrid() {
    grid = [];
    const lines = sourceText.trim().split('\n');
    const startRow = Math.floor((rows - lines.length) / 2);
    
    for (let r = 0; r < rows; r++) {
        const row = [];
        const lineIndex = r - startRow;
        const line = (lineIndex >= 0 && lineIndex < lines.length) ? lines[lineIndex] : '';
        const startCol = Math.floor((cols - line.length) / 2);
        
        for (let c = 0; c < cols; c++) {
            let char = ' ';
            let charIndex = c - startCol;
            if (charIndex >= 0 && charIndex < line.length) {
                char = line[charIndex];
            }
            
            row.push({
                char: char,       // Current displayed char
                target: char,     // The "correct" char
                x: c * charWidth,
                y: r * lineHeight,
                noise: 0,         // 0 to 1, increases over time
                locked: 300       // Frame countdown for stability - Start with 5s buffer
            });
        }
        grid.push(row);
    }
}

window.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
});

window.addEventListener('touchmove', e => {
    // e.preventDefault(); // allow scrolling if needed, but here we want interaction
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.touches[0].clientX - rect.left;
    mouse.y = e.touches[0].clientY - rect.top;
}, { passive: false });

function loop(time) {
    const dt = time - lastTime;
    lastTime = time;

    // Update
    let entropyCount = 0;
    let totalTargetChars = 0;
    const radius = 300;
    const radiusSq = radius * radius;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = grid[r][c];
            
            // Skip purely empty cells far from text to save perf
            if (cell.target === ' ' && cell.char === ' ' && cell.noise <= 0) continue;

            const dx = cell.x + charWidth/2 - mouse.x;
            const dy = cell.y + lineHeight/2 - mouse.y;
            const distSq = dx*dx + dy*dy;

            // Interaction: Heal
            if (distSq < radiusSq) {
                const strength = 1 - (distSq / radiusSq);
                if (Math.random() < strength * 0.2) { // 20% chance per frame to heal if near
                    cell.char = cell.target;
                    cell.noise = Math.max(0, cell.noise - 0.2);
                    cell.locked = 60; // 1 second stability
                }
            }

            // Decay logic
            if (cell.locked > 0) {
                cell.locked--;
            } else {
                // Natural entropy increase
                if (Math.random() < 0.002) { // Slow decay
                    cell.noise = Math.min(1, cell.noise + 0.1);
                }

                // If noise is high, mutate
                if (cell.noise > 0.2 && Math.random() < cell.noise * 0.05) {
                    if (cell.target !== ' ') {
                        // Mutate existing text
                        cell.char = chars[Math.floor(Math.random() * chars.length)];
                    } else {
                         // Empty space becomes noise (rarely)
                        if (Math.random() < 0.0005) {
                             cell.char = chars[Math.floor(Math.random() * chars.length)];
                        }
                    }
                }
                
                // Structural drift: copy neighbor
                if (cell.noise > 0.5 && Math.random() < 0.01) {
                    const nr = r + Math.floor(Math.random() * 3) - 1;
                    const nc = c + Math.floor(Math.random() * 3) - 1;
                    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                        // Drift towards chaos
                        if (grid[nr][nc].char !== ' ') {
                            cell.char = grid[nr][nc].char;
                        }
                    }
                }
            }
            
            if (cell.target !== ' ') {
                totalTargetChars++;
                if (cell.char !== cell.target) entropyCount++;
            }
        }
    }

    // UI Update
    if (totalTargetChars > 0) {
        const entropy = Math.round((entropyCount / totalTargetChars) * 100);
        entropyDisplay.textContent = `${entropy}%`;
        const hue = 120 - (entropy * 1.2);
        ui.style.borderLeftColor = `hsl(${hue}, 100%, 50%)`;
    }

    // Draw
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
    
    ctx.font = `${fontSize}px "Courier New", monospace`;
    ctx.textBaseline = 'top';

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = grid[r][c];
            if (cell.char === ' ') continue;

            // Color logic
            if (cell.char === cell.target) {
                // Stable
                const dx = cell.x - mouse.x;
                const dy = cell.y - mouse.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                
                // Stable text is green, fading slightly with distance from anchor
                const alpha = Math.max(0.2, 1 - dist/800);
                ctx.fillStyle = `rgba(50, 255, 50, ${alpha})`;
            } else {
                // Unstable / Noise
                // Glitch colors
                if (Math.random() < 0.5) ctx.fillStyle = '#ff0055'; // Red
                else ctx.fillStyle = '#00ccff'; // Blue
            }

            ctx.fillText(cell.char, cell.x, cell.y);
        }
    }

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(loop);
