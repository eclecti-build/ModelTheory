const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let scale;
let trailMap;
let agents = [];
let imgData;

const NUM_AGENTS = 25000;
const SENSOR_ANGLE = 45 * (Math.PI / 180);
const SENSOR_DIST = 9;
const TURN_SPEED = 20 * (Math.PI / 180);
const MOVE_SPEED = 1.5;
const DECAY = 0.92;

function resize() {
    const clientWidth = window.innerWidth;
    const clientHeight = window.innerHeight;
    
    // Limit internal resolution for performance while allowing visual scaling
    const maxRes = 800;
    scale = Math.min(1, maxRes / clientWidth);
    
    width = Math.floor(clientWidth * scale);
    height = Math.floor(clientHeight * scale);
    
    canvas.width = width;
    canvas.height = height;
    
    trailMap = new Float32Array(width * height);
    imgData = ctx.createImageData(width, height);
    
    // Initialize agents in a circle
    agents = [];
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.25;
    
    for (let i = 0; i < NUM_AGENTS; i++) {
        const r = radius * Math.sqrt(Math.random());
        const theta = Math.random() * 2 * Math.PI;
        agents.push({
            x: cx + r * Math.cos(theta),
            y: cy + r * Math.sin(theta),
            angle: Math.random() * Math.PI * 2
        });
    }
}

window.addEventListener('resize', resize);
resize();

function sense(agent, sensorAngleOffset) {
    const angle = agent.angle + sensorAngleOffset;
    const sx = Math.floor(agent.x + Math.cos(angle) * SENSOR_DIST);
    const sy = Math.floor(agent.y + Math.sin(angle) * SENSOR_DIST);
    
    if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        return trailMap[sy * width + sx];
    }
    return 0;
}

function updateAgents() {
    for (let i = 0; i < agents.length; i++) {
        const agent = agents[i];
        
        const weightForward = sense(agent, 0);
        const weightLeft = sense(agent, -SENSOR_ANGLE);
        const weightRight = sense(agent, SENSOR_ANGLE);
        
        const randomSteer = (Math.random() - 0.5) * 0.1;
        
        if (weightForward > weightLeft && weightForward > weightRight) {
            agent.angle += randomSteer;
        } else if (weightForward < weightLeft && weightForward < weightRight) {
            agent.angle += (Math.random() > 0.5 ? TURN_SPEED : -TURN_SPEED) + randomSteer;
        } else if (weightLeft > weightRight) {
            agent.angle -= TURN_SPEED + randomSteer;
        } else if (weightRight > weightLeft) {
            agent.angle += TURN_SPEED + randomSteer;
        }
        
        agent.x += Math.cos(agent.angle) * MOVE_SPEED;
        agent.y += Math.sin(agent.angle) * MOVE_SPEED;
        
        // Wrap around edges
        if (agent.x < 0) agent.x += width;
        if (agent.x >= width) agent.x -= width;
        if (agent.y < 0) agent.y += height;
        if (agent.y >= height) agent.y -= height;
        
        const ix = Math.floor(agent.x);
        const iy = Math.floor(agent.y);
        if (ix >= 0 && ix < width && iy >= 0 && iy < height) {
            trailMap[iy * width + ix] = Math.min(1.0, trailMap[iy * width + ix] + 0.5);
        }
    }
}

function diffuseAndDecay() {
    const nextTrail = new Float32Array(width * height);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = y * width + x;
            
            // 3x3 box blur
            const sum = trailMap[i] +
                        trailMap[i - 1] + trailMap[i + 1] +
                        trailMap[i - width] + trailMap[i + width] +
                        trailMap[i - width - 1] + trailMap[i - width + 1] +
                        trailMap[i + width - 1] + trailMap[i + width + 1];
            
            let blurred = sum / 9;
            blurred *= DECAY;
            nextTrail[i] = blurred;
            
            const colorVal = Math.floor(blurred * 255);
            const dataIdx = i * 4;
            
            // Bioluminescent colors mapping
            imgData.data[dataIdx] = Math.floor(colorVal * 0.15);    // R
            imgData.data[dataIdx + 1] = Math.floor(colorVal * 0.5); // G
            imgData.data[dataIdx + 2] = Math.floor(colorVal * 0.9); // B
            imgData.data[dataIdx + 3] = 255;                        // A
        }
    }
    trailMap = nextTrail;
}

function addFood(clientX, clientY) {
    const x = Math.floor(clientX * scale);
    const y = Math.floor(clientY * scale);
    const radius = 15;
    
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx*dx + dy*dy <= radius*radius) {
                const px = x + dx;
                const py = y + dy;
                if (px >= 0 && px < width && py >= 0 && py < height) {
                    trailMap[py * width + px] = 5.0; // Strong signal attracts agents
                }
            }
        }
    }
}

let isPainting = false;
canvas.addEventListener('mousedown', (e) => {
    isPainting = true;
    addFood(e.clientX, e.clientY);
});
canvas.addEventListener('mouseup', () => isPainting = false);
canvas.addEventListener('mousemove', (e) => {
    if (isPainting) addFood(e.clientX, e.clientY);
});
canvas.addEventListener('touchstart', (e) => {
    const touch = e.touches[0];
    addFood(touch.clientX, touch.clientY);
});

function animate() {
    updateAgents();
    diffuseAndDecay();
    ctx.putImageData(imgData, 0, 0);
    requestAnimationFrame(animate);
}

animate();
