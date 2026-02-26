const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });

if (!gl) {
    document.body.innerHTML = 'WebGL2 is not supported by your browser.';
    throw new Error('WebGL2 not supported');
}

// Shader sources
const vertexShaderSource = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const initFragmentShaderSource = `#version 300 es
precision highp float;
out vec4 outColor;
void main() {
    // Initial state: A=1 everywhere, B=0 mostly
    // Seed a small area with B=1 to start reaction
    vec2 uv = gl_FragCoord.xy / vec2(800.0, 600.0); // Approximate resolution normalize
    float dist = distance(uv, vec2(0.5, 0.5));
    float b = (dist < 0.02) ? 1.0 : 0.0;
    
    // Add some random noise
    if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > 0.999) {
        b = 1.0;
    }
    
    outColor = vec4(1.0, b, 0.0, 1.0);
}`;

const simFragmentShaderSource = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_mouseDown;
uniform float u_time;

out vec4 outColor;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 texel = 1.0 / u_resolution;
    
    vec4 center = texture(u_texture, uv);
    float a = center.r;
    float b = center.g;
    
    // Laplacian convolution
    // 0.05 0.2 0.05
    // 0.2 -1.0 0.2
    // 0.05 0.2 0.05
    
    float laplaceA = 0.0;
    float laplaceB = 0.0;
    
    // Simple 3x3 kernel
    vec2 offsets[8];
    offsets[0] = vec2(-1.0, -1.0); offsets[1] = vec2(0.0, -1.0); offsets[2] = vec2(1.0, -1.0);
    offsets[3] = vec2(-1.0,  0.0);                               offsets[4] = vec2(1.0,  0.0);
    offsets[5] = vec2(-1.0,  1.0); offsets[6] = vec2(0.0,  1.0); offsets[7] = vec2(1.0,  1.0);
    
    float weights[8];
    weights[0] = 0.05; weights[1] = 0.2; weights[2] = 0.05;
    weights[3] = 0.2;                    weights[4] = 0.2;
    weights[5] = 0.05; weights[6] = 0.2; weights[7] = 0.05;
    
    for (int i = 0; i < 8; i++) {
        vec4 neighbor = texture(u_texture, uv + offsets[i] * texel);
        laplaceA += neighbor.r * weights[i];
        laplaceB += neighbor.g * weights[i];
    }
    laplaceA -= a; // Center weight is -1.0
    laplaceB -= b;
    
    // Reaction-Diffusion parameters
    // Standard Gray-Scott: dA=1.0, dB=0.5
    // Feed rate f, Kill rate k
    
    float da = 1.0;
    float db = 0.5;
    
    // Spatially varying f and k
    // Interesting range: f=[0.01, 0.1], k=[0.045, 0.07]
    // Let's create a map based on UV
    
    // Mitosis-like
    // float f = 0.0367;
    // float k = 0.06418;
    
    // Coral-like
    // float f = 0.0545;
    // float k = 0.062;

    // Varying map
    float f = 0.02 + uv.y * 0.06;
    float k = 0.045 + uv.x * 0.025;
    
    // Reaction
    float reaction = a * b * b;
    
    float deltaA = (da * laplaceA - reaction + f * (1.0 - a));
    float deltaB = (db * laplaceB + reaction - (k + f) * b);
    
    // Interaction: add B on mouse
    float dist = distance(gl_FragCoord.xy, u_mouse);
    if (u_mouseDown > 0.5 && dist < 20.0) {
        b = 0.9;
    }
    
    // Time step
    float dt = 1.0;
    
    float nextA = clamp(a + deltaA * dt, 0.0, 1.0);
    float nextB = clamp(b + deltaB * dt, 0.0, 1.0);
    
    outColor = vec4(nextA, nextB, 0.0, 1.0);
}`;

const renderFragmentShaderSource = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_texture;
out vec4 outColor;

// Color palette
vec3 colorA = vec3(0.02, 0.02, 0.06); // Dark background
vec3 colorB = vec3(0.1, 0.8, 0.9);    // Cyan for B
vec3 colorC = vec3(0.9, 0.2, 0.5);    // Pink/Magenta accent
vec3 colorD = vec3(1.0, 1.0, 1.0);    // White highlights

void main() {
    vec4 data = texture(u_texture, v_uv);
    float a = data.r;
    float b = data.g;
    
    // Visualize B concentration mostly, modulated by A
    float val = b; 
    
    // Add some color mapping based on value and gradient
    // A simple threshold or gradient map
    
    vec3 col = mix(colorA, colorB, smoothstep(0.1, 0.4, val));
    col = mix(col, colorC, smoothstep(0.4, 0.6, val));
    col = mix(col, colorD, smoothstep(0.6, 0.8, val));
    
    outColor = vec4(col, 1.0);
}`;

