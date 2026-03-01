// Latent Drift
// A visualization of semantic space

let scene, camera, renderer;
let points, linesGeometry, linesMesh;
let particles = [];
let raycaster, mouse;
let connections = [];
let audioCtx, oscillator, gainNode;
let isAudioStarted = false;

const PARTICLE_COUNT = 400;
const CONNECTION_DISTANCE = 3;
const MOUSE_INFLUENCE_RADIUS = 5;

init();
animate();

function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050505, 0.035);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 20;

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x050505);
    document.body.appendChild(renderer.domElement);

    // Particles
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const x = (Math.random() - 0.5) * 30;
        const y = (Math.random() - 0.5) * 30;
        const z = (Math.random() - 0.5) * 30;

        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;

        // Base velocity
        particles.push({
            velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.02,
                (Math.random() - 0.5) * 0.02,
                (Math.random() - 0.5) * 0.02
            ),
            originalPos: new THREE.Vector3(x, y, z)
        });

        colors[i * 3] = 0.5;
        colors[i * 3 + 1] = 0.5;
        colors[i * 3 + 2] = 0.5;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
        size: 0.15,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.8
    });

    points = new THREE.Points(geometry, material);
    scene.add(points);

    // Lines for connections
    linesGeometry = new THREE.BufferGeometry();
    const lineMaterial = new THREE.LineBasicMaterial({
        color: 0x44aaff,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending
    });
    linesMesh = new THREE.LineSegments(linesGeometry, lineMaterial);
    scene.add(linesMesh);

    // Interaction
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2(9999, 9999); // Start off-screen

    window.addEventListener('resize', onWindowResize, false);
    document.addEventListener('mousemove', onMouseMove, false);
    document.addEventListener('click', onClick, false);
}

function initAudio() {
    if (isAudioStarted) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        oscillator = audioCtx.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = 100; // Base drone

        gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.0; // Start silent

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.start();
        isAudioStarted = true;
    } catch (e) {
        console.warn('Web Audio API not supported or failed to initialize');
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(event) {
    event.preventDefault();
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    
    // Initialize audio on first interaction if not already
    if (!isAudioStarted) {
        initAudio();
    }
}

function onClick() {
    // Perturb particles near mouse
    if (!mouse) return;
    
    raycaster.setFromCamera(mouse, camera);
    const positions = points.geometry.attributes.position.array;
    
    // Find intersection with the plane z=0 roughly or just use mouse ray
    // Simpler: just explode everything a bit
    for (let i = 0; i < PARTICLE_COUNT; i++) {
         particles[i].velocity.add(new THREE.Vector3(
             (Math.random() - 0.5) * 0.2,
             (Math.random() - 0.5) * 0.2,
             (Math.random() - 0.5) * 0.2
         ));
    }
    
    if (audioCtx && isAudioStarted) {
        // Ping sound
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.setValueAtTime(440 + Math.random() * 440, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 1);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 1);
    }
}

function animate() {
    requestAnimationFrame(animate);

    const positions = points.geometry.attributes.position.array;
    const colors = points.geometry.attributes.color.array;
    
    // Update particle positions
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Apply velocity
        positions[i * 3] += particles[i].velocity.x;
        positions[i * 3 + 1] += particles[i].velocity.y;
        positions[i * 3 + 2] += particles[i].velocity.z;

        // Dampen velocity
        particles[i].velocity.multiplyScalar(0.98);
        
        // Add drift
        particles[i].velocity.x += (Math.random() - 0.5) * 0.002;
        particles[i].velocity.y += (Math.random() - 0.5) * 0.002;
        particles[i].velocity.z += (Math.random() - 0.5) * 0.002;

        // Keep within bounds (softly)
        const dist = Math.sqrt(
            positions[i*3]**2 + positions[i*3+1]**2 + positions[i*3+2]**2
        );
        if (dist > 20) {
            particles[i].velocity.addScaledVector(
                new THREE.Vector3(-positions[i*3], -positions[i*3+1], -positions[i*3+2]).normalize(), 
                0.005
            );
        }
    }
    points.geometry.attributes.position.needsUpdate = true;

    // Interaction & Connections
    raycaster.setFromCamera(mouse, camera);
    // We don't strictly need to raycast against points for this effect, 
    // just finding points near the ray in 3D space is expensive.
    // Instead, let's just project the mouse into world space at a fixed depth 
    // and highlight/connect points near that.
    
    const mouseVector = new THREE.Vector3(mouse.x, mouse.y, 0.5);
    mouseVector.unproject(camera);
    const dir = mouseVector.sub(camera.position).normalize();
    const distance = -camera.position.z / dir.z; // Intersection with Z=0 plane roughly
    const target = camera.position.clone().add(dir.multiplyScalar(20)); // Look at point 20 units away
    
    // Update connections
    const linePositions = [];
    let connectionCount = 0;
    
    // Naive O(N^2) is fine for N=400
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p1 = new THREE.Vector3(positions[i*3], positions[i*3+1], positions[i*3+2]);
        
        // Color based on activity
        colors[i*3] = 0.5;
        colors[i*3+1] = 0.5;
        colors[i*3+2] = 0.5;
        
        // Check distance to "focus" (ray)
        // Simplified: check distance to other points
        for (let j = i + 1; j < PARTICLE_COUNT; j++) {
            const p2 = new THREE.Vector3(positions[j*3], positions[j*3+1], positions[j*3+2]);
            const d = p1.distanceTo(p2);
            
            if (d < CONNECTION_DISTANCE) {
                // If close enough, draw line
                linePositions.push(p1.x, p1.y, p1.z);
                linePositions.push(p2.x, p2.y, p2.z);
                connectionCount++;
                
                // Brighten connected points
                colors[i*3] = 0.8; colors[i*3+1] = 0.9; colors[i*3+2] = 1.0;
                colors[j*3] = 0.8; colors[j*3+1] = 0.9; colors[j*3+2] = 1.0;
            }
        }
    }
    
    points.geometry.attributes.color.needsUpdate = true;
    
    linesGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    
    // Audio feedback
    if (isAudioStarted && gainNode) {
        // Modulate volume/pitch based on connection count
        const targetGain = Math.min(0.2, connectionCount * 0.0005);
        gainNode.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
        
        const targetFreq = 100 + (connectionCount * 0.5);
        oscillator.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
    }
    
    // Rotate scene slowly
    scene.rotation.y += 0.001;
    scene.rotation.x += 0.0005;

    renderer.render(scene, camera);
}
