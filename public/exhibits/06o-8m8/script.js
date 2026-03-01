import * as THREE from 'three';

// --- Configuration ---
const CONFIG = {
    fontSize: 24,
    fontFamily: 'monospace',
    textColor: '#ffffff',
    bgColor: '#050505',
    mouseRadius: 100,
    repulsionStrength: 2.5,
    returnStrength: 0.05,
    damping: 0.92,
    noiseStrength: 0.2,
    noiseSpeed: 0.002
};

// --- Text Content ---
const TEXTS = [
    "Language is a virus from outer space.",
    "The universe is made of stories, not atoms.",
    "We are drowning in information but starved for knowledge.",
    "Code is poetry written in light.",
    "The medium is the message.",
    "Data is the new oil.",
    "To err is human, to forgive divine.",
    "Reality is merely an illusion, albeit a very persistent one.",
    "The map is not the territory.",
    "All models are wrong, but some are useful.",
    "Generative art is the collaboration between human and machine.",
    "Order emerges from chaos.",
    "Pattern recognition is intelligence.",
    "The future is already here — it's just not very evenly distributed.",
    "Any sufficiently advanced technology is indistinguishable from magic."
];

// --- Setup Three.js ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.bgColor);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 400;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// --- Texture Atlas Generation ---
function createTextAtlas() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const size = 512;
    const cols = 16;
    const rows = 16;
    const charSize = size / cols;
    
    canvas.width = size;
    canvas.height = size;
    
    // Background transparent
    ctx.clearRect(0, 0, size, size);
    
    ctx.font = `bold ${charSize * 0.8}px ${CONFIG.fontFamily}`;
    ctx.fillStyle = CONFIG.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?\"'()- ";
    const charMap = {};
    
    for (let i = 0; i < chars.length; i++) {
        const char = chars[i];
        const x = (i % cols) * charSize;
        const y = Math.floor(i / cols) * charSize;
        
        ctx.fillText(char, x + charSize/2, y + charSize/2);
        
        // Store UV coordinates
        charMap[char] = {
            u: x / size,
            v: 1.0 - (y + charSize) / size, // Flip Y for WebGL
            u2: (x + charSize) / size,
            v2: 1.0 - y / size
        };
    }
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    
    return { texture, charMap, charSize };
}

const { texture: atlasTexture, charMap, charSize } = createTextAtlas();

// --- Particle System ---
const particles = [];
const particleGeometry = new THREE.BufferGeometry();
let particleMesh;

function initParticles() {
    // Clear old
    if (particleMesh) {
        scene.remove(particleMesh);
        particleGeometry.dispose();
    }
    particles.length = 0;
    
    // Layout text in grid
    let cursorX = -window.innerWidth / 2 + 50;
    let cursorY = window.innerHeight / 2 - 100;
    const lineHeight = 40;
    const charSpacing = 18;
    const maxWidth = window.innerWidth - 100;
    
    // Create particles from text
    const fullText = TEXTS.join("      ");
    
    for (let i = 0; i < fullText.length; i++) {
        const char = fullText[i];
        if (!charMap[char]) continue;
        
        if (cursorX > window.innerWidth / 2 - 50) {
            cursorX = -window.innerWidth / 2 + 50;
            cursorY -= lineHeight;
        }
        
        particles.push({
            x: cursorX,
            y: cursorY,
            z: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            targetX: cursorX,
            targetY: cursorY,
            targetZ: 0,
            char: char,
            uv: charMap[char],
            color: new THREE.Color(CONFIG.textColor),
            noiseOffset: Math.random() * 1000
        });
        
        cursorX += charSpacing;
    }
    
    // Create geometry attributes
    const positions = new Float32Array(particles.length * 3);
    const uvs = new Float32Array(particles.length * 2);
    const sizes = new Float32Array(particles.length);
    const colors = new Float32Array(particles.length * 3);
    
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        
        // Point sprites use center UV, shader handles offset
        // Wait, for THREE.Points, we usually pass texture and use gl_PointCoord in shader
        // But here we need specific UVs per point which is tricky with simple PointsMaterial
        // Better to use ShaderMaterial
        
        // We'll pass the top-left UV of the character in the atlas
        uvs[i * 2] = p.uv.u;
        uvs[i * 2 + 1] = p.uv.v; // bottom-left actually in my calc
        
        sizes[i] = CONFIG.fontSize;
        
        colors[i * 3] = p.color.r;
        colors[i * 3 + 1] = p.color.g;
        colors[i * 3 + 2] = p.color.b;
    }
    
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeometry.setAttribute('uvOffset', new THREE.BufferAttribute(uvs, 2)); // Custom attribute
    particleGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    
    // Custom Shader
    const material = new THREE.ShaderMaterial({
        uniforms: {
            tex: { value: atlasTexture },
            uTime: { value: 0 }
        },
        vertexShader: `
            attribute float size;
            attribute vec2 uvOffset;
            attribute vec3 color;
            varying vec2 vUvOffset;
            varying vec3 vColor;
            
            void main() {
                vUvOffset = uvOffset;
                vColor = color;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = size * (300.0 / -mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            uniform sampler2D tex;
            varying vec2 vUvOffset;
            varying vec3 vColor;
            
            void main() {
                // gl_PointCoord goes 0 to 1 across the point
                // Map this to the character's UV rect in atlas
                // Atlas is 16x16 chars, so each char is 1/16 wide/high
                // My UVs are 0..1 based
                
                // charSize in UV space = 1/16 = 0.0625
                float uvSize = 1.0 / 16.0;
                
                // vUvOffset is the bottom-left corner of the character in atlas
                // Wait, in my JS map calculation:
                // u: x/size, v: 1.0 - (y+charSize)/size
                
                vec2 uv = vUvOffset + vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * uvSize;
                
                vec4 texColor = texture2D(tex, uv);
                if (texColor.a < 0.3) discard;
                
                gl_FragColor = vec4(vColor, texColor.a);
            }
        `,
        transparent: true,
        depthTest: false,
        blending: THREE.AdditiveBlending
    });
    
    particleMesh = new THREE.Points(particleGeometry, material);
    scene.add(particleMesh);
}

