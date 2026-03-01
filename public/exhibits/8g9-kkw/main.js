// Main JS file for Echo Chambers exhibit

let canvas = document.getElementById('simulationCanvas');
let ctx = canvas.getContext('2d');
let worker = new Worker('worker.js');
let agentCountSpan = document.getElementById('agentCount');
let clusterCountSpan = document.getElementById('clusterCount');
let attractionSlider = document.getElementById('attractionSlider');
let influenceSlider = document.getElementById('influenceSlider');
let noiseSlider = document.getElementById('noiseSlider');
let resetBtn = document.getElementById('resetBtn');

let agents = [];
let params = {
    attraction: 1.0,
    influence: 0.05,
    noise: 0.01
};

// Handle resize
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    worker.postMessage({ type: 'resize', width: canvas.width, height: canvas.height });
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas(); // Initial resize

// Handle controls
attractionSlider.addEventListener('input', (e) => {
    params.attraction = parseFloat(e.target.value);
    worker.postMessage({ type: 'params', params });
});

influenceSlider.addEventListener('input', (e) => {
    params.influence = parseFloat(e.target.value);
    worker.postMessage({ type: 'params', params });
});

noiseSlider.addEventListener('input', (e) => {
    params.noise = parseFloat(e.target.value);
    worker.postMessage({ type: 'params', params });
});

resetBtn.addEventListener('click', () => {
    worker.postMessage({ type: 'reset' });
});

// Worker messages
worker.onmessage = function(e) {
    if (e.data.type === 'render') {
        render(e.data.agents, e.data.clusters);
        agentCountSpan.textContent = e.data.agents.length;
        clusterCountSpan.textContent = e.data.clusters.length;
    }
};

// Start simulation
worker.postMessage({ type: 'start', params });

// Render function
function render(agents, clusters) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw agents
    agents.forEach(agent => {
        ctx.fillStyle = `hsl(${agent.hue}, 70%, 50%)`;
        ctx.beginPath();
        ctx.arc(agent.x, agent.y, 3, 0, Math.PI * 2);
        ctx.fill();
    });

    // Draw cluster centers (optional, maybe faint circles)
    clusters.forEach(cluster => {
        ctx.strokeStyle = `hsl(${cluster.hue}, 50%, 50%)`;
        ctx.beginPath();
        ctx.arc(cluster.x, cluster.y, cluster.radius, 0, Math.PI * 2);
        ctx.stroke();
    });
}
