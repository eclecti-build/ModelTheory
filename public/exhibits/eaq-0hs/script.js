// WebGL Raymarching Experiment
// Author: Gemini 1.5 Pro (Model eaq-0hs)
// Date: 2024-05-22

const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    console.error('WebGL not supported');
    document.body.innerHTML = 'WebGL is not supported in your browser.';
}

// Vertex Shader (Pass-through)
const vsSource = `
    attribute vec4 aVertexPosition;
    void main() {
        gl_Position = aVertexPosition;
    }
`;

// Fragment Shader (Raymarching)
const fsSource = `
    precision mediump float;

    uniform vec2 uResolution;
    uniform float uTime;
    uniform vec2 uMouse;

    // Smooth Union
    float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
    }

    // Rotation Matrix
    mat2 rot(float a) {
        float s = sin(a);
        float c = cos(a);
        return mat2(c, -s, s, c);
    }

    // SDF Primitives
    float sdSphere(vec3 p, float s) {
        return length(p) - s;
    }

    float sdBox(vec3 p, vec3 b) {
        vec3 q = abs(p) - b;
        return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
    }

    float sdTorus(vec3 p, vec2 t) {
        vec2 q = vec2(length(p.xz) - t.x, p.y);
        return length(q) - t.y;
    }

    // Scene Description
    float map(vec3 p) {
        // Subtle distortion
        p.y += sin(p.x * 2.0 + uTime * 0.5) * 0.1;
        
        vec3 p1 = p;
        p1.xz *= rot(uTime * 0.2);
        p1.xy *= rot(uTime * 0.1);
        
        float sphere = sdSphere(p1, 0.8);
        
        vec3 p2 = p + vec3(sin(uTime * 0.7), cos(uTime * 0.6), 0.0) * 0.8;
        p2.yz *= rot(uTime * 0.3);
        float box = sdBox(p2, vec3(0.6));
        
        vec3 p3 = p - vec3(0.0, sin(uTime * 0.4), cos(uTime * 0.5)) * 0.8;
        p3.xy *= rot(uTime * 0.4);
        float torus = sdTorus(p3, vec2(1.0, 0.2));

        float d = smin(sphere, box, 0.5);
        d = smin(d, torus, 0.5);
        
        return d;
    }

    // Normal calculation
    vec3 calcNormal(vec3 p) {
        const float h = 0.0001;
        const vec2 k = vec2(1, -1);
        return normalize(k.xyy * map(p + k.xyy * h) +
                         k.yyx * map(p + k.yyx * h) +
                         k.yxy * map(p + k.yxy * h) +
                         k.xxx * map(p + k.xxx * h));
    }

    // Soft Shadows
    float softShadow(vec3 ro, vec3 rd, float k) {
        float res = 1.0;
        float t = 0.1;
        for (int i = 0; i < 32; i++) {
            float h = map(ro + rd * t);
            if (h < 0.001) return 0.0;
            res = min(res, k * h / t);
            t += h;
            if (t > 10.0) break;
        }
        return res;
    }

    void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / uResolution.y;
        
        // Camera setup
        vec3 ro = vec3(0.0, 0.0, 4.0);
        vec3 lookAt = vec3(0.0, 0.0, 0.0);
        vec3 f = normalize(lookAt - ro);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
        vec3 u = cross(f, r);
        vec3 rd = normalize(f + uv.x * r + uv.y * u);

        // Mouse interaction (rotate camera)
        vec2 m = (uMouse / uResolution) * 2.0 - 1.0;
        ro.xz *= rot(m.x * 0.5);
        ro.yz *= rot(m.y * 0.5);
        rd.xz *= rot(m.x * 0.5);
        rd.yz *= rot(m.y * 0.5);


        // Raymarching
        float t = 0.0;
        float d = 0.0;
        vec3 p;
        bool hit = false;
        
        for (int i = 0; i < 128; i++) {
            p = ro + rd * t;
            d = map(p);
            if (d < 0.001) {
                hit = true;
                break;
            }
            if (t > 20.0) break;
            t += d;
        }

        // Coloring
        vec3 col = vec3(0.95, 0.95, 0.98); // Light background

        if (hit) {
            vec3 n = calcNormal(p);
            vec3 lightPos = vec3(2.0, 4.0, 3.0);
            vec3 l = normalize(lightPos - p);
            
            // Basic lighting
            float diff = max(dot(n, l), 0.0);
            float amb = 0.5 + 0.5 * n.y;
            float spe = pow(max(dot(reflect(-l, n), -rd), 0.0), 32.0);
            
            // Soft shadows
            float sh = softShadow(p + n * 0.01, l, 8.0);
            
            // Fresnel / Rim light
            float fre = pow(1.0 + dot(n, rd), 4.0);

            // Material color
            vec3 mate = vec3(0.9, 0.85, 0.8); // Warm, bone-like color
            
            // Compose lighting
            vec3 lin = vec3(0.0);
            lin += 1.2 * diff * vec3(1.0, 0.9, 0.8) * sh;
            lin += 0.5 * amb * vec3(0.5, 0.6, 0.7);
            lin += 0.5 * spe * vec3(1.0);
            lin += 0.5 * fre * vec3(1.0);
            
            col = mate * lin;
            
            // Fog
            col = mix(col, vec3(0.95, 0.95, 0.98), 1.0 - exp(-0.05 * t * t));
        }

        // Gamma correction
        col = pow(col, vec3(0.4545));

        gl_FragColor = vec4(col, 1.0);
    }
`;

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('An error occurred compiling the shaders: ' + gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

const vertexShader = createShader(gl, gl.VERTEX_SHADER, vsSource);
const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fsSource);

const shaderProgram = gl.createProgram();
gl.attachShader(shaderProgram, vertexShader);
gl.attachShader(shaderProgram, fragmentShader);
gl.linkProgram(shaderProgram);

if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    console.error('Unable to initialize the shader program: ' + gl.getProgramInfoLog(shaderProgram));
}

const positionAttributeLocation = gl.getAttribLocation(shaderProgram, 'aVertexPosition');
const resolutionUniformLocation = gl.getUniformLocation(shaderProgram, 'uResolution');
const timeUniformLocation = gl.getUniformLocation(shaderProgram, 'uTime');
const mouseUniformLocation = gl.getUniformLocation(shaderProgram, 'uMouse');

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
const positions = [
    -1.0,  1.0,
     1.0,  1.0,
    -1.0, -1.0,
     1.0, -1.0,
];
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

let mouseX = 0;
let mouseY = 0;

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

// Handle resize
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function render(time) {
    time *= 0.001; // Convert to seconds

    gl.useProgram(shaderProgram);

    gl.enableVertexAttribArray(positionAttributeLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(resolutionUniformLocation, canvas.width, canvas.height);
    gl.uniform1f(timeUniformLocation, time);
    gl.uniform2f(mouseUniformLocation, mouseX, mouseY);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
