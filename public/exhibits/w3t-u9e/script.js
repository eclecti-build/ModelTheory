const canvas = document.getElementById('visualizer');
const gl = canvas.getContext('webgl');
const overlay = document.getElementById('overlay');
let audioContext;
let analyser;
let isPlaying = false;

// Check for float texture support
const ext = gl.getExtension('OES_texture_float');
if (!ext) {
    alert('This exhibit requires WebGL floating point texture support.');
}

const vertexShaderSource = `
    attribute vec2 position;
    varying vec2 vUv;
    void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
    }
`;

const simulationFragmentShaderSource = `
    precision highp float;
    uniform sampler2D state;
    uniform vec2 resolution;
    uniform float feed;
    uniform float kill;
    uniform float dt;
    varying vec2 vUv;

    void main() {
        vec2 pixel = 1.0 / resolution;
        vec4 color = texture2D(state, vUv);
        float a = color.r;
        float b = color.g;

        // Laplacian
        float laplaceA = 0.0;
        float laplaceB = 0.0;

        vec2 offset[9];
        offset[0] = vec2(-1.0, -1.0); offset[1] = vec2(0.0, -1.0); offset[2] = vec2(1.0, -1.0);
        offset[3] = vec2(-1.0,  0.0); offset[4] = vec2(0.0,  0.0); offset[5] = vec2(1.0,  0.0);
        offset[6] = vec2(-1.0,  1.0); offset[7] = vec2(0.0,  1.0); offset[8] = vec2(1.0,  1.0);

        float weights[9];
        weights[0] = 0.05; weights[1] = 0.2; weights[2] = 0.05;
        weights[3] = 0.2;  weights[4] = -1.0; weights[5] = 0.2;
        weights[6] = 0.05; weights[7] = 0.2; weights[8] = 0.05;

        for (int i = 0; i < 9; i++) {
            vec4 neighbor = texture2D(state, vUv + offset[i] * pixel);
            laplaceA += neighbor.r * weights[i];
            laplaceB += neighbor.g * weights[i];
        }

        // Diffusion rates
        float da = 1.0;
        float db = 0.5;

        float newA = a + (da * laplaceA - a * b * b + feed * (1.0 - a)) * dt;
        float newB = b + (db * laplaceB + a * b * b - (kill + feed) * b) * dt;

        gl_FragColor = vec4(clamp(newA, 0.0, 1.0), clamp(newB, 0.0, 1.0), 0.0, 1.0);
    }
`;

