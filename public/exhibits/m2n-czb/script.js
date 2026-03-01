const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d', { alpha: false });
const ui = document.getElementById('ui');
const btnReset = document.getElementById('btn-reset');
const btnPause = document.getElementById('btn-pause');

const config = {
    cellSize: 12,
    cols: 0,
    rows: 0,
    voidColor: '#0a0b10',
    colors: {
        gear: ['#4a4a4a', '#5a5a5a', '#6a6a6a'],
        activeGear: ['#e67e22', '#d35400', '#f39c12'],
        spore: ['#2ecc71', '#27ae60', '#1abc9c'],
        rust: ['#8e44ad', '#9b59b6', '#c0392b']
    }
};

const TYPE = {
    VOID: 0,
    GEAR: 1,
    SPORE: 2,
    RUST: 3
};

let width, height;
let numCells;
let types, nextTypes;
let energies, nextEnergies;
let rotations;
let variants;

let isPaused = false;
let mouseX = 0, mouseY = 0, isMouseDown = false, isShiftDown = false;
let lastTime = 0;

function init() {
    window.addEventListener('resize', resize);
    
    canvas.addEventListener('mousedown', e => {
        isMouseDown = true;
        isShiftDown = e.shiftKey;
        handleInteraction(e);
    });
    
    window.addEventListener('mouseup', () => isMouseDown = false);
    
    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouseX = e.clientX - rect.left;
        mouseY = e.clientY - rect.top;
        if (isMouseDown) handleInteraction(e);
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Shift') isShiftDown = true;
    });
    document.addEventListener('keyup', e => {
        if (e.key === 'Shift') isShiftDown = false;
    });

    btnReset.addEventListener('click', () => reset(true));
    btnPause.addEventListener('click', () => {
        isPaused = !isPaused;
        btnPause.textContent = isPaused ? 'Resume' : 'Pause';
    });

    resize();
    requestAnimationFrame(loop);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    config.cols = Math.ceil(width / config.cellSize);
    config.rows = Math.ceil(height / config.cellSize);
    numCells = config.cols * config.rows;
    
    reset(true);
}

function reset(seedCenter = false) {
    types = new Uint8Array(numCells);
    nextTypes = new Uint8Array(numCells);
    energies = new Float32Array(numCells);
    nextEnergies = new Float32Array(numCells);
    rotations = new Float32Array(numCells);
    variants = new Uint8Array(numCells);

    for(let i=0; i<numCells; i++) {
        variants[i] = Math.floor(Math.random() * 3);
        rotations[i] = Math.random() * Math.PI * 2;
    }

    if (seedCenter) {
        const cx = Math.floor(config.cols / 2);
        const cy = Math.floor(config.rows / 2);
        for(let dy=-3; dy<=3; dy++) {
            for(let dx=-3; dx<=3; dx++) {
                if (dx*dx + dy*dy <= 9) {
                    seed(cx + dx, cy + dy, TYPE.GEAR, 100);
                }
            }
        }
    }
}

function getIndex(x, y) {
    if (x < 0 || x >= config.cols || y < 0 || y >= config.rows) return -1;
    return y * config.cols + x;
}

function seed(x, y, type, energy = 0) {
    const idx = getIndex(x, y);
    if (idx !== -1) {
        types[idx] = type;
        energies[idx] = energy;
        nextTypes[idx] = type;
        nextEnergies[idx] = energy;
    }
}

function handleInteraction(e) {
    const cx = Math.floor(mouseX / config.cellSize);
    const cy = Math.floor(mouseY / config.cellSize);
    
    const r = 2; 
    for(let dy=-r; dy<=r; dy++) {
        for(let dx=-r; dx<=r; dx++) {
            if (dx*dx + dy*dy <= r*r) {
                if (isShiftDown) {
                    seed(cx + dx, cy + dy, TYPE.VOID);
                } else {
                    seed(cx + dx, cy + dy, TYPE.GEAR, 100);
                }
            }
        }
    }
}

function getNeighbors(x, y) {
    const idxs = [];
    const dirs = [[0,1], [0,-1], [1,0], [-1,0]];
    for(let d of dirs) {
        const nx = x + d[0];
        const ny = y + d[1];
        const idx = getIndex(nx, ny);
        if (idx !== -1) idxs.push(idx);
    }
    return idxs;
}

