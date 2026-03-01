export const audio = {
    ctx: null,
    master: null,
    
    init() {
        if (this.ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.1;
        this.master.connect(this.ctx.destination);
        
        // Start background drone
        this.startDrone();
    },
    
    startDrone() {
        const osc = this.ctx.createOscillator();
        osc.frequency.value = 60; // 60Hz hum
        osc.type = 'sawtooth';
        
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 120;
        
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 0.5;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 50;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        
        osc.connect(filter);
        filter.connect(this.master);
        osc.start();
    },
    
    triggerGlitch() {
        if (!this.ctx) return;
        
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.frequency.setValueAtTime(Math.random() * 2000 + 100, t);
        osc.frequency.exponentialRampToValueAtTime(Math.random() * 100 + 50, t + 0.1);
        
        if (Math.random() > 0.5) {
            osc.type = 'square';
        } else {
            osc.type = 'sawtooth';
        }
        
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
        
        // Bitcrush effect (simulated with shaper)
        const shaper = this.ctx.createWaveShaper();
        shaper.curve = this.makeDistortionCurve(400);
        
        osc.connect(shaper);
        shaper.connect(gain);
        gain.connect(this.master);
        
        osc.start();
        osc.stop(t + 0.1);
        
        // White noise burst
        if (Math.random() < 0.3) {
            this.triggerNoise();
        }
    },
    
    triggerNoise() {
        const bufferSize = this.ctx.sampleRate * 0.1; // 0.1 sec
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        
        const gain = this.ctx.createGain();
        gain.gain.value = 0.2;
        
        noise.connect(gain);
        gain.connect(this.master);
        noise.start();
    },
    
    makeDistortionCurve(amount) {
        const k = typeof amount === 'number' ? amount : 50;
        const n_samples = 44100;
        const curve = new Float32Array(n_samples);
        const deg = Math.PI / 180;
        
        for (let i = 0; i < n_samples; ++i) {
            const x = (i * 2) / n_samples - 1;
            curve[i] = (3 + k) * x * 20 * deg / (Math.PI + k * Math.abs(x));
        }
        return curve;
    }
};