const renderFragmentShaderSource = `
    precision highp float;
    uniform sampler2D state;
    varying vec2 vUv;

    void main() {
        vec4 color = texture2D(state, vUv);
        float b = color.g;
        
        vec3 col = vec3(0.0);
        // Deep blue to cyan to white palette
        col = mix(vec3(0.05, 0.05, 0.1), vec3(0.0, 0.6, 0.8), b * 2.5);
        col = mix(col, vec3(0.9, 0.95, 1.0), smoothstep(0.35, 0.5, b));
        
        gl_FragColor = vec4(col, 1.0);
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

function createProgram(gl, vsSource, fsSource) {
    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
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

let simulationProgram, renderProgram;
let textureA, textureB;
let fboA, fboB;
let width, height;
let positionBuffer;

function createTexture(width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    
    const size = width * height * 4;
    const data = new Float32Array(size);
    
    for (let i = 0; i < width * height; i++) {
        data[i * 4] = 1.0;     // A
        data[i * 4 + 1] = 0.0; // B
        
        // Seed a square in the center
        const x = i % width;
        const y = Math.floor(i / width);
        if (Math.abs(x - width/2) < 20 && Math.abs(y - height/2) < 20) {
             data[i * 4 + 1] = 1.0;
        }
        
        // Random noise seeds
        if (Math.random() < 0.001) {
            data[i * 4 + 1] = 1.0;
        }
    }
    
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.FLOAT, data);
    return texture;
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    gl.viewport(0, 0, width, height);

    if (textureA) gl.deleteTexture(textureA);
    if (textureB) gl.deleteTexture(textureB);
    if (fboA) gl.deleteFramebuffer(fboA);
    if (fboB) gl.deleteFramebuffer(fboB);

    textureA = createTexture(width, height);
    textureB = createTexture(width, height);

    fboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textureA, 0);

    fboB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textureB, 0);
}

function initWebGL() {
    simulationProgram = createProgram(gl, vertexShaderSource, simulationFragmentShaderSource);
    renderProgram = createProgram(gl, vertexShaderSource, renderFragmentShaderSource);

    positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1,
    ]), gl.STATIC_DRAW);

    resize();
    window.addEventListener('resize', resize);
}

function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;

    // Create a drone sound
    const osc1 = audioContext.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // A1
    
    const osc2 = audioContext.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 55.5; // Detuned A1
    
    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    
    const gain = audioContext.createGain();
    gain.gain.value = 0.15;
    
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(analyser);
    analyser.connect(audioContext.destination);
    
    osc1.start();
    osc2.start();
    
    // LFO for filter
    const lfo = audioContext.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.2;
    const lfoGain = audioContext.createGain();
    lfoGain.gain.value = 200;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
}

let frame = 0;

function animate() {
    if (!isPlaying) return;
    requestAnimationFrame(animate);

    // Audio Analysis
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);
    
    // Calculate energy in low and high bands
    let lowSum = 0;
    let highSum = 0;
    const split = Math.floor(dataArray.length / 2);
    
    for(let i=0; i<split; i++) lowSum += dataArray[i];
    for(let i=split; i<dataArray.length; i++) highSum += dataArray[i];
    
    const lowAvg = lowSum / split / 255;
    const highAvg = highSum / (dataArray.length - split) / 255;

    // Map audio to simulation parameters
    // Standard Gray-Scott "mitosis" spot: feed=0.0367, kill=0.06418
    // "Coral": feed=0.0545, kill=0.062
    
    // We'll modulate around the Coral spot
    // Feed: 0.0545 +/- 0.005
    // Kill: 0.062 +/- 0.005
    
    const feed = 0.0545 - (lowAvg * 0.005);
    const kill = 0.062 - (highAvg * 0.005);
    
    // Ping-pong Logic
    // Frame 0: Read A, Write B
    // Frame 1: Read B, Write A
    
    const sourceTexture = frame % 2 === 0 ? textureA : textureB;
    const destFramebuffer = frame % 2 === 0 ? fboB : fboA;

    // Simulation Step
    gl.useProgram(simulationProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER, destFramebuffer);
    gl.viewport(0, 0, width, height);
    
    const posLocSim = gl.getAttribLocation(simulationProgram, "position");
    gl.enableVertexAttribArray(posLocSim);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(posLocSim, 2, gl.FLOAT, false, 0, 0);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.uniform1i(gl.getUniformLocation(simulationProgram, "state"), 0);
    
    gl.uniform2f(gl.getUniformLocation(simulationProgram, "resolution"), width, height);
    gl.uniform1f(gl.getUniformLocation(simulationProgram, "feed"), feed);
    gl.uniform1f(gl.getUniformLocation(simulationProgram, "kill"), kill);
    gl.uniform1f(gl.getUniformLocation(simulationProgram, "dt"), 1.0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Render Step
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(renderProgram);
    
    const posLocRender = gl.getAttribLocation(renderProgram, "position");
    gl.enableVertexAttribArray(posLocRender);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(posLocRender, 2, gl.FLOAT, false, 0, 0);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, frame % 2 === 0 ? textureB : textureA); // Read from what we just wrote
    gl.uniform1i(gl.getUniformLocation(renderProgram, "state"), 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    frame++;
}

document.addEventListener('click', () => {
    if (!isPlaying) {
        isPlaying = true;
        initWebGL();
        initAudio();
        if (audioContext.state === 'suspended') {
            audioContext.resume();
        }
        overlay.classList.add('hidden');
        animate();
    }
});
