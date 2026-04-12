const startBtn = document.getElementById('start-btn');
const startScreen = document.getElementById('start-screen');
const app = document.getElementById('app');
const container = document.getElementById('controls-container');

let audioCtx;
let masterGain;
const modules = [];
let isRunning = false;

class SynthModule {
    constructor(id) {
        this.id = id;
        this.baseFreq = 50 + Math.random() * 400;
        
        this.osc1 = audioCtx.createOscillator();
        this.osc2 = audioCtx.createOscillator();
        this.lfo = audioCtx.createOscillator();
        this.filter = audioCtx.createBiquadFilter();
        this.gainNode = audioCtx.createGain();
        this.lfoGain = audioCtx.createGain();

        // Waveforms
        const types = ['sine', 'square', 'sawtooth', 'triangle'];
        this.osc1.type = types[Math.floor(Math.random() * types.length)];
        this.osc2.type = types[Math.floor(Math.random() * types.length)];
        this.lfo.type = 'sine';

        // Filter
        this.filter.type = 'lowpass';
        this.filter.Q.value = 1 + Math.random() * 10;
        
        // Connections
        this.osc1.connect(this.filter);
        this.osc2.connect(this.filter);
        this.filter.connect(this.gainNode);
        this.gainNode.connect(masterGain);

        this.lfo.connect(this.lfoGain);
        this.lfoGain.connect(this.filter.frequency);

        // Initial Values
        this.setFreq(this.baseFreq);
        this.lfo.frequency.value = 0.1 + Math.random() * 2;
        this.lfoGain.value = 500 + Math.random() * 2000;
        this.gainNode.gain.value = 0;

        // Automation targets
        this.autoFreq = Math.random() > 0.5;
        this.autoLfo = Math.random() > 0.5;
        this.targetFreq = this.baseFreq;
        this.targetLfo = this.lfo.frequency.value;

        this.osc1.start();
        this.osc2.start();
        this.lfo.start();

        this.createElement();
    }

    setFreq(val) {
        this.osc1.frequency.setTargetAtTime(val, audioCtx.currentTime, 0.1);
        this.osc2.frequency.setTargetAtTime(val * 1.01, audioCtx.currentTime, 0.1);
    }

    createElement() {
        this.el = document.createElement('div');
        this.el.className = 'module';
        
        this.header = document.createElement('div');
        this.header.className = 'module-header';
        this.header.innerHTML = `<span>Voice ${this.id}</span>`;
        
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.addEventListener('change', (e) => {
            this.gainNode.gain.setTargetAtTime(e.target.checked ? 0.3 / modules.length : 0, audioCtx.currentTime, 0.5);
            if(e.target.checked) this.el.classList.add('active');
            else this.el.classList.remove('active');
        });
        this.toggleInput = toggle;
        this.header.appendChild(toggle);
        this.el.appendChild(this.header);

        // Frequency Range
        const freqGroup = document.createElement('div');
        freqGroup.className = 'range-group';
        freqGroup.innerHTML = `<div class="range-label"><span>Pitch</span><span class="val">${Math.round(this.baseFreq)}Hz</span></div>`;
        this.freqInput = document.createElement('input');
        this.freqInput.type = 'range';
        this.freqInput.min = 20;
        this.freqInput.max = 1000;
        this.freqInput.value = this.baseFreq;
        this.freqInput.addEventListener('input', (e) => {
            this.setFreq(parseFloat(e.target.value));
            freqGroup.querySelector('.val').textContent = `${Math.round(e.target.value)}Hz`;
            this.autoFreq = false;
        });
        freqGroup.appendChild(this.freqInput);
        this.el.appendChild(freqGroup);

        // LFO Range
        const lfoGroup = document.createElement('div');
        lfoGroup.className = 'range-group';
        lfoGroup.innerHTML = `<div class="range-label"><span>Modulation</span><span class="val">${this.lfo.frequency.value.toFixed(2)}Hz</span></div>`;
        this.lfoInput = document.createElement('input');
        this.lfoInput.type = 'range';
        this.lfoInput.min = 0.1;
        this.lfoInput.max = 10;
        this.lfoInput.step = 0.1;
        this.lfoInput.value = this.lfo.frequency.value;
        this.lfoInput.addEventListener('input', (e) => {
            this.lfo.frequency.setTargetAtTime(parseFloat(e.target.value), audioCtx.currentTime, 0.1);
            lfoGroup.querySelector('.val').textContent = `${parseFloat(e.target.value).toFixed(2)}Hz`;
            this.autoLfo = false;
        });
        lfoGroup.appendChild(this.lfoInput);
        this.el.appendChild(lfoGroup);

        container.appendChild(this.el);
    }

    update() {
        if(this.autoFreq) {
            if(Math.random() < 0.01) {
                this.targetFreq = this.baseFreq * (0.5 + Math.random());
            }
            let current = parseFloat(this.freqInput.value);
            current += (this.targetFreq - current) * 0.05;
            this.freqInput.value = current;
            this.setFreq(current);
            this.el.querySelector('.range-group:nth-child(2) .val').textContent = `${Math.round(current)}Hz`;
        }

        if(this.autoLfo) {
            if(Math.random() < 0.02) {
                this.targetLfo = 0.1 + Math.random() * 5;
            }
            let current = parseFloat(this.lfoInput.value);
            current += (this.targetLfo - current) * 0.05;
            this.lfoInput.value = current;
            this.lfo.frequency.setTargetAtTime(current, audioCtx.currentTime, 0.1);
            this.el.querySelector('.range-group:nth-child(3) .val').textContent = `${current.toFixed(2)}Hz`;
        }

        // Randomly turn on/off
        if(Math.random() < 0.002) {
            this.toggleInput.checked = !this.toggleInput.checked;
            this.toggleInput.dispatchEvent(new Event('change'));
        }
    }
}

function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
    masterGain.gain.value = 0.8;

    for(let i=0; i<12; i++) {
        modules.push(new SynthModule(i+1));
    }
    
    // Start with 2 random modules active
    for(let i=0; i<2; i++) {
        const m = modules[Math.floor(Math.random() * modules.length)];
        m.toggleInput.checked = true;
        m.toggleInput.dispatchEvent(new Event('change'));
    }

    isRunning = true;
    requestAnimationFrame(loop);
}

function loop() {
    if(!isRunning) return;
    
    for(let m of modules) {
        m.update();
    }
    
    requestAnimationFrame(loop);
}

startBtn.addEventListener('click', () => {
    startScreen.classList.add('hidden');
    app.classList.remove('hidden');
    initAudio();
});