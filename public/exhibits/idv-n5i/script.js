(() => {
  const stage = document.getElementById("stage");
  const panel = document.getElementById("panel");
  const helpBtn = document.getElementById("help");
  const soundBtn = document.getElementById("sound");
  const stat = document.getElementById("stat");
  const hint = document.getElementById("hint");

  let helpVisible = true;
  helpBtn.addEventListener("click", () => setHelp(!helpVisible));

  function setHelp(on) {
    helpVisible = on;
    panel.classList.toggle("hidden", !on);
    helpBtn.textContent = on ? "Hide ?" : "Show ?";
    helpBtn.setAttribute("aria-expanded", String(on));
  }

  const state = {
    cards: [],
    raf: 0,
    last: performance.now(),
    audio: null,
    master: null,
    soundOn: false,
    prefersReduced: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function randBetween(a, b) {
    return a + Math.random() * (b - a);
  }

  function keyLabel(e) {
    if (e.key === " ") return "Space";
    if (e.key === "Backspace") return "Backspace";
    if (e.key === "Enter") return "Enter";
    if (e.key === "Tab") return "Tab";
    if (e.key.length === 1) return e.key;
    return e.key;
  }

  function friendlyText(e) {
    if (e.key === " ") return "a blank";
    if (e.key === "Enter") return "a line break that never arrives";
    if (e.key === "Tab") return "a small sidestep";
    if (e.key === "Escape") return "a nope";
    if (e.key.length === 1) return e.key;
    return e.key.toLowerCase();
  }

  function makeEl(tag, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    return el;
  }

  function updateStat() {
    stat.textContent = `${state.cards.length} card${state.cards.length === 1 ? "" : "s"}`;
  }

  function setHint(msg) {
    hint.textContent = msg;
    if (!msg) return;
    window.clearTimeout(setHint._t);
    setHint._t = window.setTimeout(() => (hint.textContent = ""), 1600);
  }

  function ensureAudio() {
    if (state.audio) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    state.audio = new AC();
    state.master = state.audio.createGain();
    state.master.gain.value = 0.0;
    state.master.connect(state.audio.destination);
    return true;
  }

  function setSound(on) {
    if (on) {
      if (!ensureAudio()) {
        setHint("Sound is not available here.");
        state.soundOn = false;
        soundBtn.textContent = "Enable sound";
        return;
      }
      state.soundOn = true;
      soundBtn.textContent = "Mute sound";
      state.audio.resume?.();
      state.master.gain.setTargetAtTime(0.18, state.audio.currentTime, 0.03);
      setHint("Sound on.");
    } else {
      state.soundOn = false;
      soundBtn.textContent = "Enable sound";
      if (state.audio && state.master) {
        state.master.gain.setTargetAtTime(0.0, state.audio.currentTime, 0.04);
      }
      setHint("Sound off.");
    }
  }

  soundBtn.addEventListener("click", () => setSound(!state.soundOn));

  function noteFromKey(k) {
    const base = 196;
    const n = k.charCodeAt(0) || 47;
    const steps = [0, 2, 3, 5, 7, 10];
    const pick = steps[n % steps.length];
    const oct = (n % 5) - 2;
    return base * Math.pow(2, oct) * Math.pow(2, pick / 12);
  }

  function pluck(freq, brightness = 0.25) {
    if (!state.soundOn || !state.audio) return;
    const t = state.audio.currentTime;
    const o1 = state.audio.createOscillator();
    const o2 = state.audio.createOscillator();
    const g = state.audio.createGain();
    const f = state.audio.createBiquadFilter();

    o1.type = "sine";
    o2.type = "triangle";
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 2.01, t);

    f.type = "lowpass";
    f.frequency.setValueAtTime(500 + 4200 * brightness, t);
    f.Q.setValueAtTime(0.7, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.24, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(state.master);

    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.42);
    o2.stop(t + 0.42);
  }

  function createCard(label, text) {
    const el = makeEl("button", "card");
    el.type = "button";
    el.setAttribute("aria-label", `Card for ${label}`);
    el.innerHTML = `<span class="k">${escapeHtml(label)}</span><span class="t">${escapeHtml(text)}</span>`;

    const rect = stage.getBoundingClientRect();
    const x = randBetween(0.18, 0.82) * rect.width;
    const y = randBetween(0.22, 0.86) * rect.height;

    const card = {
      el,
      x,
      y,
      vx: randBetween(-28, 28),
      vy: randBetween(-20, 22),
      rot: randBetween(-6, 6),
      vrot: randBetween(-10, 10),
      pinned: false,
      born: performance.now(),
      ink: 1.0,
    };

    el.addEventListener("click", () => {
      card.pinned = !card.pinned;
      el.classList.toggle("pinned", card.pinned);
      if (card.pinned) pluck(noteFromKey(label[0] || "p"), 0.55);
      else pluck(noteFromKey(label[0] || "u"), 0.18);
    });

    stage.appendChild(el);
    state.cards.push(card);
    updateStat();
    return card;
  }

  function removeLast() {
    const card = state.cards.pop();
    if (!card) return;
    card.el.remove();
    updateStat();
  }

  function reset() {
    for (const c of state.cards) c.el.remove();
    state.cards = [];
    updateStat();
    setHint("Cleared.");
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function step(now) {
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    if (!state.prefersReduced) animate(dt, now);
    state.raf = requestAnimationFrame(step);
  }

  function animate(dt, now) {
    const rect = stage.getBoundingClientRect();
    const pad = 18;

    for (const c of state.cards) {
      const age = (now - c.born) / 1000;
      c.ink = clamp(1.0 - age / 28, 0.18, 1.0);

      if (!c.pinned) {
        c.vx += randBetween(-10, 10) * dt;
        c.vy += randBetween(-10, 10) * dt;
        c.vx *= 0.985;
        c.vy *= 0.985;
        c.vrot *= 0.985;

        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
      }

      const w = c.el.offsetWidth || 120;
      const h = c.el.offsetHeight || 44;

      const minX = pad;
      const minY = pad;
      const maxX = rect.width - w - pad;
      const maxY = rect.height - h - pad;

      if (c.x < minX) {
        c.x = minX;
        c.vx = Math.abs(c.vx) * 0.85;
      } else if (c.x > maxX) {
        c.x = maxX;
        c.vx = -Math.abs(c.vx) * 0.85;
      }

      if (c.y < minY) {
        c.y = minY;
        c.vy = Math.abs(c.vy) * 0.85;
      } else if (c.y > maxY) {
        c.y = maxY;
        c.vy = -Math.abs(c.vy) * 0.85;
      }

      c.el.style.left = `${c.x}px`;
      c.el.style.top = `${c.y}px`;
      c.el.style.opacity = String(c.ink);
      c.el.style.transform = `translate(0, 0) rotate(${c.rot}deg)`;
    }
  }

  window.addEventListener("keydown", (e) => {
    const target = e.target;
    const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    // Let focused buttons use Enter or Space normally.
    if (tag === "button" && (e.key === "Enter" || e.key === " ")) return;

    if (e.key === "?") {
      e.preventDefault();
      setHelp(!helpVisible);
      return;
    }
    if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      reset();
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      removeLast();
      pluck(110, 0.08);
      return;
    }

    if (e.key === "Tab" || e.key === " ") {
      e.preventDefault();
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 0) return;
    if (e.key.length > 1 && e.key !== "Enter" && e.key !== "Tab" && e.key !== " ") return;

    const label = keyLabel(e);
    const text = friendlyText(e);
    createCard(label, text);
    pluck(noteFromKey(label[0] || "x"), 0.35);
  });

  // First interaction hint
  setHint("Start typing.");
  updateStat();
  state.raf = requestAnimationFrame(step);
})();
