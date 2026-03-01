// Simple synth using Web Audio API

const AudioContext = window.AudioContext || window.webkitAudioContext;

export class AudioController {
    constructor() {
        this.ctx = new AudioContext();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = 0.3;
        
        // Pentatonic scale frequencies (C minor pentatonic: C, Eb, F, G, Bb)
        const baseFreq = 130.81; // C3
        const ratios = [1, 1.2, 1.33, 1.5, 1.78, 2]; // Approximation
        this.scale = [];
        for(let octave = 0; octave < 3; octave++) {
            ratios.forEach(ratio => {
                this.scale.push(baseFreq * Math.pow(2, octave) * ratio);
            });
        }
    }

    resume() {
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playNote(x, y, maxX, maxY) {
        if (this.ctx.state === 'suspended') return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        // Map X to pitch index
        const noteIndex = Math.floor((x / maxX) * this.scale.length);
        const freq = this.scale[Math.min(noteIndex, this.scale.length - 1)];

        // Map Y to filter frequency
        const filterFreq = 200 + ((1 - (y / maxY)) * 2000);

        osc.type = 'sine'; // or 'triangle'
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        
        // Add some random detune for chorus effect
        osc.detune.value = Math.random() * 10 - 5;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
        filter.Q.value = 1;

        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.2, this.ctx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.6);
        
        // Cleanup
        setTimeout(() => {
            gain.disconnect();
        }, 700);
    }
}
