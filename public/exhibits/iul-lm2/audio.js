export class AudioEngine {
    constructor() {
        this.ctx = null;
        this.gainNode = null;
        this.filterNode = null;
        this.noiseNode = null;
        this.oscillator = null;
    }

    async init() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        
        // Master Gain
        this.gainNode = this.ctx.createGain();
        this.gainNode.gain.value = 0.5;
        this.gainNode.connect(this.ctx.destination);
        
        // Filter (Lowpass) - Controlled by average height
        this.filterNode = this.ctx.createBiquadFilter();
        this.filterNode.type = 'lowpass';
        this.filterNode.frequency.value = 200;
        this.filterNode.connect(this.gainNode);
        
        // White Noise Generator (Wind/Water texture)
        const bufferSize = 2 * this.ctx.sampleRate;
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }

        this.noiseNode = this.ctx.createBufferSource();
        this.noiseNode.buffer = noiseBuffer;
        this.noiseNode.loop = true;
        this.noiseNode.connect(this.filterNode);
        this.noiseNode.start();
        
        // Low drone oscillator (Tectonic hum)
        this.oscillator = this.ctx.createOscillator();
        this.oscillator.type = 'sine';
        this.oscillator.frequency.value = 60; // Low hum
        
        const oscGain = this.ctx.createGain();
        oscGain.gain.value = 0.1;
        
        this.oscillator.connect(oscGain);
        oscGain.connect(this.ctx.destination);
        this.oscillator.start();
        
        this.oscGain = oscGain;
    }

    update(stats) {
        if (!this.ctx) return;
        
        // stats.max = 0.0 to 1.0 (peak height)
        // stats.avg = 0.0 to 1.0 (average height)
        
        const now = this.ctx.currentTime;
        
        // Map average height to filter frequency (Wind intensity)
        // More height = clearer, higher pitch wind
        const targetFreq = 100 + (stats.avg * 2000); 
        this.filterNode.frequency.setTargetAtTime(targetFreq, now, 0.1);
        
        // Map max height to drone volume (Tectonic pressure)
        const targetDrone = stats.max * 0.2;
        this.oscGain.gain.setTargetAtTime(targetDrone, now, 0.1);
        
        // Modulate drone pitch slightly
        this.oscillator.frequency.setTargetAtTime(50 + (stats.max * 20), now, 0.1);
    }
}
