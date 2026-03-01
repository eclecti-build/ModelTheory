// Constants
const CELL_SIZE = 40;
const NODE_RADIUS = 6;
const SIGNAL_SPEED = 0.02; // Slower for better visuals
const MAX_NODES = 50;

// State
let nodes = [];
let signals = [];
let mode = 'OBSERVE'; // OBSERVE, EDIT
let canvas, ctx;
let width, height;
let activeCount = 0;
let signalLoad = 0;

// Node Types
const TYPES = {
    SOURCE: { color: '#00ff41', label: 'SRC' }, // Generates pulses
    RELAY: { color: '#008f11', label: 'RLY' },  // Pass-through
    SPLIT: { color: '#ffff00', label: 'SPL' },  // 1->Many
    MERGE: { color: '#ff00ff', label: 'MRG' },  // Many->1
    GATE: { color: '#00ffff', label: 'GAT' },   // Logic
    SINK: { color: '#ff0000', label: 'SNK' }    // Absorbs
};

function init() {
    canvas = document.getElementById('grid');
    ctx = canvas.getContext('2d');
    
    resize();
    window.addEventListener('resize', resize);
    
    // UI Bindings
    document.getElementById('reset').addEventListener('click', () => {
        log('SYSTEM RESET INITIATED...');
        generateGraph();
    });
    
    document.getElementById('mode').addEventListener('click', (e) => {
        mode = mode === 'OBSERVE' ? 'EDIT' : 'OBSERVE';
        e.target.innerText = `MODE: ${mode}`;
        log(`SWITCHED TO ${mode} MODE`);
    });

    canvas.addEventListener('click', handleClick);
    
    generateGraph();
    requestAnimationFrame(loop);
    log('SYSTEM ONLINE. AWAITING INPUT.');
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function generateGraph() {
    nodes = [];
    signals = [];
    
    const cols = Math.floor(width / CELL_SIZE);
    const rows = Math.floor(height / CELL_SIZE);
    
    // Create nodes
    const nodeCount = Math.floor((width * height) / 20000); // Density based
    
    for (let i = 0; i < nodeCount; i++) {
        const cx = Math.floor(Math.random() * (cols - 4)) + 2;
        const cy = Math.floor(Math.random() * (rows - 4)) + 2;
        
        // Avoid overlap
        if (nodes.some(n => n.cx === cx && n.cy === cy)) continue;
        
        // Pick type
        let type = 'RELAY';
        const r = Math.random();
        if (r < 0.1) type = 'SOURCE';
        else if (r < 0.2) type = 'SINK';
        else if (r < 0.4) type = 'SPLIT';
        else if (r < 0.5) type = 'GATE';
        
        nodes.push({
            id: i,
            cx, cy,
            x: cx * CELL_SIZE,
            y: cy * CELL_SIZE,
            type,
            connections: [],
            energy: 0
        });
    }
    
    // Connect nodes
    nodes.forEach((node, i) => {
        if (node.type === 'SINK') return;
        
        // Find neighbors
        const neighbors = nodes
            .map((n, idx) => ({ ...n, idx, dist: Math.hypot(n.x - node.x, n.y - node.y) }))
            .filter(n => n.idx !== i && n.dist < 300)
            .sort((a, b) => a.dist - b.dist);
            
        const limit = node.type === 'SPLIT' ? 3 : 1;
        
        for (let j = 0; j < Math.min(limit, neighbors.length); j++) {
            node.connections.push(neighbors[j].idx);
        }
    });
}

function handleClick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const clickedNode = nodes.find(n => Math.hypot(n.x - x, n.y - y) < 20);
    
    if (clickedNode) {
        if (mode === 'EDIT') {
            const keys = Object.keys(TYPES);
            let idx = keys.indexOf(clickedNode.type);
            idx = (idx + 1) % keys.length;
            clickedNode.type = keys[idx];
            clickedNode.energy = 1.0;
            log(`NODE ${clickedNode.id} TYPE SET TO ${clickedNode.type}`);
        } else {
            // Manual trigger
            clickedNode.energy = 1.0;
            emit(clickedNode);
            log(`MANUAL TRIGGER ON NODE ${clickedNode.id}`);
        }
    }
}

