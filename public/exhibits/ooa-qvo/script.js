const canvas = document.getElementById('glCanvas');
const overlay = document.getElementById('overlay');
const gl = canvas.getContext('webgl');

if (!gl) {
    console.error('WebGL not supported');
    document.body.innerHTML = 'WebGL is required for this exhibit.';
}

// Audio Context State
let audioCtx;
let oscillator;
let gainNode;
let analyser;
let isPlaying = false;

// Interaction State
let mouseX = 0.5;
let mouseY = 0.5;

// Shader Sources
const vsSource = `
    attribute vec4 aVertexPosition;
    void main() {
        gl_Position = aVertexPosition;
    }
`;

const fsSource = `
    precision mediump float;
    
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_audio_level;

    // Simplex noise function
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

    void main() {
        vec2 st = gl_FragCoord.xy / u_resolution;
        float aspect = u_resolution.x / u_resolution.y;
        st.x *= aspect;

        float time = u_time * 0.2;
        
        // Interaction influence
        float dist = distance(st, vec2(u_mouse.x * aspect, 1.0 - u_mouse.y));
        float interact = smoothstep(0.5, 0.0, dist) * u_audio_level * 2.0;

        // Color layers
        // Fix vector math: add vec2(offset) instead of scalar
        float n1 = snoise(st * 3.0 + vec2(time + interact));
        float n2 = snoise(st * 6.0 - vec2(time * 1.5) + vec2(n1));

        // Bright, airy color palette
        vec3 colorA = vec3(0.1, 0.8, 0.9); // Cyan
        vec3 colorB = vec3(0.9, 0.2, 0.6); // Magenta
        vec3 colorC = vec3(0.95, 0.9, 0.2); // Yellow
        vec3 colorD = vec3(0.95, 0.95, 1.0); // White

        vec3 color = mix(colorA, colorB, n1 * 0.5 + 0.5);
        color = mix(color, colorC, n2 * 0.5 + 0.5);
        
        // Add "light" from mouse/audio
        color += colorD * interact * 0.8;
        
        gl_FragColor = vec4(color, 1.0);
    }
`;

function initShaderProgram(gl, vsSource, fsSource) {
    const vertexShader = loadShader(gl, gl.VERTEX_SHADER, vsSource);
    const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vertexShader || !fragmentShader) return null;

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

if (shaderProgram) {
    const programInfo = {
        program: shaderProgram,
        attribLocations: {
            vertexPosition: gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
        },
        uniformLocations: {
            resolution: gl.getUniformLocation(shaderProgram, 'u_resolution'),
            time: gl.getUniformLocation(shaderProgram, 'u_time'),
            mouse: gl.getUniformLocation(shaderProgram, 'u_mouse'),
            audioLevel: gl.getUniformLocation(shaderProgram, 'u_audio_level'),
        },
    };

    // Buffers
    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    const positions = [
        -1.0,  1.0,
         1.0,  1.0,
        -1.0, -1.0,
         1.0, -1.0,
    ];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

    // Audio Setup
    function initAudio() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        oscillator = audioCtx.createOscillator();
        gainNode = audioCtx.createGain();
        analyser = audioCtx.createAnalyser();

        oscillator.type = 'sine';
        oscillator.connect(gainNode);
        gainNode.connect(analyser);
        analyser.connect(audioCtx.destination);
        
        analyser.fftSize = 256;
        
        // Initial low volume
        gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        
        oscillator.start();
        isPlaying = true;
    }

    function updateAudio(x, y) {
        if (!audioCtx) return;

        // Map X to frequency
        const minFreq = 100;
        const maxFreq = 800;
        const freq = minFreq + x * (maxFreq - minFreq);
        oscillator.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);

        // Map Y to volume
        // Mouse Y is 0 at top, 1 at bottom.
        // Let's make volume higher when Y is lower (top of screen)? Or just center?
        // Let's just make it always on but modulating with interaction intensity
        // Actually, let's map Y to modulation or wave shape? 
        // Keep it simple: volume based on user engagement (they are moving mouse)
        // But for now, constant volume when playing, maybe Y controls detune or something.
        
        // Let's map Y to volume for now, giving control
        // Inverted Y: 1.0 at top, 0.0 at bottom
        const vol = Math.max(0, 1.0 - y) * 0.3;
        gainNode.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
    }

    // Rendering Loop
    let startTime = 0;
    function render(now) {
        if (startTime === 0) startTime = now;
        const currentTime = (now - startTime) * 0.001; // seconds

        resizeCanvasToDisplaySize(gl.canvas);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);

        gl.clearColor(0.9, 0.9, 1.0, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(programInfo.program);

        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

        gl.uniform2f(programInfo.uniformLocations.resolution, gl.canvas.width, gl.canvas.height);
        gl.uniform1f(programInfo.uniformLocations.time, currentTime);
        gl.uniform2f(programInfo.uniformLocations.mouse, mouseX, mouseY);

        // Get audio data
        let audioLevel = 0.0;
        if (isPlaying && analyser) {
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            // Focus on low-mid frequencies for visualization
            const binCount = dataArray.length;
            for (let i = 0; i < binCount; i++) {
                sum += dataArray[i];
            }
            audioLevel = sum / binCount / 255.0; 
        }
        gl.uniform1f(programInfo.uniformLocations.audioLevel, audioLevel);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        requestAnimationFrame(render);
    }

    function resizeCanvasToDisplaySize(canvas) {
        const displayWidth  = canvas.clientWidth;
        const displayHeight = canvas.clientHeight;

        if (canvas.width  !== displayWidth ||
            canvas.height !== displayHeight) {
            canvas.width  = displayWidth;
            canvas.height = displayHeight;
        }
    }

    // Event Listeners
    window.addEventListener('resize', () => resizeCanvasToDisplaySize(gl.canvas));

    document.body.addEventListener('mousemove', (e) => {
        mouseX = e.clientX / window.innerWidth;
        mouseY = e.clientY / window.innerHeight;
        if (isPlaying) updateAudio(mouseX, mouseY);
    });

    document.body.addEventListener('touchmove', (e) => {
        e.preventDefault(); 
        mouseX = e.touches[0].clientX / window.innerWidth;
        mouseY = e.touches[0].clientY / window.innerHeight;
        if (isPlaying) updateAudio(mouseX, mouseY);
    }, { passive: false });

    const startHandler = () => {
        if (!isPlaying) {
            initAudio();
            overlay.classList.add('hidden');
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
        }
    };

    overlay.addEventListener('click', startHandler);
    overlay.addEventListener('touchstart', startHandler);

    requestAnimationFrame(render);
}
