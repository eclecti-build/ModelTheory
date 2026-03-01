const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl2');

if (!gl) {
    document.body.innerHTML = 'WebGL 2 is required for this experiment.';
    throw new Error('WebGL 2 not supported');
}

// Extensions for float textures
gl.getExtension('EXT_color_buffer_float');

// Resize canvas
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

// Shaders
const vertexShaderSource = `#version 300 es
in vec2 position;
void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}
`;

const simShaderSource = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_time;
uniform int u_click;

out vec4 outColor;

// Gray-Scott parameters
// f: feed rate, k: kill rate
// Standard nice pattern: f=0.0545, k=0.062
const float f = 0.0545;
const float k = 0.062;
const float da = 1.0;
const float db = 0.5;
const float dt = 1.0;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 texel = 1.0 / u_resolution;

    // Laplacian
    vec4 center = texture(u_texture, uv);
    vec4 sum = vec4(0.0);

    // 3x3 convolution
    sum += texture(u_texture, uv + vec2(-texel.x, 0.0)) * 0.2;
    sum += texture(u_texture, uv + vec2(texel.x, 0.0)) * 0.2;
    sum += texture(u_texture, uv + vec2(0.0, -texel.y)) * 0.2;
    sum += texture(u_texture, uv + vec2(0.0, texel.y)) * 0.2;
    sum += texture(u_texture, uv + vec2(-texel.x, -texel.y)) * 0.05;
    sum += texture(u_texture, uv + vec2(texel.x, -texel.y)) * 0.05;
    sum += texture(u_texture, uv + vec2(-texel.x, texel.y)) * 0.05;
    sum += texture(u_texture, uv + vec2(texel.x, texel.y)) * 0.05;
    
    // Center weight is -1.0 for Laplacian kernel usually, but here sum weights are 0.2*4 + 0.05*4 = 1.0
    // So laplacian = sum - center
    vec4 laplacian = sum - center;

    float a = center.r;
    float b = center.g;

    // Reaction-Diffusion equations
    // dA/dt = da * laplA - A*B*B + f*(1-A)
    // dB/dt = db * laplB + A*B*B - (k+f)*B
    
    float nextA = a + (da * laplacian.r - a * b * b + f * (1.0 - a)) * dt;
    float nextB = b + (db * laplacian.g + a * b * b - (k + f) * b) * dt;

    // Mouse interaction: add B
    float dist = distance(gl_FragCoord.xy, u_mouse);
    if (u_click > 0 && dist < 20.0) {
        nextB = 0.9;
    }
    
    // Clamp
    nextA = clamp(nextA, 0.0, 1.0);
    nextB = clamp(nextB, 0.0, 1.0);

    outColor = vec4(nextA, nextB, 0.0, 1.0);
}
`;

const renderShaderSource = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;

out vec4 outColor;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec4 data = texture(u_texture, uv);
    
    float a = data.r;
    float b = data.g;
    
    // Visualizing the chemicals
    // Map A and B to colors
    // A is background (usually 1.0), B is the pattern (growing from 0)
    
    vec3 colorA = vec3(0.1, 0.1, 0.2); // Dark blueish
    vec3 colorB = vec3(0.0, 0.8, 0.9); // Cyan
    vec3 colorC = vec3(1.0, 0.2, 0.5); // Pink accent
    
    // Smoothstep for nice transitions
    float t = smoothstep(0.2, 0.6, b);
    
    vec3 color = mix(colorA, colorB, t);
    color = mix(color, colorC, pow(b, 3.0)); // Add hot spots

    outColor = vec4(color, 1.0);
}
`;

// Utilities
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

function createProgram(gl, vertexShader, fragmentShader) {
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

// Setup
const vs = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
const fsSim = createShader(gl, gl.FRAGMENT_SHADER, simShaderSource);
const fsRender = createShader(gl, gl.FRAGMENT_SHADER, renderShaderSource);

const simProgram = createProgram(gl, vs, fsSim);
const renderProgram = createProgram(gl, vs, fsRender);

// Quad
const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,
    1, -1,
    -1, 1,
    -1, 1,
    1, -1,
    1, 1,
]), gl.STATIC_DRAW);

// Textures (Ping-Pong)
const textures = [];
const framebuffers = [];

for (let i = 0; i < 2; i++) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    
    // Use RG32F for high precision simulation
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, canvas.width, canvas.height, 0, gl.RG, gl.FLOAT, null);
    
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    textures.push(tex);

    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    framebuffers.push(fb);
}

// Initial state (seed)
const seedData = new Float32Array(canvas.width * canvas.height * 2);
for (let i = 0; i < seedData.length; i += 2) {
    seedData[i] = 1.0; // A
    // Random seed spots
    if (Math.random() < 0.01) {
        seedData[i + 1] = 1.0; // B
    } else {
        seedData[i + 1] = 0.0;
    }
}
gl.bindTexture(gl.TEXTURE_2D, textures[0]);
gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, canvas.width, canvas.height, gl.RG, gl.FLOAT, seedData);


// State
let currentTextureIndex = 0;
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY; // Invert Y for WebGL
    isMouseDown = true; // Always interact on move for better UX
});

window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);

// Animation Loop
function render(time) {
    // 1. Simulation Step
    gl.useProgram(simProgram);

    // Bind current state as input texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[currentTextureIndex]);
    gl.uniform1i(gl.getUniformLocation(simProgram, 'u_texture'), 0);

    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_resolution'), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_mouse'), mouseX, mouseY);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_time'), time * 0.001);
    gl.uniform1i(gl.getUniformLocation(simProgram, 'u_click'), isMouseDown ? 1 : 0);

    // Render to next framebuffer
    const nextIndex = (currentTextureIndex + 1) % 2;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[nextIndex]);
    
    const positionLoc = gl.getAttribLocation(simProgram, 'position');
    gl.enableVertexAttribArray(positionLoc);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Render to Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(renderProgram);
    
    // Bind the *new* state as input
    gl.bindTexture(gl.TEXTURE_2D, textures[nextIndex]);
    gl.uniform1i(gl.getUniformLocation(renderProgram, 'u_texture'), 0);
    gl.uniform2f(gl.getUniformLocation(renderProgram, 'u_resolution'), canvas.width, canvas.height);
    
    const positionLocRender = gl.getAttribLocation(renderProgram, 'position');
    gl.enableVertexAttribArray(positionLocRender);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer); // Re-bind if needed, though usually same
    gl.vertexAttribPointer(positionLocRender, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Swap
    currentTextureIndex = nextIndex;

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
