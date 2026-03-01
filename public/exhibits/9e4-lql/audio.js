export class AudioEngine {
    constructor() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.5;
        this.masterGain.connect(this.ctx.destination);

        // Drone
        this.droneOsc = this.ctx.createOscillator();
        this.droneOsc.type = 'sine';
        this.droneOsc.frequency.value = 55; // A1
        
        this.droneGain = this.ctx.createGain();
        this.droneGain.gain.value = 0.0; // Start silent
        
        this.droneFilter = this.ctx.createBiquadFilter();
        this.droneFilter.type = 'lowpass';
        this.droneFilter.frequency.value = 200;

        this.droneOsc.connect(this.droneFilter);
        this.droneFilter.connect(this.droneGain);
        this.droneGain.connect(this.masterGain);
        
        this.droneOsc.start();

        // Scale: A pentatonic minor (A C D E G)
        this.scale = [220, 261.63, 293.66, 329.63, 392.00, 440, 523.25, 587.33];
    }

    resume() {
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        // Fade in drone
        this.droneGain.gain.setTargetAtTime(0.2, this.ctx.currentTime, 1);
    }

    trigger(x, y, width, height) {
        // Map x to pitch index
        const noteIndex = Math.floor((x / width) * this.scale.length);
        const freq = this.scale[noteIndex % this.scale.length];
        
        // Map y to modulation
        const modulation = y / height;
        
        this.playNote(freq, modulation);
    }

    playNote(freq, modulation) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.frequency.value = freq;
        osc.type = modulation > 0.5 ? 'triangle' : 'sine';
        
        // Envelope
        const now = this.ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start();
        osc.stop(now + 1.5);
    }

    update(automaton) {
        if (!automaton || !automaton.gridB) return;

        // Sample grid for drone modulation
        let totalB = 0;
        const len = automaton.gridB.length;
        const step = Math.floor(len / 100); // Sample ~100 points
        
        for (let i = 0; i < len; i += step) {
            totalB += automaton.gridB[i];
        }
        
        // Normalize (0-1 approx)
        const avgB = totalB / 100;

        // Modulate drone
        const now = this.ctx.currentTime;
        const targetFreq = 55 + (avgB * 20); // Subtle shift
        const targetFilter = 200 + (avgB * 2000); // Brightness
        
        this.droneOsc.frequency.setTargetAtTime(targetFreq, now, 0.1);
        this.droneFilter.frequency.setTargetAtTime(targetFilter, now, 0.1);
    }
}
