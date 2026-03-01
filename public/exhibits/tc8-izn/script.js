import * as THREE from 'three';

// Simple noise implementation
const grad3 = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
];

function dot(g, x, y, z) {
    return g[0] * x + g[1] * y + g[2] * z;
}

const p = [];
for (let i = 0; i < 256; i++) {
    p[i] = Math.floor(Math.random() * 256);
}

const perm = [];
for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
}

function noise(xin, yin, zin) {
    let n0, n1, n2, n3; // Noise contributions from the four corners

    // Skew the input space to determine which simplex cell we're in
    const F3 = 1.0 / 3.0;
    const s = (xin + yin + zin) * F3;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const k = Math.floor(zin + s);
    const G3 = 1.0 / 6.0;
    const t = (i + j + k) * G3;
    const X0 = i - t;
    const Y0 = j - t;
    const Z0 = k - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;
    const z0 = zin - Z0;

    // For the 3D case, the simplex shape is a slightly irregular tetrahedron.
    // Determine which simplex we are in.
    let i1, j1, k1; // Offsets for second corner of simplex in (i,j,k) coords
    let i2, j2, k2; // Offsets for third corner of simplex in (i,j,k) coords
    if (x0 >= y0) {
        if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } // X Y Z order
        else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } // X Z Y order
        else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } // Z X Y order
    } else { // x0 < y0
        if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } // Z Y X order
        else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } // Y Z X order
        else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } // Y X Z order
    }

    // A step of (1,0,0) in (i,j,k) means a step of (1-c,-c,-c) in (x,y,z),
    // a step of (0,1,0) in (i,j,k) means a step of (-c,1-c,-c) in (x,y,z), and
    // a step of (0,0,1) in (i,j,k) means a step of (-c,-c,1-c) in (x,y,z), where
    // c = 1/6.
    const x1 = x0 - i1 + G3; // Offsets for second corner in (x,y,z) coords
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2.0 * G3; // Offsets for third corner in (x,y,z) coords
    const y2 = y0 - j2 + 2.0 * G3;
    const z2 = z0 - k2 + 2.0 * G3;
    const x3 = x0 - 1.0 + 3.0 * G3; // Offsets for last corner in (x,y,z) coords
    const y3 = y0 - 1.0 + 3.0 * G3;
    const z3 = z0 - 1.0 + 3.0 * G3;

    // Work out the hashed gradient indices of the four simplex corners
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    const gi0 = perm[ii + perm[jj + perm[kk]]] % 12;
    const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12;
    const gi2 = perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12;
    const gi3 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12;

    // Calculate the contribution from the four corners
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 < 0) n0 = 0.0;
    else {
        t0 *= t0;
        n0 = t0 * t0 * dot(grad3[gi0], x0, y0, z0);
    }

    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 < 0) n1 = 0.0;
    else {
        t1 *= t1;
        n1 = t1 * t1 * dot(grad3[gi1], x1, y1, z1);
    }

    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 < 0) n2 = 0.0;
    else {
        t2 *= t2;
        n2 = t2 * t2 * dot(grad3[gi2], x2, y2, z2);
    }

    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 < 0) n3 = 0.0;
    else {
        t3 *= t3;
        n3 = t3 * t3 * dot(grad3[gi3], x3, y3, z3);
    }

    // Add contributions from each corner to get the final noise value.
    // The result is scaled to stay just inside [-1,1]
    return 32.0 * (n0 + n1 + n2 + n3);
}

// Scene setup
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x050505, 0.035);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.z = 20;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// Particles
const particleCount = 5000;
const geometry = new THREE.BufferGeometry();
const positions = new Float32Array(particleCount * 3);
const velocities = new Float32Array(particleCount * 3); // Store velocities
const life = new Float32Array(particleCount); // Store life of particle
const colors = new Float32Array(particleCount * 3); // Store colors

