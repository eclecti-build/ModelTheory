(() => {
  const STORAGE_KEY = "zsj-632:shelf:v1";

  /** @type {HTMLInputElement|null} */
  const input = document.getElementById("text");
  const addBtn = document.getElementById("add");
  const muteBtn = document.getElementById("mute");
  const clearBtn = document.getElementById("clear");
  const shelfEl = document.getElementById("shelf");
  const hintEl = document.getElementById("hint");
  const statusText = document.getElementById("statusText");
  const countEl = document.getElementById("count");

  if (!input || !addBtn || !muteBtn || !clearBtn || !shelfEl || !statusText || !countEl) {
    return;
  }

  /** @type {{id:string, text:string, createdAt:number, color:string, seed:number}[]} */
  let items = load();

  let audio = /** @type {ReturnType<typeof createAudio>|null} */ (null);
  let muted = true;
  let reshelfTimer = /** @type {number|undefined} */ (undefined);

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((x) => x && typeof x.text === "string" && typeof x.createdAt === "number")
        .map((x) => ({
          id: typeof x.id === "string" ? x.id : cryptoId(),
          text: String(x.text).slice(0, 64),
          createdAt: Number(x.createdAt),
          seed: typeof x.seed === "number" ? x.seed : Math.random(),
          color: typeof x.color === "string" ? x.color : colorFromText(String(x.text)),
        }));
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      statusText.textContent = "Saved on this device.";
    } catch {
      statusText.textContent = "Could not save here.";
    }
  }

  function cryptoId() {
    try {
      const a = new Uint8Array(8);
      crypto.getRandomValues(a);
      return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
    } catch {
      return String(Math.random()).slice(2) + String(Date.now());
    }
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function colorFromText(s) {
    const h = hashString(s) % 360;
    const sat = 62 + (hashString(s + "s") % 16);
    const lit = 42 + (hashString(s + "l") % 10);
    return `hsl(${h} ${sat}% ${lit}%)`;
  }

  function spineWidth(text) {
    const len = text.trim().length;
    return clamp(34 + len * 1.2, 34, 74);
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    muteBtn.setAttribute("aria-pressed", String(!muted));
    muteBtn.textContent = muted ? "Sound off" : "Sound on";
    statusText.textContent = muted ? "Sound is off." : "Sound is on. Click a spine.";
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = createAudio();
    return audio;
  }

  function createAudio() {
    /** @type {AudioContext|null} */
    let ctx = null;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return {
        ok: false,
        play: () => {},
        unlock: () => {},
      };
    }

    const master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);

    function unlock() {
      if (ctx && ctx.state !== "running") {
        void ctx.resume().catch(() => {});
      }
    }

    function play(text) {
      if (!ctx) return;
      unlock();
      const now = ctx.currentTime;

      const h = hashString(text);
      const baseMidi = 44 + (h % 20);
      const scale = [0, 3, 5, 7, 10]; // minor-ish
      const chord = [
        baseMidi + scale[(h >>> 3) % scale.length],
        baseMidi + 12 + scale[(h >>> 7) % scale.length],
        baseMidi + 19 + scale[(h >>> 11) % scale.length],
      ];

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.35, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      g.connect(master);

      const types = ["sine", "triangle", "sine"];
      chord.forEach((m, i) => {
        const o = ctx.createOscillator();
        o.type = /** @type {OscillatorType} */ (types[i % types.length]);
        const f = 440 * Math.pow(2, (m - 69) / 12);
        o.frequency.setValueAtTime(f, now);
        o.detune.setValueAtTime(((h % 17) - 8) * 2, now);
        o.connect(g);
        o.start(now + i * 0.01);
        o.stop(now + 0.62);
      });
    }

    return { ok: true, play, unlock };
  }

  function render() {
    shelfEl.innerHTML = "";
    const n = items.length;
    countEl.textContent = `${n} spine${n === 1 ? "" : "s"}`;
    if (hintEl) hintEl.style.display = n ? "none" : "block";

    items.forEach((it) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "spine";
      btn.setAttribute("role", "listitem");
      btn.setAttribute("title", it.text);

      btn.style.width = `${spineWidth(it.text)}px`;
      btn.style.background = `color-mix(in oklab, ${it.color}, rgba(255,255,255,0.05) 35%)`;
      btn.style.borderColor = "rgba(255,255,255,0.18)";

      const span = document.createElement("span");
      span.className = "spineText";
      span.textContent = it.text;
      btn.appendChild(span);

      btn.addEventListener("pointerdown", () => {
        if (!muted) {
          const a = ensureAudio();
          a.unlock();
          if (a.ok) a.play(it.text);
        }
        nudge(it.id);
      });

      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          btn.click();
        }
      });

      shelfEl.appendChild(btn);
    });
  }

  function addFromInput() {
    const raw = input.value;
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) {
      statusText.textContent = "Type something first.";
      return;
    }
    const it = {
      id: cryptoId(),
      text: text.slice(0, 64),
      createdAt: Date.now(),
      seed: Math.random(),
      color: colorFromText(text),
    };
    items.unshift(it);
    input.value = "";
    save();
    render();
    statusText.textContent = "Added.";
  }

  function clearAll() {
    items = [];
    save();
    render();
    statusText.textContent = "Cleared.";
  }

  function nudge(id) {
    const idx = items.findIndex((x) => x.id === id);
    if (idx <= 0) return;
    const [it] = items.splice(idx, 1);
    items.unshift(it);
    save();
    render();
  }

  function reshelfOnce() {
    if (items.length < 3) return;
    const t = Math.floor(Date.now() / 9000);
    const a = (hashString(String(t) + ":a") % items.length) | 0;
    const b = (a + 1 + (hashString(String(t) + ":b") % (items.length - 1))) % items.length;
    const tmp = items[a];
    items[a] = items[b];
    items[b] = tmp;
    save();
    render();
    statusText.textContent = "Reshelved.";
  }

  addBtn.addEventListener("click", addFromInput);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addFromInput();
  });

  muteBtn.addEventListener("click", () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (!nextMuted) {
      const a = ensureAudio();
      a.unlock();
      if (!a.ok) {
        setMuted(true);
        statusText.textContent = "Sound is not available here.";
      }
    }
  });

  clearBtn.addEventListener("click", clearAll);

  // Start muted so audio never surprises anyone.
  setMuted(true);
  render();

  // The shelf quietly changes its mind.
  reshelfTimer = window.setInterval(() => {
    try {
      reshelfOnce();
    } catch {
      // ignore
    }
  }, 10000);

  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && reshelfTimer) {
      window.clearInterval(reshelfTimer);
      reshelfTimer = undefined;
    }
    if (document.visibilityState === "visible" && !reshelfTimer) {
      reshelfTimer = window.setInterval(reshelfOnce, 10000);
    }
  });
})();
