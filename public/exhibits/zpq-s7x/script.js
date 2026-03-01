const canvas = document.getElementById('glCanvas');
const gl = canvas.getContext('webgl');
const audioBtn = document.getElementById('audioBtn');
let audioCtx;
let oscillator;
let gainNode;
let audioEnabled = false;

// Audio Setup
function initAudio() {
    if (audioEnabled) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    oscillator = audioCtx.createOscillator();
    gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = 110; // A2
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    // Initial volume low
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    oscillator.start();
    
    audioEnabled = true;
    audioBtn.textContent = 'Disable Audio';
    audioBtn.classList.add('active');

    // Fade in
    gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 2);
}

function stopAudio() {
    if (!audioEnabled) return;
    gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5);
    setTimeout(() => {
        oscillator.stop();
        oscillator.disconnect();
        gainNode.disconnect();
        audioCtx.close();
        audioEnabled = false;
        audioBtn.textContent = 'Enable Audio';
        audioBtn.classList.remove('active');
    }, 500);
}

audioBtn.addEventListener('click', () => {
    if (!audioEnabled) {
        initAudio();
    } else {
        stopAudio();
    }
});


if (!gl) {
    alert('Unable to initialize WebGL. Your browser or machine may not support it.');
}

// Shaders
const vsSource = `
    attribute vec4 aVertexPosition;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform vec2 uMouse;
    uniform float uClickTime;

    varying lowp vec4 vColor;

    void main(void) {
        vec2 pos = aVertexPosition.xy;
        
        // Calculate distance from mouse
        float dist = distance(pos, uMouse);
        
        // Ripple effect
        float ripple = sin(dist * 20.0 - uTime * 5.0) * 0.05;
        
        // Click shockwave
        float shockwave = 0.0;
        float shockwaveTime = uTime - uClickTime;
        if (shockwaveTime > 0.0 && shockwaveTime < 2.0) {
            float wavePos = shockwaveTime * 2.0; // Expand outward
            float waveWidth = 0.2;
            shockwave = smoothstep(waveWidth, 0.0, abs(dist - wavePos)) * (1.0 - shockwaveTime/2.0) * 0.5;
        }

        // Apply distortion
        vec2 distortedPos = pos + normalize(pos - uMouse) * (ripple + shockwave);
        
        // Add some noise-based movement
        float noise = sin(pos.x * 10.0 + uTime) * cos(pos.y * 10.0 + uTime) * 0.02;
        distortedPos += vec2(noise);

        gl_Position = vec4(distortedPos, 0.0, 1.0);
        gl_PointSize = 4.0 + shockwave * 10.0;

        // Color based on position and time
        float r = 0.5 + 0.5 * sin(uTime + pos.x);
        float g = 0.5 + 0.5 * cos(uTime + pos.y);
        float b = 0.8;
        float alpha = 0.6 + shockwave;
        
        vColor = vec4(r, g, b, alpha);
    }
`;

const fsSource = `
    varying lowp vec4 vColor;

    void main(void) {
        // Create a soft circular particle
        vec2 coord = gl_PointCoord - vec2(0.5);
        float dist = length(coord);
        if (dist > 0.5) {
            discard;
        }
        
        // Soft edge
        float alpha = 1.0 - smoothstep(0.3, 0.5, dist);
        gl_FragColor = vec4(vColor.rgb, vColor.a * alpha);
    }
`;

function initShaderProgram(gl, vsSource, fsSource) {
    const vertexShader = loadShader(gl, gl.VERTEX_SHADER, vsSource);
    const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, fsSource);

    const shaderProgram = gl.createProgram();
    gl.attachShader(shaderProgram, vertexShader);
    gl.attachShader(shaderProgram, fragmentShader);
    gl.linkProgram(shaderProgram);

    if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
        console.error('Unable to initialize the shader program: ' + gl.getProgramInfoLog(shaderProgram));
        return null;
    }

    return shaderProgram;
}

function loadShader(gl, type, source) {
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

const shaderProgram = initShaderProgram(gl, vsSource, fsSource);

const programInfo = {
    program: shaderProgram,
    attribLocations: {
        vertexPosition: gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
    },
    uniformLocations: {
        time: gl.getUniformLocation(shaderProgram, 'uTime'),
        resolution: gl.getUniformLocation(shaderProgram, 'uResolution'),
        mouse: gl.getUniformLocation(shaderProgram, 'uMouse'),
        clickTime: gl.getUniformLocation(shaderProgram, 'uClickTime'),
    },
};

// Create particles
const particleCount = 2000;
const positions = new Float32Array(particleCount * 2);

for (let i = 0; i < particleCount; i++) {
    positions[i * 2] = (Math.random() * 2 - 1); // x
    positions[i * 2 + 1] = (Math.random() * 2 - 1); // y
}

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

let mouseX = 0;
let mouseY = 0;
let clickTime = -10.0; // Start in past

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    // Normalize mouse coordinates to -1 to 1 range
    mouseX = ((e.clientX - rect.left) / canvas.width) * 2 - 1;
    mouseY = -(((e.clientY - rect.top) / canvas.height) * 2 - 1); // Invert Y for WebGL
    
    // Modulate audio based on mouse Y
    if (audioEnabled && oscillator) {
        const freq = 110 + (mouseY + 1) * 110; // 110Hz to 330Hz
        oscillator.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
    }
});

canvas.addEventListener('click', () => {
    clickTime = performance.now() / 1000;
    
    // Create audio "ping"
    if (audioEnabled && audioCtx) {
        const pingOsc = audioCtx.createOscillator();
        const pingGain = audioCtx.createGain();
        
        pingOsc.frequency.setValueAtTime(440 + Math.random() * 440, audioCtx.currentTime);
        pingOsc.type = 'triangle';
        
        pingGain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        pingGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.0);
        
        pingOsc.connect(pingGain);
        pingGain.connect(audioCtx.destination);
        
        pingOsc.start();
        pingOsc.stop(audioCtx.currentTime + 1.0);
    }
});

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function render(now) {
    const time = now * 0.001; // Convert to seconds

    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(programInfo.program);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive blending for glow

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(
        programInfo.attribLocations.vertexPosition,
        2,
        gl.FLOAT,
        false,
        0,
        0
    );
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

    gl.uniform1f(programInfo.uniformLocations.time, time);
    gl.uniform2f(programInfo.uniformLocations.resolution, canvas.width, canvas.height);
    gl.uniform2f(programInfo.uniformLocations.mouse, mouseX, mouseY);
    gl.uniform1f(programInfo.uniformLocations.clickTime, clickTime);

    gl.drawArrays(gl.POINTS, 0, particleCount);

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
