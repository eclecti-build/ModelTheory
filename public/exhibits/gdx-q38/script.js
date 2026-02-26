const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2');

if (!gl) {
    document.body.innerHTML = 'WebGL2 not supported';
    throw new Error('WebGL2 not supported');
}

// Config
const CONFIG = {
    feed: 0.055,
    kill: 0.062,
    diffA: 1.0,
    diffB: 0.5,
    timestep: 1.0,
    iterations: 8
};

// Shaders
const vertShaderSrc = `#version 300 es
in vec4 position;
void main() {
    gl_Position = position;
}`;

const simShaderSrc = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_mouseDown;
uniform float u_feed;
uniform float u_kill;
uniform float u_diffA;
uniform float u_diffB;
uniform float u_dt;

layout(location = 0) out vec4 outColor;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 texel = 1.0 / u_resolution;

    vec4 center = texture(u_texture, uv);
    float a = center.r;
    float b = center.g;

    // Laplacian
    float lapA = 0.0;
    float lapB = 0.0;
    
    // 3x3 convolution
    // 0.05  0.2  0.05
    // 0.2   -1   0.2
    // 0.05  0.2  0.05
    
    vec2 offsets[8];
    offsets[0] = vec2(-1, -1); offsets[1] = vec2(0, -1); offsets[2] = vec2(1, -1);
    offsets[3] = vec2(-1,  0);                       offsets[4] = vec2(1,  0);
    offsets[5] = vec2(-1,  1); offsets[6] = vec2(0,  1); offsets[7] = vec2(1,  1);

    float weights[8];
    weights[0] = 0.05; weights[1] = 0.2; weights[2] = 0.05;
    weights[3] = 0.2;                    weights[4] = 0.2;
    weights[5] = 0.05; weights[6] = 0.2; weights[7] = 0.05;

    for (int i = 0; i < 8; i++) {
        vec4 neighbor = texture(u_texture, uv + offsets[i] * texel);
        lapA += neighbor.r * weights[i];
        lapB += neighbor.g * weights[i];
    }
    
    lapA += a * -1.0;
    lapB += b * -1.0;

    // Reaction-Diffusion
    // A' = A + (Da * lapA - A * B^2 + f * (1 - A)) * dt
    // B' = B + (Db * lapB + A * B^2 - (k + f) * B) * dt

    float abb = a * b * b;
    float newA = a + (u_diffA * lapA - abb + u_feed * (1.0 - a)) * u_dt;
    float newB = b + (u_diffB * lapB + abb - (u_kill + u_feed) * b) * u_dt;

    // Mouse interaction
    float dist = distance(gl_FragCoord.xy, u_mouse);
    if (u_mouseDown > 0.5 && dist < 20.0) {
        newB = 0.9;
    }

    outColor = vec4(clamp(newA, 0.0, 1.0), clamp(newB, 0.0, 1.0), 0.0, 1.0);
}`;

const renderShaderSrc = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;

out vec4 outColor;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec4 val = texture(u_texture, uv);
    float a = val.r;
    float b = val.g;

    // Color mapping
    // We want to visualize B or the difference
    float t = smoothstep(0.2, 0.6, b);
    
    vec3 col1 = vec3(0.02, 0.02, 0.05); // Deep background
    vec3 col2 = vec3(0.0, 0.4, 0.6);    // Cyan mid
    vec3 col3 = vec3(0.9, 0.9, 0.8);    // White tips

    vec3 color = mix(col1, col2, t);
    color = mix(color, col3, smoothstep(0.5, 0.7, b));

    outColor = vec4(color, 1.0);
}`;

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

function createProgram(gl, vsSrc, fsSrc) {
    const vs = createShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(prog));
        return null;
    }
    return prog;
}

const simProgram = createProgram(gl, vertShaderSrc, simShaderSrc);
const renderProgram = createProgram(gl, vertShaderSrc, renderShaderSrc);

// Geometry
const quadBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1,
    -1, 1, 1, -1, 1, 1
]), gl.STATIC_DRAW);

// Framebuffers
let width, height;
let textures = [];
let framebuffers = [];
let current = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    textures.forEach(t => gl.deleteTexture(t));
    framebuffers.forEach(f => gl.deleteFramebuffer(f));
    textures = [];
    framebuffers = [];

    for (let i = 0; i < 2; i++) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, width, height, 0, gl.RG, gl.FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        textures.push(tex);

        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        framebuffers.push(fb);
    }
    
    // Seed
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[0]);
    gl.viewport(0, 0, width, height);
    
    // Initial noise
    const seedData = new Float32Array(width * height * 2);
    for(let i=0; i<seedData.length; i+=2) {
        seedData[i] = 1.0; // A
        if (Math.random() < 0.01) {
            seedData[i+1] = 1.0; // B
        } else {
            seedData[i+1] = 0.0;
        }
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RG, gl.FLOAT, seedData);
}

window.addEventListener('resize', resize);
resize();

// Interaction
let mouseX = 0, mouseY = 0, mouseDown = 0;
canvas.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY;
});
canvas.addEventListener('mousedown', () => mouseDown = 1);
canvas.addEventListener('mouseup', () => mouseDown = 0);
canvas.addEventListener('touchstart', e => {
    mouseDown = 1;
    mouseX = e.touches[0].clientX;
    mouseY = canvas.height - e.touches[0].clientY;
});
canvas.addEventListener('touchend', () => mouseDown = 0);
canvas.addEventListener('touchmove', e => {
    mouseX = e.touches[0].clientX;
    mouseY = canvas.height - e.touches[0].clientY;
    e.preventDefault();
}, {passive: false});


function step() {
    gl.useProgram(simProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_resolution'), width, height);
    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_mouse'), mouseX, mouseY);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_mouseDown'), mouseDown);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_feed'), CONFIG.feed);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_kill'), CONFIG.kill);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_diffA'), CONFIG.diffA);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_diffB'), CONFIG.diffB);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_dt'), CONFIG.timestep);

    for (let i = 0; i < CONFIG.iterations; i++) {
        let next = 1 - current;
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[next]);
        gl.bindTexture(gl.TEXTURE_2D, textures[current]);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        current = next;
    }

    // Render to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(renderProgram);
    gl.bindTexture(gl.TEXTURE_2D, textures[current]);
    gl.uniform2f(gl.getUniformLocation(renderProgram, 'u_resolution'), width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    requestAnimationFrame(step);
}

// Check for float extension
if (!gl.getExtension('EXT_color_buffer_float')) {
    console.error('Float texture not supported');
    document.body.innerHTML = 'Float texture extension not supported';
} else {
    step();
}
