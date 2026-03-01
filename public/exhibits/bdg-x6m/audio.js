export class AudioEngine {
    constructor() {
        this.ctx = null;
        this.isInitialized = false;
        this.nodes = [];
    }

    async init() {
        if (this.isInitialized) return;
        
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        await this.ctx.resume();
        this.isInitialized = true;
        
        // Master Gain
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
    }

    suspend() {
        if (this.ctx) {
            this.ctx.suspend();
            this.isInitialized = false;
        }
    }

    triggerNote(freq = 440, duration = 0.5) {
        if (!this.isInitialized) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        // Randomize slightly for organic feel
        const detune = (Math.random() - 0.5) * 10;
        osc.detune.value = detune;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        
        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.2, this.ctx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
        
        // Cleanup (simplified)
        setTimeout(() => {
            osc.disconnect();
            gain.disconnect();
        }, duration * 1000 + 100);
    }

    triggerChord() {
        if (!this.isInitialized) return;
        
        // Simple major chord based on a root
        const root = 220 + Math.random() * 220;
        const notes = [root, root * 1.25, root * 1.5]; // 1, 3, 5
        
        notes.forEach((freq, i) => {
            setTimeout(() => {
                this.triggerNote(freq, 1.5);
            }, i * 100);
        });
    }
}