// Utility to create shader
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

// Utility to create program
function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

// Full screen quad
const quadBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,
     1, -1,
    -1,  1,
    -1,  1,
     1, -1,
     1,  1,
]), gl.STATIC_DRAW);

// Setup programs
const initProgram = createProgram(gl, vertexShaderSource, initFragmentShaderSource);
const simProgram = createProgram(gl, vertexShaderSource, simFragmentShaderSource);
const renderProgram = createProgram(gl, vertexShaderSource, renderFragmentShaderSource);

// Locations
const positionLoc = 0; // Layout location 0

// Textures and Framebuffers for Ping-Pong
let width, height;
let textures = [];
let framebuffers = [];
let current = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    // Re-init textures
    for (let i = 0; i < 2; i++) {
        if (textures[i]) gl.deleteTexture(textures[i]);
        if (framebuffers[i]) gl.deleteFramebuffer(framebuffers[i]);
        
        textures[i] = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, textures[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        
        framebuffers[i] = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[i]);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[i], 0);
    }
    
    // Initialize state
    gl.useProgram(initProgram);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    
    gl.viewport(0, 0, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[current]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
}

// Initial resize
gl.getExtension('EXT_color_buffer_float'); // Required for float textures
resize();
window.addEventListener('resize', resize);

// Interaction
let mouseX = 0;
let mouseY = 0;
let mouseDown = 0;

window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY; // Flip Y for WebGL
});
window.addEventListener('mousedown', () => mouseDown = 1);
window.addEventListener('mouseup', () => mouseDown = 0);
window.addEventListener('touchstart', e => {
    mouseDown = 1;
    mouseX = e.touches[0].clientX;
    mouseY = canvas.height - e.touches[0].clientY;
});
window.addEventListener('touchend', () => mouseDown = 0);
window.addEventListener('touchmove', e => {
    mouseX = e.touches[0].clientX;
    mouseY = canvas.height - e.touches[0].clientY;
    e.preventDefault(); 
}, {passive: false});


// Animation Loop
function loop(time) {
    // Simulation Step (run multiple times per frame for speed)
    gl.useProgram(simProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    
    const uResLoc = gl.getUniformLocation(simProgram, 'u_resolution');
    const uMouseLoc = gl.getUniformLocation(simProgram, 'u_mouse');
    const uMouseDownLoc = gl.getUniformLocation(simProgram, 'u_mouseDown');
    const uTimeLoc = gl.getUniformLocation(simProgram, 'u_time');
    const uTexLoc = gl.getUniformLocation(simProgram, 'u_texture');
    
    gl.uniform2f(uResLoc, width, height);
    gl.uniform2f(uMouseLoc, mouseX, mouseY);
    gl.uniform1f(uMouseDownLoc, mouseDown);
    gl.uniform1f(uTimeLoc, time * 0.001);
    gl.uniform1i(uTexLoc, 0);
    
    // Speed up simulation
    for (let i = 0; i < 12; i++) {
        let next = 1 - current;
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[next]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[current]);
        gl.viewport(0, 0, width, height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        current = next;
    }
    
    // Render Step
    gl.useProgram(renderProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); // Screen
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[current]);
    gl.viewport(0, 0, width, height);
    
    const uRenderTexLoc = gl.getUniformLocation(renderProgram, 'u_texture');
    gl.uniform1i(uRenderTexLoc, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
