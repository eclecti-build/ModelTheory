const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d', { alpha: false });
const statsEl = document.getElementById('stats');

// Configuration
const CELL_SIZE = 4; // Visual size of each cell in pixels
let GRID_WIDTH = 0;
let GRID_HEIGHT = 0;
const NUM_SPECIES = 4;

// State
let grid = null;
let nextGrid = null;
let generation = 0;
let isPaused = false;
let selectedSpecies = 0; 
let animationId = null;

// Species definitions
const species = [
    {
        name: "Red Aggressor",
        color: [255, 85, 85],
        birthWeights: [0.8, -0.5, 0.2, 0.2, 0.2], 
        birthThreshold: 2.5,
        survivalWeights: [0.1, -0.2, -0.8, -0.8, -0.8],
        deathThreshold: -3.0
    },
    {
        name: "Green Grower",
        color: [85, 255, 85],
        birthWeights: [0.2, -0.5, 0.8, -0.2, -0.2],
        birthThreshold: 2.0,
        survivalWeights: [0.0, -0.1, 0.5, -0.5, -0.5],
        deathThreshold: -2.0
    },
    {
        name: "Blue Builder",
        color: [85, 85, 255],
        birthWeights: [0.5, -0.2, -0.2, 0.6, 0.1],
        birthThreshold: 2.2,
        survivalWeights: [0.2, 0.1, 0.1, 0.4, 0.1],
        deathThreshold: -4.0
    },
    {
        name: "Yellow Yield",
        color: [255, 255, 85],
        birthWeights: [0.6, 0.8, -0.5, -0.5, 0.3],
        birthThreshold: 2.8,
        survivalWeights: [0.1, 0.5, -0.2, -0.2, 0.2],
        deathThreshold: -1.5
    }
];

// Pre-compute colors
const colors = new Uint32Array(NUM_SPECIES + 1);
// ABGR format for little-endian architectures (most common)
colors[0] = 0xFF1A1A1A; // Background #1a1a1a with full alpha
species.forEach((s, i) => {
    colors[i + 1] = (255 << 24) | (s.color[2] << 16) | (s.color[1] << 8) | s.color[0];
});

// Initialization
function init() {
    resize();
    randomize();
    
    // UI Events
    document.querySelectorAll('.species-btn').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.species-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedSpecies = idx;
        });
    });
    
    // Default selection
    const firstBtn = document.querySelector('.species-btn');
    if (firstBtn) firstBtn.classList.add('selected');

    document.getElementById('clear-btn').addEventListener('click', () => {
        if (grid) grid.fill(0);
        draw();
    });

    document.getElementById('randomize-btn').addEventListener('click', () => {
        randomize();
        if (isPaused) draw();
    });

    document.getElementById('pause-btn').addEventListener('click', (e) => {
        isPaused = !isPaused;
        e.target.textContent = isPaused ? "Resume" : "Pause";
        if (!isPaused) loop();
    });

    // Interaction
    let isDrawing = false;
    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        // Calculate scale factor between CSS pixels and canvas pixels
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return {
            x: Math.floor((e.clientX - rect.left) * scaleX),
            y: Math.floor((e.clientY - rect.top) * scaleY)
        };
    };

    const paint = (e) => {
        if (!grid) return;
        const pos = getPos(e);
        const brushSize = 1; // Radius
        
        for (let dy = -brushSize; dy <= brushSize; dy++) {
            for (let dx = -brushSize; dx <= brushSize; dx++) {
                if (dx*dx + dy*dy <= brushSize*brushSize + 1) {
                    const px = pos.x + dx;
                    const py = pos.y + dy;
                    if (px >= 0 && px < GRID_WIDTH && py >= 0 && py < GRID_HEIGHT) {
                        grid[py * GRID_WIDTH + px] = selectedSpecies + 1;
                    }
                }
            }
        }
        if (isPaused) draw();
    };

    canvas.addEventListener('mousedown', (e) => { isDrawing = true; paint(e); });
    canvas.addEventListener('mousemove', (e) => { if (isDrawing) paint(e); });
    canvas.addEventListener('mouseup', () => isDrawing = false);
    canvas.addEventListener('mouseleave', () => isDrawing = false);
    
    window.addEventListener('resize', () => {
        resize();
        if (isPaused) draw();
    });

    loop();
}

