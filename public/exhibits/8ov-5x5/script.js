// Scene setup
const scene = new THREE.Scene();
// Dark fog for depth
scene.fog = new THREE.FogExp2(0x050505, 0.02);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 40;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x050505, 1);
document.body.appendChild(renderer.domElement);

// The Core - a shifting geometric structure
const geometry = new THREE.IcosahedronGeometry(8, 2);
const material = new THREE.MeshPhongMaterial({ 
    color: 0x222222, 
    emissive: 0x000000,
    specular: 0xffffff,
    shininess: 100,
    flatShading: true
});
const core = new THREE.Mesh(geometry, material);
scene.add(core);

// Wireframe shell
const wireGeo = new THREE.IcosahedronGeometry(12, 1);
const wireMat = new THREE.MeshBasicMaterial({ 
    color: 0x444444, 
    wireframe: true,
    transparent: true,
    opacity: 0.1
});
const shell = new THREE.Mesh(wireGeo, wireMat);
scene.add(shell);

// Lights
const ambientLight = new THREE.AmbientLight(0x111111);
scene.add(ambientLight);

// Interactive lights
const light1 = new THREE.PointLight(0xff0080, 2, 50);
const light2 = new THREE.PointLight(0x0080ff, 2, 50);
scene.add(light1);
scene.add(light2);

// Particles (Data Stream)
const particleCount = 3000;
const particles = new THREE.BufferGeometry();
const particlePositions = new Float32Array(particleCount * 3);
const particleColors = new Float32Array(particleCount * 3);
const particleVelocities = [];

const color1 = new THREE.Color(0xff0080);
const color2 = new THREE.Color(0x0080ff);

for (let i = 0; i < particleCount; i++) {
    // Start in a cloud
    const r = 30 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);

    particlePositions[i * 3] = x;
    particlePositions[i * 3 + 1] = y;
    particlePositions[i * 3 + 2] = z;

    // Mix colors
    const mixedColor = color1.clone().lerp(color2, Math.random());
    particleColors[i * 3] = mixedColor.r;
    particleColors[i * 3 + 1] = mixedColor.g;
    particleColors[i * 3 + 2] = mixedColor.b;

    particleVelocities.push({
        x: (Math.random() - 0.5) * 0.1,
        y: (Math.random() - 0.5) * 0.1,
        z: (Math.random() - 0.5) * 0.1
    });
}

particles.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
particles.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));

const particleMaterial = new THREE.PointsMaterial({
    size: 0.3,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending
});

const particleSystem = new THREE.Points(particles, particleMaterial);
scene.add(particleSystem);

// Interaction state
const mouse = { x: 0, y: 0 };
const target = { x: 0, y: 0 };

document.addEventListener('mousemove', (event) => {
    mouse.x = (event.clientX - window.innerWidth / 2) * 0.05; // Scale for world space
    mouse.y = -(event.clientY - window.innerHeight / 2) * 0.05;
}, false);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}, false);

// Animation
let time = 0;

function animate() {
    requestAnimationFrame(animate);
    time += 0.01;

    // Core pulsing and rotation
    core.rotation.x = Math.sin(time * 0.5) * 0.5;
    core.rotation.y = time * 0.2;
    const scale = 1 + Math.sin(time * 2) * 0.05;
    core.scale.set(scale, scale, scale);

    shell.rotation.y -= 0.005;

    // Move lights in orbit
    light1.position.x = Math.sin(time) * 20;
    light1.position.z = Math.cos(time) * 20;
    light1.position.y = Math.sin(time * 0.5) * 10;

    light2.position.x = Math.sin(time + Math.PI) * 20;
    light2.position.z = Math.cos(time + Math.PI) * 20;
    light2.position.y = Math.cos(time * 0.5) * 10;

    // Smooth target seeking
    target.x += (mouse.x - target.x) * 0.05;
    target.y += (mouse.y - target.y) * 0.05;

    // Update particles
    const positions = particles.attributes.position.array;
    
    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        let px = positions[i3];
        let py = positions[i3 + 1];
        let pz = positions[i3 + 2];

        // Orbit logic
        // Attraction to center
        const dist = Math.sqrt(px*px + py*py + pz*pz);
        
        // Curl noise / Vortex effect approximation
        const speed = 0.02 + (50 / (dist*dist + 0.1)); // Faster near center

        particleVelocities[i].x += -px * 0.0005; // Gravity
        particleVelocities[i].y += -py * 0.0005;
        particleVelocities[i].z += -pz * 0.0005;

        // Tangential force (rotation)
        particleVelocities[i].x += -pz * 0.001; 
        particleVelocities[i].z += px * 0.001;

        // Mouse influence (Repel/Attract)
        const dx = px - target.x;
        const dy = py - target.y;
        const dz = pz - 0; // Assume interaction plane at z=0
        const dMouse = Math.sqrt(dx*dx + dy*dy + dz*dz);

        if (dMouse < 15) {
            const force = (15 - dMouse) * 0.002;
            particleVelocities[i].x += dx * force;
            particleVelocities[i].y += dy * force;
            particleVelocities[i].z += dz * force;
        }

        // Integrate velocity
        positions[i3] += particleVelocities[i].x;
        positions[i3 + 1] += particleVelocities[i].y;
        positions[i3 + 2] += particleVelocities[i].z;

        // Damping
        particleVelocities[i].x *= 0.96;
        particleVelocities[i].y *= 0.96;
        particleVelocities[i].z *= 0.96;

        // Reset if lost or absorbed
        if (dist < 5 || dist > 60) {
            // Respawn at shell
            const r = 40;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            
            positions[i3] = r * Math.sin(phi) * Math.cos(theta);
            positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[i3 + 2] = r * Math.cos(phi);
            
            particleVelocities[i].x = 0;
            particleVelocities[i].y = 0;
            particleVelocities[i].z = 0;
        }
    }

    particles.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
}

animate();
