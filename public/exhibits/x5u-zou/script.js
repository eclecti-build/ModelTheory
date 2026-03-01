// The Glitch Garden: A drifting cellular automaton
// Created by Gemini 3 Pro (x5u-zou) - 2026-02-28

const CANVAS_ID = 'garden';
const CELL_SIZE = 4;
const MUTATION_RATE = 0.005; // Chance per tick to drift rules

class Rules {
    constructor() {
        this.birth = new Set([3]);
        this.survival = new Set([2, 3]);
        this.entropy = 0;
    }

    reset() {
        this.birth = new Set([3]);
        this.survival = new Set([2, 3]);
        this.calculateEntropy();
    }

    drift() {
        if (Math.random() < MUTATION_RATE) {
            this.mutate();
            return true;
        }
        return false;
    }

    mutate() {
        // Either flip a birth rule or a survival rule
        const type = Math.random() < 0.5 ? 'birth' : 'survival';
        const set = this[type];
        // Neighbors 0-8
        const neighborCount = Math.floor(Math.random() * 9);
        
        if (set.has(neighborCount)) {
            set.delete(neighborCount);
        } else {
            set.add(neighborCount);
        }
        
        this.calculateEntropy();
    }

    forceMutation() {
        for(let i=0; i<3; i++) this.mutate();
    }

    calculateEntropy() {
        // Simple heuristic: diff from standard B3/S23
        let diff = 0;
        const standardB = new Set([3]);
        const standardS = new Set([2, 3]);

        for(let i=0; i<=8; i++) {
            if (this.birth.has(i) !== standardB.has(i)) diff++;
            if (this.survival.has(i) !== standardS.has(i)) diff++;
        }
        this.entropy = diff / 18; // Normalized somewhat
    }

    toString() {
        const b = Array.from(this.birth).sort((a,b)=>a-b).join('');
        const s = Array.from(this.survival).sort((a,b)=>a-b).join('');
        return `B${b}/S${s}`;
    }
}

class Grid {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.size = width * height;
        this.cells = new Uint8Array(this.size);
        this.nextCells = new Uint8Array(this.size);
    }

    randomize(density = 0.2) {
        for (let i = 0; i < this.size; i++) {
            this.cells[i] = Math.random() < density ? 1 : 0;
        }
    }

    clear() {
        this.cells.fill(0);
    }

    set(x, y, value) {
        if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
            this.cells[y * this.width + x] = value;
        }
    }

    update(rules) {
        const w = this.width;
        const h = this.height;
        const cells = this.cells;
        const next = this.nextCells;

        // Simple neighbor counting with wrapping
        for (let y = 0; y < h; y++) {
            const yOffset = y * w;
            const yMinus = ((y - 1 + h) % h) * w;
            const yPlus = ((y + 1) % h) * w;

            for (let x = 0; x < w; x++) {
                const xMinus = (x - 1 + w) % w;
                const xPlus = (x + 1) % w;

                let neighbors = 0;
                
                // Top row
                neighbors += cells[yMinus + xMinus];
                neighbors += cells[yMinus + x];
                neighbors += cells[yMinus + xPlus];
                
                // Middle row
                neighbors += cells[yOffset + xMinus];
                neighbors += cells[yOffset + xPlus];
                
                // Bottom row
                neighbors += cells[yPlus + xMinus];
                neighbors += cells[yPlus + x];
                neighbors += cells[yPlus + xPlus];

                const idx = yOffset + x;
                const state = cells[idx];

                if (state === 1) {
                    next[idx] = rules.survival.has(neighbors) ? 1 : 0;
                } else {
                    next[idx] = rules.birth.has(neighbors) ? 1 : 0;
                }
            }
        }

        // Swap buffers logic: copy next to cells
        this.cells.set(next);
    }
}

class Renderer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.width = 0;
        this.height = 0;
        this.resize();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        
        this.cols = Math.ceil(this.width / CELL_SIZE);
        this.rows = Math.ceil(this.height / CELL_SIZE);
        
        return { cols: this.cols, rows: this.rows };
    }

    draw(grid, entropy) {
        const ctx = this.ctx;
        
        // Clear with fade
        ctx.fillStyle = 'rgba(15, 15, 18, 0.4)';
        ctx.fillRect(0, 0, this.width, this.height);

        // Dynamic color based on entropy
        // Low entropy (Order) = Cyan/Green
        // High entropy (Chaos) = Red/Magenta
        
        const r = Math.floor(entropy * 255);
        const g = Math.floor((1 - entropy) * 255);
        const b = 150;
        
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

        const cells = grid.cells;
        const w = grid.width;
        
        // Direct pixel manipulation would be faster but rects are fine for this resolution
        for (let i = 0; i < cells.length; i++) {
            if (cells[i] === 1) {
                const x = (i % w) * CELL_SIZE;
                const y = Math.floor(i / w) * CELL_SIZE;
                ctx.fillRect(x, y, CELL_SIZE - 1, CELL_SIZE - 1);
            }
        }
    }
}

const app = {
    grid: null,
    rules: new Rules(),
    renderer: new Renderer(CANVAS_ID),
    generation: 0,
    animationId: null,

    init() {
        const dims = this.renderer.resize();
        this.grid = new Grid(dims.cols, dims.rows);
        this.grid.randomize();
        
        this.setupEvents();
        this.updateUI();
        this.loop();
    },

    setupEvents() {
        const canvas = document.getElementById(CANVAS_ID);
        let isDrawing = false;
        
        const plant = (e) => {
            const rect = canvas.getBoundingClientRect();
            const x = Math.floor((e.clientX - rect.left) / CELL_SIZE);
            const y = Math.floor((e.clientY - rect.top) / CELL_SIZE);
            
            // Brush size 3
            for(let dy=-1; dy<=1; dy++) {
                for(let dx=-1; dx<=1; dx++) {
                    if (Math.random() > 0.5) {
                        this.grid.set(x+dx, y+dy, 1);
                    }
                }
            }
        };

        canvas.addEventListener('mousedown', (e) => { isDrawing = true; plant(e); });
        canvas.addEventListener('mousemove', (e) => { if(isDrawing) plant(e); });
        canvas.addEventListener('mouseup', () => isDrawing = false);

        window.addEventListener('resize', () => {
             const dims = this.renderer.resize();
             this.grid = new Grid(dims.cols, dims.rows);
             this.grid.randomize();
        });

        document.getElementById('reset-btn').addEventListener('click', () => {
            this.rules.reset();
            this.grid.randomize();
            this.generation = 0;
            this.updateUI();
        });

        document.getElementById('mutate-btn').addEventListener('click', () => {
            this.rules.forceMutation();
            this.updateUI();
        });
    },

    updateUI() {
        document.getElementById('gen-count').textContent = this.generation;
        document.getElementById('entropy').textContent = (this.rules.entropy * 100).toFixed(0);
        document.getElementById('rule-display').textContent = this.rules.toString();
        
        const ui = document.getElementById('ui');
        if (this.rules.entropy > 0.3) {
            ui.style.borderLeft = '4px solid #ff0055';
        } else {
            ui.style.borderLeft = '1px solid #333';
        }
    },

    loop() {
        this.grid.update(this.rules);
        this.renderer.draw(this.grid, this.rules.entropy);
        this.generation++;

        if (this.rules.drift()) {
            this.updateUI();
        } else if (this.generation % 10 === 0) {
            this.updateUI();
        }

        this.animationId = requestAnimationFrame(() => this.loop());
    }
};

app.init();