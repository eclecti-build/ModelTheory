const world = document.getElementById('world');

let rotX = -20;
let rotY = 30;
let isDragging = false;
let prevX = 0;
let prevY = 0;

// Handle rotation
document.addEventListener('mousedown', startDrag);
document.addEventListener('mousemove', drag);
document.addEventListener('mouseup', endDrag);
document.addEventListener('touchstart', (e) => startDrag(e.touches[0]), {passive: false});
document.addEventListener('touchmove', (e) => {
    drag(e.touches[0]);
}, {passive: false});
document.addEventListener('touchend', endDrag);

let dragStartRotX = 0;
let dragStartRotY = 0;

function startDrag(e) {
    isDragging = true;
    prevX = e.clientX;
    prevY = e.clientY;
    dragStartRotX = rotX;
    dragStartRotY = rotY;
}

function drag(e) {
    if (!isDragging) return;
    
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    
    rotY += dx * 0.5;
    rotX -= dy * 0.5;
    
    // Clamp X rotation
    rotX = Math.max(-85, Math.min(85, rotX));
    
    prevX = e.clientX;
    prevY = e.clientY;
    
    updateWorldTransform();
}

function endDrag() {
    isDragging = false;
}

function updateWorldTransform() {
    world.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
}

// Generate the loom
const maxDepth = 4;
const nodes = [];

function createNode(depth, parentElement, x, y, z, size) {
    const el = document.createElement('div');
    el.className = 'node';
    
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.left = `calc(50% - ${size/2}px)`;
    el.style.top = `calc(50% - ${size/2}px)`;
    
    el.style.transform = `translate3d(${x}px, ${y}px, ${z}px)`;
    parentElement.appendChild(el);
    
    const nodeObj = { el, depth, x, y, z, size, baseScale: 1.0 };
    nodes.push(nodeObj);
    
    if (depth < maxDepth) {
        const d = depth + 1;
        const newSize = size * 0.6;
        const o = size * 0.45;

        createNode(d, el, o, 0, 0, newSize);
        createNode(d, el, -o, 0, 0, newSize);
        createNode(d, el, 0, o, 0, newSize);
        createNode(d, el, 0, -o, 0, newSize);
        createNode(d, el, 0, 0, o, newSize);
        createNode(d, el, 0, 0, -o, newSize);
    }
}

const baseSize = Math.min(window.innerWidth, window.innerHeight) * 0.25;
createNode(1, world, 0, 0, 0, baseSize);
updateWorldTransform();

// Interaction
let waveCenter = null;
let waveTime = 0;

document.addEventListener('click', (e) => {
    // Prevent click if we dragged
    if (Math.abs(rotX - dragStartRotX) > 3 || Math.abs(rotY - dragStartRotY) > 3) return;
    
    waveCenter = { x: e.clientX, y: e.clientY };
    waveTime = performance.now();
});

// Animation Loop
function animate(time) {
    const t = time * 0.001;
    
    if (!isDragging) {
        rotY += Math.sin(t * 0.5) * 0.15;
        rotX += Math.cos(t * 0.3) * 0.1;
        rotX = Math.max(-85, Math.min(85, rotX));
        updateWorldTransform();
    }
    
    const breathe = 1 + Math.sin(t * 1.5) * 0.03;
    world.style.scale = breathe;

    let timeSinceWave = (time - waveTime) * 0.001;
    
    nodes.forEach(n => {
        // Continuous subtle rotation for all nodes
        const baseRotZ = Math.sin(t + n.depth) * 15;
        const baseRotX = Math.cos(t * 0.8 + n.depth) * 15;
        
        let scale = 1;
        let active = false;
        
        // Wave logic
        if (waveCenter && timeSinceWave < 3.0) {
            // Pseudo-distance based on depth (outer nodes react later)
            const waveFront = timeSinceWave * 4.0; 
            const dist = n.depth;
            
            // If the wave front is passing through this depth
            if (Math.abs(waveFront - dist) < 1.0) {
                const intensity = 1.0 - Math.abs(waveFront - dist);
                scale = 1 + intensity * 0.3;
                active = true;
            }
        }
        
        if (active) {
            n.el.classList.add('active');
        } else {
            n.el.classList.remove('active');
        }
        
        n.el.style.transform = `translate3d(${n.x}px, ${n.y}px, ${n.z}px) rotateZ(${baseRotZ}deg) rotateX(${baseRotX}deg) scale(${scale})`;
    });
    
    requestAnimationFrame(animate);
}

requestAnimationFrame(animate);