const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    document.body.innerHTML = '<h1>WebGL not supported</h1>';
    throw new Error('WebGL not supported');
}

// Extensions for float textures
const ext = gl.getExtension('OES_texture_float');
if (!ext) {
    alert('This exhibit requires OES_texture_float extension');
}

let ping, pong;
let initialData;

// Textures & Framebuffers
function createFramebufferTexture(width, height) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    
    return { tex, fb };
}

function initBuffers() {
    ping = createFramebufferTexture(canvas.width, canvas.height);
    pong = createFramebufferTexture(canvas.width, canvas.height);

    // Initial State
    const size = canvas.width * canvas.height * 4;
    const data = new Float32Array(size);
    for(let i=0; i<size; i+=4) {
        data[i] = 1.0; // A
        data[i+1] = 0.0; // B
        
        // Random seed
        if (Math.random() < 0.01) {
            data[i+1] = 1.0;
        }
        // Block seed
        let x = (i/4) % canvas.width;
        let y = Math.floor((i/4) / canvas.width);
        if (Math.abs(x - canvas.width/2) < 20 && Math.abs(y - canvas.height/2) < 20) {
            data[i+1] = 1.0;
        }
    }
    initialData = data; // Save for reset

    gl.bindTexture(gl.TEXTURE_2D, ping.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, canvas.width, canvas.height, gl.RGBA, gl.FLOAT, data);
}

// Adjust canvas size
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
    initBuffers();
}
window.addEventListener('resize', resize);
resize();


// Shaders
const vertexShaderSource = `
    attribute vec2 position;
    varying vec2 vUv;
    void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
    }
`;

const simulationFragmentShaderSource = `
    precision mediump float;
    uniform sampler2D state;
    uniform vec2 resolution;
    uniform vec2 mouse;
    uniform float mouseDown;
    uniform float feed;
    uniform float kill;
    uniform float diffA;
    uniform float diffB;
    varying vec2 vUv;

    void main() {
        vec2 pixel = 1.0 / resolution;
        
        vec4 center = texture2D(state, vUv);
        float a = center.r;
        float b = center.g;
        
        // Laplacian
        vec2 laplacian = vec2(0.0);
        
        // 3x3 convolution
        //  0.05  0.20  0.05
        //  0.20 -1.00  0.20
        //  0.05  0.20  0.05
        
        vec4 t1 = texture2D(state, vUv + vec2(-pixel.x, -pixel.y));
        vec4 t2 = texture2D(state, vUv + vec2(0.0, -pixel.y));
        vec4 t3 = texture2D(state, vUv + vec2(pixel.x, -pixel.y));
        vec4 t4 = texture2D(state, vUv + vec2(-pixel.x, 0.0));
        vec4 t5 = texture2D(state, vUv + vec2(pixel.x, 0.0));
        vec4 t6 = texture2D(state, vUv + vec2(-pixel.x, pixel.y));
        vec4 t7 = texture2D(state, vUv + vec2(0.0, pixel.y));
        vec4 t8 = texture2D(state, vUv + vec2(pixel.x, pixel.y));

        laplacian.x = (t1.r + t3.r + t6.r + t8.r) * 0.05 + (t2.r + t4.r + t5.r + t7.r) * 0.2 - center.r;
        laplacian.y = (t1.g + t3.g + t6.g + t8.g) * 0.05 + (t2.g + t4.g + t5.g + t7.g) * 0.2 - center.g;

        // Reaction-Diffusion Equations
        // A' = A + (dA * lapA - A*B^2 + f*(1-A)) * dt
        // B' = B + (dB * lapB + A*B^2 - (k+f)*B) * dt
        
        float reaction = a * b * b;
        float deltaA = diffA * laplacian.x - reaction + feed * (1.0 - a);
        float deltaB = diffB * laplacian.y + reaction - (kill + feed) * b;
        
        a += deltaA;
        b += deltaB;
        
        // Mouse interaction: add B
        float dist = distance(vUv, vec2(mouse.x, 1.0 - mouse.y)); // MouseY is flipped in JS, flip back here? No, let's handle coordinates consistently.
        // JS mouse is 0..1 from top-left.
        // GL vUv is 0..1 from bottom-left.
        // So passed mouse.y should be 1.0 - clientY/height. 
        // Let's verify how we passed it.
        
        // Interaction radius relative to resolution aspect ratio correction
        float aspect = resolution.x / resolution.y;
        vec2 aspectCorrectedUV = vUv;
        aspectCorrectedUV.x *= aspect;
        vec2 aspectCorrectedMouse = mouse;
        aspectCorrectedMouse.x *= aspect;
        
        if (mouseDown > 0.5 && distance(aspectCorrectedUV, aspectCorrectedMouse) < 0.05) {
            b = 0.9;
        }

        gl_FragColor = vec4(clamp(a, 0.0, 1.0), clamp(b, 0.0, 1.0), 0.0, 1.0);
    }
`;