function update() {
    // Reset next state buffers to current state
    nextTypes.set(types);
    nextEnergies.set(energies);

    for (let y = 0; y < config.rows; y++) {
        for (let x = 0; x < config.cols; x++) {
            const i = y * config.cols + x;
            const type = types[i];
            
            if (type === TYPE.VOID) continue;

            const neighbors = getNeighbors(x, y);
            
            if (type === TYPE.GEAR) {
                // 1. Decay energy
                if (energies[i] > 0) {
                    nextEnergies[i] -= 0.5;
                    if (nextEnergies[i] < 0) nextEnergies[i] = 0;
                    
                    rotations[i] += 0.02 + (energies[i] / 400);
                }

                // 2. Absorb energy from active neighbors
                let maxNeighborEnergy = 0;
                let activeNeighbors = 0;
                let rustNeighbors = 0;

                for(let ni of neighbors) {
                    const nt = types[ni];
                    if (nt === TYPE.GEAR) {
                        if (energies[ni] > 0) {
                            activeNeighbors++;
                            maxNeighborEnergy = Math.max(maxNeighborEnergy, energies[ni]);
                        }
                    } else if (nt === TYPE.RUST) {
                        rustNeighbors++;
                    }
                }

                if (maxNeighborEnergy > energies[i] + 2) {
                    nextEnergies[i] += (maxNeighborEnergy - energies[i]) * 0.1;
                }

                // 3. Spontaneous Rust
                if (energies[i] < 1 && Math.random() < 0.00005) {
                    nextTypes[i] = TYPE.RUST;
                    nextEnergies[i] = 50;
                }

                // 4. Rust Infection
                if (rustNeighbors > 0 && Math.random() < 0.03 * rustNeighbors) {
                    nextTypes[i] = TYPE.RUST;
                    nextEnergies[i] = 50;
                }
                
                // 5. Growth into Void
                if (energies[i] > 80 && Math.random() < 0.02) {
                     const targetIdx = neighbors[Math.floor(Math.random() * neighbors.length)];
                     // Only grow into void
                     if (types[targetIdx] === TYPE.VOID) {
                         nextTypes[targetIdx] = TYPE.GEAR;
                         nextEnergies[targetIdx] = energies[i] * 0.6;
                         nextEnergies[i] -= 15;
                     }
                }

            } else if (type === TYPE.RUST) {
                nextEnergies[i] -= 0.3;
                rotations[i] += (Math.random() - 0.5) * 0.1;

                if (nextEnergies[i] <= 0) {
                    nextTypes[i] = TYPE.VOID;
                }
            }
        }
    }

    const tempTypes = types;
    types = nextTypes;
    nextTypes = tempTypes;

    const tempEnergies = energies;
    energies = nextEnergies;
    nextEnergies = tempEnergies;
}

function draw() {
    ctx.fillStyle = config.voidColor;
    ctx.fillRect(0, 0, width, height);

    const cs = config.cellSize;
    const halfCs = cs / 2;
    const padding = 2;

    for (let y = 0; y < config.rows; y++) {
        for (let x = 0; x < config.cols; x++) {
            const i = y * config.cols + x;
            const type = types[i];
            
            if (type === TYPE.VOID) continue;
            
            const px = x * cs;
            const py = y * cs;
            
            ctx.save();
            ctx.translate(px + halfCs, py + halfCs);
            ctx.rotate(rotations[i]);

            if (type === TYPE.GEAR) {
                const en = energies[i];
                const variant = variants[i];
                
                if (en > 5) {
                    ctx.fillStyle = config.colors.activeGear[variant];
                } else {
                    ctx.fillStyle = config.colors.gear[variant];
                }
                
                // Gear shape
                ctx.fillRect(-halfCs + padding, -halfCs + padding, cs - padding*2, cs - padding*2);
                
                // Cross detail
                ctx.fillStyle = config.voidColor;
                ctx.fillRect(-1, -halfCs, 2, cs);
                ctx.fillRect(-halfCs, -1, cs, 2);
                
                // Center hub
                if (en > 5) ctx.fillStyle = config.colors.activeGear[variant];
                else ctx.fillStyle = config.colors.gear[variant];
                ctx.fillRect(-2, -2, 4, 4);

            } else if (type === TYPE.RUST) {
                ctx.fillStyle = config.colors.rust[variants[i]];
                const size = cs - padding;
                ctx.fillRect(-size/2, -size/2, size, size);
            }
            
            ctx.restore();
        }
    }

    // Cursor
    if (mouseX > 0 && mouseY > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(mouseX - 10, mouseY - 10, 20, 20);
    }
}

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = timestamp - lastTime;

    if (!isPaused) {
        update();
    }
    
    draw();
    
    lastTime = timestamp;
    requestAnimationFrame(loop);
}

init();
