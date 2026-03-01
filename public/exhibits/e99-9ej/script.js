const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl2');

if (!gl) {
    console.error("WebGL2 not supported");
    document.body.innerHTML = "WebGL2 not supported";
}

const vsSource = `#version 300 es
in vec4 a_position;
void main() {
    gl_Position = a_position;
}
`;

const fsSource = `#version 300 es
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_seed;

out vec4 outColor;

// Hash function
float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

// Noise
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// FBM
float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

// Glitch block
float glitch(vec2 p, float t) {
    float n = step(0.95, noise(vec2(p.y * 10.0, t * 5.0)));
    return n * 0.1;
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 p = uv * 2.0 - 1.0;
    p.x *= u_resolution.x / u_resolution.y;

    float t = u_time * 0.5;
    
    // Add glitch displacement
    float g = glitch(uv, t);
    p.x += g;

    // Background
    vec3 col = vec3(0.05, 0.05, 0.1);
    
    // Grid/Digital Rain effect
    float grid = step(0.98, fract(p.x * 20.0));
    col += vec3(0.0, 0.2, 0.0) * grid * (sin(p.y * 50.0 + t * 10.0) * 0.5 + 0.5);

    // "Plants" - procedural organic shapes growing up
    for (float i = 0.0; i < 8.0; i++) {
        float h = hash(vec2(i, u_seed)); // Random height/pos based on seed
        float xPos = (i / 8.0) * 4.0 - 2.0 + (h - 0.5);
        
        vec2 stemP = p - vec2(xPos, -1.5);
        
        // Wiggle
        stemP.x += sin(stemP.y * 5.0 + t + i) * 0.1 * (stemP.y + 1.0);
        
        float width = 0.02 * (1.0 - stemP.y * 0.5);
        float height = 1.5 + h + sin(t + i)*0.2;
        
        float stem = 1.0 - smoothstep(width, width + 0.01, abs(stemP.x));
        float vertical = 1.0 - smoothstep(height, height + 0.1, stemP.y);
        
        if (stemP.y > 0.0 && stemP.y < height) {
             // Leaf/Branch glitch
             float branch = step(0.9, noise(stemP * 10.0 + vec2(0.0, t)));
             if (branch > 0.5) stemP.x += 0.1;
             
             vec3 plantCol = vec3(0.1, 0.8 + sin(t + i)*0.2, 0.2);
             
             // Glitch color
             if (g > 0.0) plantCol = vec3(1.0, 0.0, 0.5);

             col = mix(col, plantCol, stem * vertical);
        }
    }

    // Scanlines
    col *= 0.8 + 0.2 * sin(uv.y * 500.0 + t * 20.0);
    
    // Vignette
    col *= 1.0 - length(uv - 0.5);

    outColor = vec4(col, 1.0);
}
`;

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

function createProgram(gl, vs, fs) {
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
const program = createProgram(gl, vs, fs);

const positionLoc = gl.getAttribLocation(program, "a_position");
const timeLoc = gl.getUniformLocation(program, "u_time");
const resLoc = gl.getUniformLocation(program, "u_resolution");
const seedLoc = gl.getUniformLocation(program, "u_seed");

// Buffer for full screen quad
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1,
    -1, 1, 1, -1, 1, 1,
]), gl.STATIC_DRAW);

gl.enableVertexAttribArray(positionLoc);
gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

let seed = Math.random() * 100.0;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

document.addEventListener('click', () => {
    seed = Math.random() * 100.0;
});

function render(time) {
    time *= 0.001;
    gl.useProgram(program);
    gl.uniform1f(timeLoc, time);
    gl.uniform2f(resLoc, canvas.width, canvas.height);
    gl.uniform1f(seedLoc, seed);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
}
requestAnimationFrame(render);
