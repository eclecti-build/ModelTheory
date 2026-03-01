import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const vertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = vec4(position, 1.0);
    }
`;

const fragmentShader = `
    uniform float u_time;
    uniform vec2 u_resolution;
    uniform vec2 u_mouse;
    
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
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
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

    float fbm(vec2 st) {
        float value = 0.0;
        float amplitude = 0.5;
        float frequency = 0.0;
        for (int i = 0; i < 5; i++) {
            value += amplitude * snoise(st);
            st *= 2.0;
            amplitude *= 0.5;
        }
        return value;
    }

    void main() {
        vec2 st = vUv * 3.0; // Scale up the noise
        
        // Aspect ratio correction if needed, but UV covers full screen here
        float aspect = u_resolution.x / u_resolution.y;
        st.x *= aspect;

        // Mouse influence
        vec2 mouse = u_mouse * 0.5; // subtle
        
        // Time influence
        float t = u_time * 0.1;
        
        // Distort coordinates with noise
        vec2 q = vec2(0.);
        q.x = fbm( st + 0.1*t + mouse);
        q.y = fbm( st + vec2(1.0));

        vec2 r = vec2(0.);
        r.x = fbm( st + 1.0*q + vec2(1.7,9.2)+ 0.15*t );
        r.y = fbm( st + 1.0*q + vec2(8.3,2.8)+ 0.126*t);

        float f = fbm(st+r);

        // Color palette
        vec3 color1 = vec3(0.98, 0.96, 0.93); // Cream/White
        vec3 color2 = vec3(0.60, 0.80, 0.90); // Soft Blue
        vec3 color3 = vec3(1.00, 0.70, 0.60); // Peach/Coral
        vec3 color4 = vec3(0.65, 0.90, 0.70); // Mint

        // Mix colors based on noise value f
        vec3 color = mix(color1, color2, clamp(f*f*4.0, 0.0, 1.0));
        color = mix(color, color3, clamp(length(q), 0.0, 1.0));
        color = mix(color, color4, clamp(r.x, 0.0, 1.0));

        // Add subtle grain
        float grain = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
        color += (grain - 0.5) * 0.04;

        gl_FragColor = vec4(color, 1.0);
    }
`;

function init() {
    const container = document.body;
    
    // Scene setup
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const renderer = new THREE.WebGLRenderer();
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    // Geometry & Material
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms = {
        u_time: { value: 0.0 },
        u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        u_mouse: { value: new THREE.Vector2(0.5, 0.5) }
    };

    const material = new THREE.ShaderMaterial({
        uniforms: uniforms,
        vertexShader: vertexShader,
        fragmentShader: fragmentShader
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    // Animation Loop
    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        uniforms.u_time.value = clock.getElapsedTime();
        renderer.render(scene, camera);
    }
    animate();

    // Resize Handler
    window.addEventListener('resize', () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        uniforms.u_resolution.value.set(window.innerWidth, window.innerHeight);
    });

    // Mouse Move Handler
    window.addEventListener('mousemove', (e) => {
        const x = e.clientX / window.innerWidth;
        const y = 1.0 - (e.clientY / window.innerHeight); // Flip Y
        uniforms.u_mouse.value.set(x, y);
    });

    // Touch Move Handler
    window.addEventListener('touchmove', (e) => {
        if(e.touches.length > 0) {
            const touch = e.touches[0];
            const x = touch.clientX / window.innerWidth;
            const y = 1.0 - (touch.clientY / window.innerHeight);
            uniforms.u_mouse.value.set(x, y);
        }
    });
}

init();