function emit(node) {
    if (node.connections.length === 0) return;
    
    node.connections.forEach(targetIdx => {
        signals.push({
            from: node.id,
            to: targetIdx,
            progress: 0,
            type: 'DATA'
        });
    });
}

function update() {
    // 1. Source generation
    nodes.forEach(node => {
        if (node.type === 'SOURCE') {
            if (Math.random() < 0.03) {
                emit(node);
                node.energy = 1.0;
            }
        }
        node.energy *= 0.95;
    });
    
    // 2. Move signals
    for (let i = signals.length - 1; i >= 0; i--) {
        const sig = signals[i];
        sig.progress += SIGNAL_SPEED;
        
        if (sig.progress >= 1.0) {
            const target = nodes[sig.to];
            target.energy = 1.0;
            
            // Logic
            if (target.type !== 'SINK') {
                // Determine if we re-emit
                let shouldEmit = true;
                if (target.type === 'GATE' && Math.random() > 0.5) shouldEmit = false;
                
                if (shouldEmit) {
                   emit(target);
                }
            }
            
            signals.splice(i, 1);
        }
    }
    
    // 3. Stats
    activeCount = signals.length;
    signalLoad = Math.min(100, Math.floor((signals.length / 50) * 100));
    
    document.getElementById('active-count').innerText = activeCount;
    document.getElementById('signal-load').innerText = signalLoad + '%';
}

function draw() {
    // Fade trail
    ctx.fillStyle = 'rgba(10, 10, 10, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    // Grid lines (subtle)
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x += CELL_SIZE) {
        ctx.moveTo(x, 0); ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += CELL_SIZE) {
        ctx.moveTo(0, y); ctx.lineTo(width, y);
    }
    ctx.stroke();
    
    // Connections
    nodes.forEach(node => {
        node.connections.forEach(targetIdx => {
            const target = nodes[targetIdx];
            if (!target) return;
            
            const grad = ctx.createLinearGradient(node.x, node.y, target.x, target.y);
            grad.addColorStop(0, '#222');
            grad.addColorStop(1, '#111');
            
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(target.x, target.y);
            ctx.stroke();
        });
    });
    
    // Signals
    signals.forEach(sig => {
        const from = nodes[sig.from];
        const to = nodes[sig.to];
        if (!from || !to) return;
        
        const x = from.x + (to.x - from.x) * sig.progress;
        const y = from.y + (to.y - from.y) * sig.progress;
        
        ctx.fillStyle = '#fff';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00ff41';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    });
    
    // Nodes
    nodes.forEach(node => {
        const conf = TYPES[node.type];
        const color = conf.color;
        
        // Glow if energy high
        if (node.energy > 0.1) {
            ctx.shadowBlur = node.energy * 20;
            ctx.shadowColor = color;
        }
        
        ctx.strokeStyle = color;
        ctx.fillStyle = '#000';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        if (node.type === 'SOURCE') ctx.rect(node.x - 6, node.y - 6, 12, 12);
        else if (node.type === 'SINK') ctx.arc(node.x, node.y, 6, 0, Math.PI * 2);
        else if (node.type === 'SPLIT') {
            ctx.moveTo(node.x, node.y - 6);
            ctx.lineTo(node.x + 6, node.y + 6);
            ctx.lineTo(node.x - 6, node.y + 6);
            ctx.closePath();
        } else {
            ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
        }
        
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
    });
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

function log(msg) {
    const el = document.getElementById('log');
    if (!el) return;
    const line = document.createElement('div');
    line.innerText = `> ${msg}`;
    el.prepend(line);
    if (el.children.length > 20) el.removeChild(el.lastChild);
}

// Boot
init();
