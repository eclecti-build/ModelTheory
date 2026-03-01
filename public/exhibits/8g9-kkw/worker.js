// Web Worker for Echo Chambers simulation

const AGENT_COUNT = 800;
const GRID_SIZE = 50;
const MAX_SPEED = 2;
const MAX_FORCE = 0.05;

let width = 800;
let height = 600;
let agents = [];
let params = {
    attraction: 1.0,
    influence: 0.05,
    noise: 0.01
};
let intervalId = null;

function initAgents() {
    agents = [];
    for (let i = 0; i < AGENT_COUNT; i++) {
        agents.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            hue: Math.random() * 360,
            id: i
        });
    }
}

function getGrid() {
    const grid = {};
    for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const gx = Math.floor(a.x / GRID_SIZE);
        const gy = Math.floor(a.y / GRID_SIZE);
        const key = `${gx},${gy}`;
        if (!grid[key]) grid[key] = [];
        grid[key].push(i);
    }
    return grid;
}

function update() {
    const grid = getGrid();
    const cols = Math.ceil(width / GRID_SIZE);
    const rows = Math.ceil(height / GRID_SIZE);

    for (let i = 0; i < agents.length; i++) {
        let a = agents[i];
        
        let fx = 0, fy = 0; // Force accumulator
        let hueChange = 0;
        let neighborCount = 0;

        // Check 3x3 grid cells around agent, handling wrapping
        const gx = Math.floor(a.x / GRID_SIZE);
        const gy = Math.floor(a.y / GRID_SIZE);

        for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
                // Wrap grid coordinates
                let nx = (gx + ox + cols) % cols;
                let ny = (gy + oy + rows) % rows;
                const key = `${nx},${ny}`;
                
                if (grid[key]) {
                    for (let j of grid[key]) {
                        if (i === j) continue;
                        let b = agents[j];

                        // Calculate distance with wrapping
                        let dx = b.x - a.x;
                        let dy = b.y - a.y;

                        if (dx > width / 2) dx -= width;
                        if (dx < -width / 2) dx += width;
                        if (dy > height / 2) dy -= height;
                        if (dy < -height / 2) dy += height;

                        const dSq = dx * dx + dy * dy;
                        if (dSq > 0 && dSq < GRID_SIZE * GRID_SIZE) {
                            const dist = Math.sqrt(dSq);
                            
                            // 1. Separation (avoid crowding)
                            if (dist < 15) {
                                fx -= (dx / dist) * 0.5;
                                fy -= (dy / dist) * 0.5;
                            }

                            // 2. Homophily (Attraction/Repulsion based on Hue)
                            let hueDiff = Math.abs(a.hue - b.hue);
                            if (hueDiff > 180) hueDiff = 360 - hueDiff;
                            
                            // Similarity: 1.0 (same) to -1.0 (opposite)
                            // Map 0..180 diff to 1..-1
                            let similarity = 1 - (hueDiff / 90); // 0 diff -> 1, 90 diff -> 0, 180 diff -> -1
                            
                            // Attraction force
                            if (dist > 20) { // Only attract if not too close
                                fx += (dx / dist) * similarity * params.attraction * 0.05;
                                fy += (dy / dist) * similarity * params.attraction * 0.05;
                            }

                            // 3. Social Influence (Average Hue)
                            if (similarity > 0) { // Only influenced by somewhat similar agents
                                let influenceDir = b.hue - a.hue;
                                if (influenceDir > 180) influenceDir -= 360;
                                if (influenceDir < -180) influenceDir += 360;
                                hueChange += influenceDir * params.influence * (1 - (dist/GRID_SIZE));
                            }
                            
                            neighborCount++;
                        }
                    }
                }
            }
        }

        // Apply forces
        a.vx += fx;
        a.vy += fy;

        // Apply hue change
        if (neighborCount > 0) {
            a.hue += hueChange / neighborCount;
        }
        
        // Random Noise
        a.hue += (Math.random() - 0.5) * params.noise * 10;
        
        // Normalize Hue
        if (a.hue < 0) a.hue += 360;
        if (a.hue >= 360) a.hue -= 360;

        // Limit Speed
        const speed = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
        if (speed > MAX_SPEED) {
            a.vx = (a.vx / speed) * MAX_SPEED;
            a.vy = (a.vy / speed) * MAX_SPEED;
        }

        // Update Position
        a.x += a.vx;
        a.y += a.vy;

        // Wrap Position
        if (a.x < 0) a.x += width;
        if (a.x >= width) a.x -= width;
        if (a.y < 0) a.y += height;
        if (a.y >= height) a.y -= height;
    }

    // Identify clusters (simplified: grid-based density/hue average)
    // Actually, let's just send back agents for now to keep it fast
    // We can compute clusters if needed, but visualizing thousands of agents is cooler

    postMessage({
        type: 'render',
        agents: agents,
        clusters: []
    });
}

onmessage = function(e) {
    if (e.data.type === 'start') {
        params = e.data.params;
        if (agents.length === 0) initAgents();
        if (intervalId) clearInterval(intervalId);
        intervalId = setInterval(update, 1000 / 60);
    } else if (e.data.type === 'resize') {
        width = e.data.width;
        height = e.data.height;
    } else if (e.data.type === 'params') {
        params = Object.assign(params, e.data.params);
    } else if (e.data.type === 'reset') {
        initAgents();
    }
};
