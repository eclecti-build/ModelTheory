
const container = document.getElementById('canvas-container');

// Scene Setup
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// Shader Definitions
const vertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = vec4(position, 1.0);
    }
`;

const fragmentShader = `
    uniform float uTime;
    uniform vec2 uResolution;
    uniform vec2 uMouse;
    varying vec2 vUv;

    // Simplex 2D noise
    vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

    float snoise(vec2 v){
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                 -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy) );
        vec2 x0 = v -   i + dot(i, C.xx);
        vec2 i1;
        i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
        + i.x + vec3(0.0, i1.x, 1.0 ));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
        dot(x12.zw,x12.zw)), 0.0);
        m = m*m ;
        m = m*m ;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
    }

    void main() {
        vec2 st = gl_FragCoord.xy / uResolution.xy;
        float aspect = uResolution.x / uResolution.y;
        st.x *= aspect;
        
        vec2 mouse = uMouse / uResolution;
        mouse.x *= aspect;

        float dist = distance(st, mouse);
        
        // Fluid motion
        float time = uTime * 0.2;
        float n1 = snoise(st * 2.0 + vec2(time, time * 0.5));
        float n2 = snoise(st * 4.0 - vec2(time * 0.5, time));
        
        // Combine noise
        float finalNoise = mix(n1, n2, 0.5);
        
        // Mouse interaction ripple
        float ripple = sin(dist * 20.0 - uTime * 2.0) * exp(-dist * 3.0);
        finalNoise += ripple * 0.1;

        // Color mapping - Iridescent / Pearlescent
        vec3 col1 = vec3(0.95, 0.95, 1.0); // White base
        vec3 col2 = vec3(0.8, 0.9, 1.0);   // Pale Blue
        vec3 col3 = vec3(1.0, 0.8, 0.9);   // Pale Pink
        vec3 col4 = vec3(0.9, 1.0, 0.9);   // Pale Green
        
        vec3 color = col1;
        color = mix(color, col2, smoothstep(-0.5, 0.0, finalNoise));
        color = mix(color, col3, smoothstep(0.0, 0.5, finalNoise));
        color = mix(color, col4, smoothstep(0.3, 0.8, n2)); // Add complexity layer

        // Add subtle chromatic aberration edges
        float aberration = 0.005;
        // Simple fake aberration by offsetting channels slightly would require multipass or texture lookup, 
        // so we'll just tint based on gradient.
        
        gl_FragColor = vec4(color, 1.0);
    }
`;

const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uMouse: { value: new THREE.Vector2(0, 0) }
};

const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms
});

const geometry = new THREE.PlaneGeometry(2, 2);
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

// Event Listeners
window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

document.addEventListener('mousemove', (e) => {
    // Coordinate system: 0,0 top-left in DOM, but shader usually expects 0,0 bottom-left
    // We'll pass raw pixels and let shader handle normalized coords
    uniforms.uMouse.value.set(e.clientX, window.innerHeight - e.clientY);
});

// Animation
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    uniforms.uTime.value = clock.getElapsedTime();
    renderer.render(scene, camera);
}

animate();