const spread = 40;
for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
    
    life[i] = Math.random();
    
    velocities[i * 3] = 0;
    velocities[i * 3 + 1] = 0;
    velocities[i * 3 + 2] = 0;

    colors[i * 3] = 0.5 + Math.random() * 0.5;
    colors[i * 3 + 1] = 0.5 + Math.random() * 0.5;
    colors[i * 3 + 2] = 1.0;
}

geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.PointsMaterial({
    size: 0.15,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false
});

const points = new THREE.Points(geometry, material);
scene.add(points);

// Mouse interaction
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const mousePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const mousePos3D = new THREE.Vector3();

function onMouseMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    raycaster.ray.intersectPlane(mousePlane, mousePos3D);
}

window.addEventListener('mousemove', onMouseMove);

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

// Animation loop
let time = 0;
const speed = 0.05;
const noiseScale = 0.1;
const mouseStrength = 1.5;
const mouseRadius = 8;

function animate() {
    requestAnimationFrame(animate);

    time += 0.002;

    const pos = geometry.attributes.position.array;
    
    // Rotate scene slightly
    points.rotation.y = time * 0.1;
    points.rotation.z = time * 0.05;

    for (let i = 0; i < particleCount; i++) {
        const x = pos[i * 3];
        const y = pos[i * 3 + 1];
        const z = pos[i * 3 + 2];

        // Flow field from noise
        // Get noise value for direction
        const n1 = noise(x * noiseScale, y * noiseScale, time);
        const n2 = noise(y * noiseScale, z * noiseScale, time + 100);
        const n3 = noise(z * noiseScale, x * noiseScale, time + 200);

        // Update velocity based on noise
        velocities[i * 3] += n1 * 0.005;
        velocities[i * 3 + 1] += n2 * 0.005;
        velocities[i * 3 + 2] += n3 * 0.005;

        // Apply friction
        velocities[i * 3] *= 0.96;
        velocities[i * 3 + 1] *= 0.96;
        velocities[i * 3 + 2] *= 0.96;

        // Mouse interaction (repulsion)
        // Transform particle position to world space for mouse interaction calculation
        // But for simplicity, we'll just check distance in local space if mouse is close to origin
        // Or we can just ignore rotation for mouse interaction, or project mouse into local space.
        // Let's project mouse into local space by inverse rotation
        
        const worldPos = new THREE.Vector3(x, y, z).applyEuler(points.rotation);
        const dist = worldPos.distanceTo(mousePos3D);
        
        if (dist < mouseRadius) {
            const force = (1 - dist / mouseRadius) * mouseStrength;
            const dir = new THREE.Vector3().subVectors(worldPos, mousePos3D).normalize();
            
            // Apply force, transformed back to local space
            // Approximate since we are not fully inversing the rotation for the velocity update
            // But it's visual art, so "good enough" physics is fine.
            // Actually let's just push away from 0,0,0 if mouse is active?
            // No, let's try to be somewhat accurate.
            
            // Just apply a radial force from the "center" of interaction if mouse is near
            
            velocities[i * 3] += dir.x * force * 0.1;
            velocities[i * 3 + 1] += dir.y * force * 0.1;
            velocities[i * 3 + 2] += dir.z * force * 0.1;
        }


        // Update position
        pos[i * 3] += velocities[i * 3];
        pos[i * 3 + 1] += velocities[i * 3 + 1];
        pos[i * 3 + 2] += velocities[i * 3 + 2];

        // Bounds check / Respawn
        const bounds = spread / 1.5;
        if (Math.abs(x) > bounds || Math.abs(y) > bounds || Math.abs(z) > bounds) {
            // Respawn randomly near center
            pos[i * 3] = (Math.random() - 0.5) * spread * 0.5;
            pos[i * 3 + 1] = (Math.random() - 0.5) * spread * 0.5;
            pos[i * 3 + 2] = (Math.random() - 0.5) * spread * 0.5;
            velocities[i * 3] = 0;
            velocities[i * 3 + 1] = 0;
            velocities[i * 3 + 2] = 0;
            
            // Reset life or color if needed
            life[i] = 1.0;
        }
    }

    geometry.attributes.position.needsUpdate = true;
    
    renderer.render(scene, camera);
}

animate();
