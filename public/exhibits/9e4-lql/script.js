import { Automaton } from './automaton.js';
import { AudioEngine } from './audio.js';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let automaton;
let audioEngine;
let isPlaying = false;
let width, height;

function init() {
    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', handleInteraction);
    canvas.addEventListener('mousemove', handleInteraction);
    canvas.addEventListener('touchstart', handleInteraction);
    canvas.addEventListener('touchmove', handleInteraction);

    canvas.addEventListener('click', () => {
        if (!isPlaying) {
            isPlaying = true;
            audioEngine.resume();
            overlay.classList.add('hidden');
        }
    });

    automaton = new Automaton(width, height);
    audioEngine = new AudioEngine();
    loop();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    if (automaton) automaton.resize(width, height);
}

function handleInteraction(e) {
    if (e.type === 'touchmove' || e.type === 'touchstart') e.preventDefault();
    if (!isPlaying && e.type !== 'click') return;

    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (e.buttons > 0 || e.type === 'touchstart' || e.type === 'touchmove') {
        automaton.interact(x, y);
        audioEngine.trigger(x, y, width, height);
    }
}

function loop() {
    ctx.clearRect(0, 0, width, height);
    automaton.update();
    automaton.draw(ctx);
    if (isPlaying) audioEngine.update(automaton);
    
    requestAnimationFrame(loop);
}

window.onload = init;