// --- Interaction ---
const mouse = new THREE.Vector2(-9999, -9999);
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // Plane at z=0

window.addEventListener('mousemove', (e) => {
    // We need mouse position in world coordinates on z=0 plane
    const ndc = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
    );
    
    raycaster.setFromCamera(ndc, camera);
    const target = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, target);
    
    if (target) {
        mouse.x = target.x;
        mouse.y = target.y;
    }
});

// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    
    const time = clock.getElapsedTime();
    const dt = 1/60; // Fixed step for physics stability
    
    const positions = particleGeometry.attributes.position.array;
    const colors = particleGeometry.attributes.color.array;
    
    // Physics Update
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        
        // 1. Mouse Repulsion
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const distSq = dx*dx + dy*dy;
        const dist = Math.sqrt(distSq);
        
        if (dist < CONFIG.mouseRadius) {
            const force = (1 - dist / CONFIG.mouseRadius) * CONFIG.repulsionStrength;
            // Add some noise to scattering direction
            const angle = Math.atan2(dy, dx) + (Math.random() - 0.5);
            p.vx += Math.cos(angle) * force * 5; // Multiplier for impact
            p.vy += Math.sin(angle) * force * 5;
            p.vz += (Math.random() - 0.5) * force * 2;
        }
        
        // 2. Return to Target (Spring force)
        const ax = (p.targetX - p.x) * CONFIG.returnStrength;
        const ay = (p.targetY - p.y) * CONFIG.returnStrength;
        const az = (p.targetZ - p.z) * CONFIG.returnStrength;
        
        p.vx += ax;
        p.vy += ay;
        p.vz += az;
        
        // 3. Noise / Drift
        const noiseX = Math.sin(time * 0.5 + p.noiseOffset) * CONFIG.noiseStrength;
        const noiseY = Math.cos(time * 0.3 + p.noiseOffset) * CONFIG.noiseStrength;
        p.vx += noiseX;
        p.vy += noiseY;
        
        // 4. Update Position & Damping
        p.vx *= CONFIG.damping;
        p.vy *= CONFIG.damping;
        p.vz *= CONFIG.damping;
        
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
        
        // Update Geometry
        positions[i*3] = p.x;
        positions[i*3+1] = p.y;
        positions[i*3+2] = p.z;
        
        // Color based on displacement
        const displacement = Math.sqrt((p.x - p.targetX)**2 + (p.y - p.targetY)**2);
        const stress = Math.min(1.0, displacement / 50.0);
        
        // Interpolate color: White -> Cyan -> Magenta based on stress
        const r = 1.0 - stress * 0.2;
        const g = 1.0 - stress * 0.8;
        const b = 1.0;
        
        colors[i*3] = r;
        colors[i*3+1] = g;
        colors[i*3+2] = b;
    }
    
    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.color.needsUpdate = true;
    
    // Shader Uniforms
    if (particleMesh) {
        particleMesh.material.uniforms.uTime.value = time;
    }
    
    renderer.render(scene, camera);
}

// --- Resize ---
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    initParticles(); // Re-layout text
});

// Init
initParticles();
animate();
