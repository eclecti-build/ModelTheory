/**
 * Emergent Cities
 * A procedural city generator.
 * 
 * Rules:
 * 1. Nodes (intersections) are placed on the canvas.
 * 2. Edges (roads) connect nodes.
 * 3. New nodes grow from existing nodes, extending the road network.
 * 4. Buildings sprout along roads where space permits.
 */

const CONFIG = {
    maxNodes: 1000,
    maxBuildings: 3000,
    growthSpeed: 1, // Frames per growth attempt
    colors: {
        bg: '#050510',
        road: '#3a3a4e',
        building: ['#1a1a2e', '#2a2a3e', '#3a3a4e', '#4a4a5e'],
        highlight: '#e8e8ed',
        text: '#7a7a8e'
    }
};

class City {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.nodes = [];
        this.edges = [];
        this.buildings = [];
        this.frame = 0;
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        // Initial seed
        this.addNode(this.width / 2, this.height / 2);
        
        // Interaction
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            this.seedDistrict(x, y);
        });

        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    seedDistrict(x, y) {
        const center = this.addNode(x, y);
        if (!center) return;
        
        // Spawn radial roads
        const branches = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < branches; i++) {
            const angle = (i / branches) * Math.PI * 2 + (Math.random() * 0.5 - 0.25);
            const dist = 40 + Math.random() * 60;
            const nx = x + Math.cos(angle) * dist;
            const ny = y + Math.sin(angle) * dist;
            this.addNode(nx, ny, center);
        }
    }

    addNode(x, y, parent = null) {
        // Bounds check
        if (x < 10 || x > this.width - 10 || y < 10 || y > this.height - 10) return null;

        // Proximity check - don't place too close to existing nodes
        for (const n of this.nodes) {
            const dx = n.x - x;
            const dy = n.y - y;
            if (dx * dx + dy * dy < 900) return null; // 30px min distance
        }

        const node = { x, y, connections: 0 };
        this.nodes.push(node);

        if (parent) {
            this.edges.push({ start: parent, end: node });
            parent.connections++;
            node.connections++;
            
            // Try to spawn buildings along this new road
            this.spawnBuildings(parent, node);
        }

        return node;
    }

    spawnBuildings(n1, n2) {
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        const steps = Math.floor(dist / 15); // Building density

        for (let i = 1; i < steps; i++) {
            if (Math.random() < 0.3) continue; // Gaps

            const t = i / steps;
            const bx = n1.x + dx * t;
            const by = n1.y + dy * t;

            // Offset perpendicular to road
            const perpX = -dy / dist;
            const perpY = dx / dist;
            const offset = 10 + Math.random() * 15;
            const side = Math.random() > 0.5 ? 1 : -1;

            const finalX = bx + perpX * offset * side;
            const finalY = by + perpY * offset * side;

            // Check if building overlaps too much with others
            let clear = true;
            for(const b of this.buildings) {
                const bdx = b.x - finalX;
                const bdy = b.y - finalY;
                if (bdx*bdx + bdy*bdy < 100) { clear = false; break; }
            }

            if (clear) {
                this.buildings.push({
                    x: finalX,
                    y: finalY,
                    w: 8 + Math.random() * 8,
                    h: 8 + Math.random() * 8,
                    color: CONFIG.colors.building[Math.floor(Math.random() * CONFIG.colors.building.length)]
                });
            }
        }
    }

    grow() {
        if (this.nodes.length >= CONFIG.maxNodes) return;

        // Pick a random node to grow from
        // Prefer nodes with fewer connections (ends of roads)
        const candidates = this.nodes.filter(n => n.connections < 4);
        if (candidates.length === 0) return;

        const source = candidates[Math.floor(Math.random() * candidates.length)];
        
        // Random direction, but biased towards grid-like or existing flow?
        // Let's just do random angle mutation
        const angle = Math.random() * Math.PI * 2;
        const dist = 30 + Math.random() * 50;
        
        const tx = source.x + Math.cos(angle) * dist;
        const ty = source.y + Math.sin(angle) * dist;

        // Try to connect to nearby existing node instead of creating new one (close loops)
        let connectedToExisting = false;
        for (const other of this.nodes) {
            if (other === source) continue;
            const d = Math.hypot(other.x - tx, other.y - ty);
            if (d < 20) {
                // Close loop if edge doesn't exist
                const edgeExists = this.edges.some(e => 
                    (e.start === source && e.end === other) || 
                    (e.start === other && e.end === source)
                );
                if (!edgeExists) {
                    this.edges.push({ start: source, end: other });
                    source.connections++;
                    other.connections++;
                    this.spawnBuildings(source, other);
                    connectedToExisting = true;
                }
                break;
            }
        }

        if (!connectedToExisting) {
            this.addNode(tx, ty, source);
        }
    }

    draw() {
        // Clear background
        this.ctx.fillStyle = CONFIG.colors.bg;
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Draw edges
        this.ctx.strokeStyle = CONFIG.colors.road;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        for (const edge of this.edges) {
            this.ctx.moveTo(edge.start.x, edge.start.y);
            this.ctx.lineTo(edge.end.x, edge.end.y);
        }
        this.ctx.stroke();

        // Draw buildings
        for (const b of this.buildings) {
            this.ctx.fillStyle = b.color;
            this.ctx.fillRect(b.x - b.w/2, b.y - b.h/2, b.w, b.h);
        }

        // Draw nodes (intersections)
        this.ctx.fillStyle = CONFIG.colors.road;
        for (const n of this.nodes) {
            this.ctx.beginPath();
            this.ctx.arc(n.x, n.y, 3, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Stats update
        document.getElementById('pop-count').innerText = this.buildings.length * 4; // Approx population
        document.getElementById('year-count').innerText = Math.floor(this.frame / 60) + 1;
    }

    loop() {
        this.grow();
        this.grow(); // Grow twice per frame for speed
        this.draw();
        this.frame++;
        requestAnimationFrame(this.loop);
    }
}

// Init
window.onload = () => {
    new City(document.getElementById('city-canvas'));
};