function resize() {
    // Determine grid size based on window size
    const newWidth = Math.ceil(window.innerWidth / CELL_SIZE);
    const newHeight = Math.ceil(window.innerHeight / CELL_SIZE);
    
    // Resize canvas internal resolution to match grid
    canvas.width = newWidth;
    canvas.height = newHeight;

    const newGrid = new Uint8Array(newWidth * newHeight);
    const newNextGrid = new Uint8Array(newWidth * newHeight);

    if (grid) {
        // Copy old grid data to center of new grid
        const offsetX = Math.floor((newWidth - GRID_WIDTH) / 2);
        const offsetY = Math.floor((newHeight - GRID_HEIGHT) / 2);

        for (let y = 0; y < GRID_HEIGHT; y++) {
            for (let x = 0; x < GRID_WIDTH; x++) {
                const targetX = x + offsetX;
                const targetY = y + offsetY;
                if (targetX >= 0 && targetX < newWidth && targetY >= 0 && targetY < newHeight) {
                    newGrid[targetY * newWidth + targetX] = grid[y * GRID_WIDTH + x];
                }
            }
        }
    }

    GRID_WIDTH = newWidth;
    GRID_HEIGHT = newHeight;
    grid = newGrid;
    nextGrid = newNextGrid;
}

function randomize() {
    if (!grid) return;
    for (let i = 0; i < grid.length; i++) {
        grid[i] = Math.random() > 0.85 ? Math.floor(Math.random() * NUM_SPECIES) + 1 : 0;
    }
}

// Reusable array for counts to avoid GC
const counts = new Uint8Array(5);

function update() {
    if (!grid) return;

    // Neighbor offsets
    const offsets = [
        -GRID_WIDTH - 1, -GRID_WIDTH, -GRID_WIDTH + 1,
        -1,                            1,
        GRID_WIDTH - 1,   GRID_WIDTH,  GRID_WIDTH + 1
    ];

    for (let y = 1; y < GRID_HEIGHT - 1; y++) {
        let idx = y * GRID_WIDTH + 1;
        // Optimization: standard loop for inner cells to avoid boundary checks
        for (let x = 1; x < GRID_WIDTH - 1; x++, idx++) {
            const currentSpecies = grid[idx];
            
            // Reset counts
            counts[0] = 0; counts[1] = 0; counts[2] = 0; counts[3] = 0; counts[4] = 0;
            
            // Unrolled neighbor counting for speed
            counts[grid[idx + offsets[0]]]++;
            counts[grid[idx + offsets[1]]]++;
            counts[grid[idx + offsets[2]]]++;
            counts[grid[idx + offsets[3]]]++;
            counts[grid[idx + offsets[4]]]++;
            counts[grid[idx + offsets[5]]]++;
            counts[grid[idx + offsets[6]]]++;
            counts[grid[idx + offsets[7]]]++;

            if (currentSpecies === 0) {
                // Try to birth
                let bestSpecies = 0;
                let bestScore = -Infinity;

                // Check each species for birth potential
                for (let s = 1; s <= NUM_SPECIES; s++) {
                    const spec = species[s-1];
                    let score = 0;
                    // Dot product
                    score += counts[0] * spec.birthWeights[0];
                    score += counts[1] * spec.birthWeights[1];
                    score += counts[2] * spec.birthWeights[2];
                    score += counts[3] * spec.birthWeights[3];
                    score += counts[4] * spec.birthWeights[4];
                    
                    // Add a little noise
                    score += (Math.random() * 0.2 - 0.1);

                    if (score > spec.birthThreshold && score > bestScore) {
                        bestScore = score;
                        bestSpecies = s;
                    }
                }
                nextGrid[idx] = bestSpecies;
            } else {
                // Try to survive
                const spec = species[currentSpecies - 1];
                let survivalScore = 0;
                
                survivalScore += counts[0] * spec.survivalWeights[0];
                survivalScore += counts[1] * spec.survivalWeights[1];
                survivalScore += counts[2] * spec.survivalWeights[2];
                survivalScore += counts[3] * spec.survivalWeights[3];
                survivalScore += counts[4] * spec.survivalWeights[4];
                
                survivalScore += (Math.random() * 0.2 - 0.1);

                if (survivalScore < spec.deathThreshold) {
                    nextGrid[idx] = 0; // Die
                } else {
                    nextGrid[idx] = currentSpecies; // Stay
                }
            }
        }
    }
    
    // Handle edges (simplified: just clear them or keep them static to avoid complexity)
    // Or just ignore them (they stay 0)
    
    // Swap grids
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
    
    generation++;
    statsEl.innerText = `Generation: ${generation}`;
}

function draw() {
    if (!grid) return;
    
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = new Uint32Array(imgData.data.buffer);
    
    let i = 0;
    const len = grid.length;
    // Direct copy with color lookup
    while (i < len) {
        data[i] = colors[grid[i]];
        i++;
    }
    
    ctx.putImageData(imgData, 0, 0);
}

function loop() {
    if (isPaused) return;
    update();
    draw();
    animationId = requestAnimationFrame(loop);
}

// Start
init();