const renderFragmentShaderSource = `
    precision mediump float;
    uniform sampler2D state;
    varying vec2 vUv;

    // Cosine based palette, 4 vec3 params
    vec3 palette( in float t, in vec3 a, in vec3 b, in vec3 c, in vec3 d )
    {
        return a + b*cos( 6.28318*(c*t+d) );
    }

    void main() {
        vec4 data = texture2D(state, vUv);
        float a = data.r;
        float b = data.g;
        
        // Visualizing B
        float val = b;
        
        // Color palette
        vec3 col = palette(val * 4.0, 
            vec3(0.5, 0.5, 0.5), 
            vec3(0.5, 0.5, 0.5), 
            vec3(1.0, 1.0, 1.0), 
            vec3(0.00, 0.33, 0.67)
        );
        
        // Mask background
        col *= smoothstep(0.01, 0.2, val);
        
        // Invert for A? No, B is usually the "pattern".
        
        gl_FragColor = vec4(col, 1.0);
    }
`;

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

function createProgram(gl, vsSource, fsSource) {
    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(prog));
        return null;
    }
    return prog;
}

const simProgram = createProgram(gl, vertexShaderSource, simulationFragmentShaderSource);
const renderProgram = createProgram(gl, vertexShaderSource, renderFragmentShaderSource);

// Full screen quad
const buffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1,
    -1, 1, 1, -1, 1, 1
]), gl.STATIC_DRAW);


// Params
const params = {
    feed: 0.055,
    kill: 0.062,
    diffA: 1.0,
    diffB: 0.5
};

// UI binding
function bindParam(id, key) {
    const el = document.getElementById(id);
    if(el) {
        params[key] = parseFloat(el.value);
        el.addEventListener('input', e => params[key] = parseFloat(e.target.value));
    }
}
bindParam('feed', 'feed');
bindParam('kill', 'kill');
bindParam('diffA', 'diffA');
bindParam('diffB', 'diffB');

// Mouse
const mouse = { x: 0, y: 0, down: false };
canvas.addEventListener('mousemove', e => {
    mouse.x = e.clientX / canvas.width;
    mouse.y = 1.0 - e.clientY / canvas.height;
});
canvas.addEventListener('mousedown', () => mouse.down = true);
canvas.addEventListener('mouseup', () => mouse.down = false);
canvas.addEventListener('touchstart', e => {
    mouse.down = true;
    mouse.x = e.touches[0].clientX / canvas.width;
    mouse.y = 1.0 - e.touches[0].clientY / canvas.height;
});
canvas.addEventListener('touchend', () => mouse.down = false);
canvas.addEventListener('touchmove', e => {
    if(mouse.down) {
        mouse.x = e.touches[0].clientX / canvas.width;
        mouse.y = 1.0 - e.touches[0].clientY / canvas.height;
    }
});

document.getElementById('reset').addEventListener('click', () => {
    gl.bindTexture(gl.TEXTURE_2D, ping.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, canvas.width, canvas.height, gl.RGBA, gl.FLOAT, initialData);
});

// Loop
function tick() {
    // 1. Sim
    gl.useProgram(simProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pong.fb);
    gl.viewport(0, 0, canvas.width, canvas.height);
    
    const posLoc = gl.getAttribLocation(simProgram, "position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ping.tex);
    gl.uniform1i(gl.getUniformLocation(simProgram, "state"), 0);
    
    gl.uniform2f(gl.getUniformLocation(simProgram, "resolution"), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(simProgram, "mouse"), mouse.x, mouse.y);
    gl.uniform1f(gl.getUniformLocation(simProgram, "mouseDown"), mouse.down ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(simProgram, "feed"), params.feed);
    gl.uniform1f(gl.getUniformLocation(simProgram, "kill"), params.kill);
    gl.uniform1f(gl.getUniformLocation(simProgram, "diffA"), params.diffA);
    gl.uniform1f(gl.getUniformLocation(simProgram, "diffB"), params.diffB);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    // 2. Render
    gl.useProgram(renderProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    
    const posLocRender = gl.getAttribLocation(renderProgram, "position");
    gl.enableVertexAttribArray(posLocRender);
    gl.vertexAttribPointer(posLocRender, 2, gl.FLOAT, false, 0, 0);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pong.tex); // Render the new state
    gl.uniform1i(gl.getUniformLocation(renderProgram, "state"), 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    // Swap
    let temp = ping;
    ping = pong;
    pong = temp;
    
    requestAnimationFrame(tick);
}

tick();
