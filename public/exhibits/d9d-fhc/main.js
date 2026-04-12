(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const receiptEl = $("#receipt");
  const paperEl = $("#paper");
  const drawerEl = $("#drawer");
  const btnNew = $("#new");
  const btnPrint = $("#print");
  const btnSound = $("#sound");

  const STORAGE_KEY = "d9d-fhc.drawer.v1";

  const state = {
    printing: false,
    sound: false,
    audio: null,
    day: null,
    cursor: 0,
    strikes: new Set(),
    lastStep: 0,
  };

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }
  function sfc32(a, b, c, d) {
    return () => {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }
  function makeRng(seedText) {
    const h = xmur3(seedText);
    return sfc32(h(), h(), h(), h());
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function padRight(s, n) {
    s = String(s);
    if (s.length >= n) return s;
    return s + " ".repeat(n - s.length);
  }

  function money(cents) {
    const sign = cents < 0 ? "-" : "";
    const v = Math.abs(cents);
    const d = Math.floor(v / 100);
    const c = v % 100;
    return `${sign}$${d}.${String(c).padStart(2, "0")}`;
  }

  function nowStamp() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${da} ${hh}:${mm}`;
  }

  function makeDay(seedText) {
    const rng = makeRng(seedText);

    const stores = [
      "LATE LIGHT MART",
      "SECONDHAND HOUR",
      "TINY WEATHER SHOP",
      "NEARBY NOISES",
      "POCKET ERRANDS",
      "UNUSED AFTERNOON",
      "KETTLE & CO.",
      "FIFTH FLOOR GROCERY",
    ];

    const itemA = [
      "Three quiet minutes",
      "A message you did not send",
      "Warm mug in both hands",
      "Shoe lace retied",
      "Doorway pause",
      "Looking out the window",
      "Almost a decision",
      "A small apology",
      "Keys checked twice",
      "Towel still damp",
      "Stairwell echo",
      "Pocket lint, sorted",
      "A second breath",
      "Paper receipt kept",
      "A song in the next room",
      "Late bus patience",
    ];
    const itemB = [
      "for no reason",
      "in the kitchen light",
      "behind your teeth",
      "while the kettle thinks",
      "at the edge of sleep",
      "that felt too honest",
      "until it passed",
      "with a soft shrug",
      "before you remembered",
      "to prove you were there",
      "and then you moved on",
      "like it was normal",
    ];

    const taxes = ["CITY", "SUNDAY", "SMALL TALK", "DUST", "WIND"];
    const tender = ["CARD", "CASH", "COINS", "GIFT", "IOU"];

    const lineCount = 10 + Math.floor(rng() * 10);
    const lines = [];
    const prices = [];

    for (let i = 0; i < lineCount; i++) {
      const left = `${pick(rng, itemA)} ${pick(rng, itemB)}`;
      const base = 35 + Math.floor(rng() * 460);
      const swing = rng() < 0.14 ? Math.floor(rng() * 900) : 0;
      const cents = base + swing;
      lines.push(left);
      prices.push(cents);
    }

    const store = pick(rng, stores);
    const taxName = pick(rng, taxes);
    const tenderName = pick(rng, tender);
    const taxRate = 0.04 + rng() * 0.06;

    return {
      seedText,
      stamp: nowStamp(),
      store,
      taxName,
      tenderName,
      taxRate,
      lines,
      prices,
    };
  }

  function computeTotals(day, strikesSet) {
    let sub = 0;
    for (let i = 0; i < day.prices.length; i++) {
      if (strikesSet.has(i)) continue;
      sub += day.prices[i];
    }
    const tax = Math.round(sub * day.taxRate);
    const total = sub + tax;
    return { sub, tax, total };
  }

  function renderReceipt() {
    const day = state.day;
    if (!day) return;

    const width = 36;
    const sep = "-".repeat(width);
    const head = [
      day.store,
      `TIME: ${day.stamp}`,
      sep,
      `ITEM${" ".repeat(23)}AMT`,
      sep,
    ];

    const body = [];
    for (let i = 0; i < day.lines.length; i++) {
      const printed = i < state.cursor;
      if (!printed) break;

      const left = day.lines[i];
      const amt = money(day.prices[i]);
      const leftTrim = left.length > 28 ? left.slice(0, 27) + "…" : left;
      const line = `${padRight(leftTrim, 29)}${padRight(amt, 7)}`;
      body.push(line);
    }

    const { sub, tax, total } = computeTotals(day, state.strikes);
    const foot = [
      sep,
      `${padRight("SUBTOTAL", 29)}${padRight(money(sub), 7)}`,
      `${padRight(`${day.taxName} TAX`, 29)}${padRight(money(tax), 7)}`,
      `${padRight("TOTAL", 29)}${padRight(money(total), 7)}`,
      sep,
      `${padRight(`PAID BY ${day.tenderName}`, 29)}${padRight(money(total), 7)}`,
      "",
      "Click lines to strike them out.",
      "Keep what you need. Leave the rest.",
    ];

    const all = head.concat(body).concat(foot);
    receiptEl.textContent = all.join("\n");

    // apply visual strike by rebuilding with spans after full print
    if (state.cursor >= day.lines.length) {
      const htmlLines = receiptEl.textContent.split("\n");
      const startItems = head.length;
      const endItems = startItems + day.lines.length;
      const rebuilt = [];
      for (let li = 0; li < htmlLines.length; li++) {
        const text = htmlLines[li];
        if (li >= startItems && li < endItems) {
          const idx = li - startItems;
          const cls = state.strikes.has(idx) ? "strike" : "";
          rebuilt.push(`<span data-i="${idx}" class="${cls}">${escapeHtml(text)}</span>`);
        } else {
          rebuilt.push(`<span>${escapeHtml(text)}</span>`);
        }
      }
      receiptEl.innerHTML = rebuilt.join("\n");
    } else {
      receiptEl.textContent = all.join("\n");
    }

    paperEl.scrollTop = paperEl.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function setPrinting(v) {
    state.printing = v;
    btnPrint.setAttribute("aria-pressed", String(v));
    btnPrint.textContent = v ? "Printing" : "Print";
    btnPrint.classList.toggle("btn-primary", !v);
  }

  function setSound(v) {
    state.sound = v;
    btnSound.setAttribute("aria-pressed", String(v));
    btnSound.textContent = v ? "Sound: on" : "Sound: off";
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    state.audio = new AC();
    return state.audio;
  }

  function tickSound() {
    if (!state.sound) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(820, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + 0.05);
  }

  function stepPrint(now) {
    if (!state.day) return;
    if (!state.printing) return;

    const base = 55;
    const accel = clamp01((state.cursor / Math.max(1, state.day.lines.length)) * 0.9);
    const ms = base - Math.floor(accel * 22);
    if (now - state.lastStep < ms) return;
    state.lastStep = now;

    if (state.cursor < state.day.lines.length) {
      state.cursor++;
      tickSound();
      renderReceipt();
    } else {
      setPrinting(false);
      saveToDrawer();
      renderDrawer();
    }
  }

  function newDay(seedText) {
    const seed = seedText || `${Date.now()}-${Math.random()}`;
    state.day = makeDay(seed);
    state.cursor = 0;
    state.strikes = new Set();
    state.lastStep = 0;
    setPrinting(false);
    renderReceipt();
  }

  function parseItemIndexFromClick(e) {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return null;
    const v = t.getAttribute("data-i");
    if (v == null) return null;
    const i = Number(v);
    if (!Number.isFinite(i)) return null;
    return i;
  }

  function toggleStrike(i) {
    if (!state.day) return;
    if (state.cursor < state.day.lines.length) return; // only after full print
    if (i < 0 || i >= state.day.lines.length) return;
    if (state.strikes.has(i)) state.strikes.delete(i);
    else state.strikes.add(i);
    renderReceipt();
    saveToDrawer(true);
    renderDrawer();
  }

  function getDrawer() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.slice(0, 6);
    } catch {
      return [];
    }
  }

  function setDrawer(arr) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(arr.slice(0, 6)));
    } catch {
      // ignore
    }
  }

  function saveToDrawer(onlyIfExists) {
    if (!state.day) return;
    const entry = {
      stamp: state.day.stamp,
      store: state.day.store,
      seedText: state.day.seedText,
      strikes: Array.from(state.strikes),
    };
    const list = getDrawer();
    const idx = list.findIndex((x) => x && x.seedText === entry.seedText);
    if (idx >= 0) {
      list[idx] = entry;
    } else if (!onlyIfExists) {
      list.unshift(entry);
    }
    setDrawer(list);
  }

  function loadEntry(entry) {
    newDay(entry.seedText);
    state.cursor = state.day.lines.length;
    state.strikes = new Set(entry.strikes || []);
    renderReceipt();
  }

  function renderDrawer() {
    const list = getDrawer();
    drawerEl.innerHTML = "";
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Empty drawer.";
      drawerEl.appendChild(p);
      return;
    }
    for (const entry of list) {
      const row = document.createElement("div");
      row.className = "chip";
      const meta = document.createElement("div");
      meta.className = "meta";
      const k = document.createElement("div");
      k.className = "k";
      k.textContent = entry.stamp;
      const v = document.createElement("div");
      v.className = "v";
      v.textContent = entry.store;
      meta.appendChild(k);
      meta.appendChild(v);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Load";
      b.addEventListener("click", () => loadEntry(entry));
      row.appendChild(meta);
      row.appendChild(b);
      drawerEl.appendChild(row);
    }
  }

  function bind() {
    btnNew.addEventListener("click", () => newDay());

    const press = () => {
      setPrinting(true);
      stepPrint(performance.now());
    };
    const release = () => setPrinting(false);

    btnPrint.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      press();
    });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);

    btnPrint.addEventListener("click", () => {
      // click toggles too, for keyboard users
      setPrinting(!state.printing);
    });

    btnSound.addEventListener("click", () => {
      setSound(!state.sound);
      if (state.sound) ensureAudio();
    });

    paperEl.addEventListener("click", (e) => {
      const i = parseItemIndexFromClick(e);
      if (i == null) return;
      toggleStrike(i);
    });

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "n") newDay();
      if (k === "p") setPrinting(!state.printing);
      if (k === "s") btnSound.click();
    });
  }

  function loop(now) {
    stepPrint(now);
    requestAnimationFrame(loop);
  }

  function init() {
    bind();
    renderDrawer();
    newDay("d9d-fhc-second");
    requestAnimationFrame(loop);
  }

  init();
})();

