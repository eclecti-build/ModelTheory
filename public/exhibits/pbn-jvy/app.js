/* Version 2: small model finder with four-valued bits (true, false). */
(() => {
  const rulesRoot = document.getElementById("rules");
  const worldsRoot = document.getElementById("worlds");
  const focusRoot = document.getElementById("focus");
  const countText = document.getElementById("countText");
  const hintText = document.getElementById("hintText");
  const meterFill = document.getElementById("meterFill");
  const rerollBtn = document.getElementById("reroll");
  const clearBtn = document.getElementById("clear");
  const pinBtn = document.getElementById("pin");
  const unpinBtn = document.getElementById("unpin");
  if (!rulesRoot || !worldsRoot || !focusRoot || !countText || !hintText || !meterFill || !rerollBtn || !clearBtn || !pinBtn || !unpinBtn) return;

  const STORAGE_KEY = "pbn-jvy.smallWorlds.v1";

  const words = [
    "salt",
    "moss",
    "window",
    "coin",
    "rope",
    "mirror",
    "kite",
    "thunder",
    "paper",
    "glove",
    "hush",
    "brass",
    "lantern",
    "stone",
    "tea",
    "ink",
    "feather",
    "needle",
    "sleep",
    "brine",
    "cinder",
    "plum",
    "chalk",
    "reed",
    "bell",
    "sap",
    "smoke",
    "sugar",
    "map",
    "fern",
    "wire",
    "glass",
  ];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function save(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function pick3(seed) {
    const pool = words.slice();
    const out = [];
    let s = seed >>> 0;
    for (let i = 0; i < 3; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const idx = s % pool.length;
      out.push(pool[idx]);
      pool.splice(idx, 1);
    }
    return out;
  }

  function makeAllWorlds() {
    const out = [];
    for (let bits = 0; bits < 64; bits++) {
      const t = [0, 1, 2].map((i) => Boolean(bits & (1 << i)));
      const f = [0, 1, 2].map((i) => Boolean(bits & (1 << (i + 3))));
      out.push({ bits, t, f });
    }
    return out;
  }

  function labelOf(t, f) {
    if (t && f) return "both";
    if (!t && !f) return "neither";
    if (t) return "true";
    return "false";
  }

  function makeRules() {
    const r = [
      {
        id: "noBoth",
        name: "No both",
        desc: "Nothing can be true and false at once.",
        test: (w) => !(w.t[0] && w.f[0]) && !(w.t[1] && w.f[1]) && !(w.t[2] && w.f[2]),
      },
      {
        id: "noNeither",
        name: "No neither",
        desc: "Everything must be true or false (or both).",
        test: (w) => (w.t[0] || w.f[0]) && (w.t[1] || w.f[1]) && (w.t[2] || w.f[2]),
      },
      {
        id: "someTrue",
        name: "At least one true",
        desc: "Some word is true.",
        test: (w) => w.t[0] || w.t[1] || w.t[2],
      },
      {
        id: "someFalse",
        name: "At least one false",
        desc: "Some word is false.",
        test: (w) => w.f[0] || w.f[1] || w.f[2],
      },
      {
        id: "pMatchesQ",
        name: "First matches second",
        desc: "The first word copies the second, true and false.",
        test: (w) => w.t[0] === w.t[1] && w.f[0] === w.f[1],
      },
      {
        id: "pImpliesQ",
        name: "First implies second",
        desc: "If the first is true, the second is true.",
        test: (w) => !(w.t[0] && !w.t[1]),
      },
      {
        id: "qImpliesR",
        name: "Second implies third",
        desc: "If the second is true, the third is true.",
        test: (w) => !(w.t[1] && !w.t[2]),
      },
      {
        id: "oneContradiction",
        name: "One contradiction exists",
        desc: "Some word is both true and false.",
        test: (w) => (w.t[0] && w.f[0]) || (w.t[1] && w.f[1]) || (w.t[2] && w.f[2]),
      },
    ];
    return r;
  }

  const allWorlds = makeAllWorlds();
  const rules = makeRules();

  const initial = load();
  const state = {
    seed: typeof initial?.seed === "number" ? initial.seed : (Date.now() ^ (Math.random() * 1e9)) >>> 0,
    names: Array.isArray(initial?.names) && initial.names.length === 3 ? initial.names.map(String) : pick3((Date.now() >>> 0) ^ 0xa3b1c2d3),
    on: Object.fromEntries(rules.map((r) => [r.id, Boolean(initial?.on?.[r.id])])),
    focusBits: typeof initial?.focusBits === "number" ? initial.focusBits : null,
    pinnedBits: typeof initial?.pinnedBits === "number" ? initial.pinnedBits : null,
  };

  function persist() {
    save({
      seed: state.seed,
      names: state.names,
      on: state.on,
      focusBits: state.focusBits,
      pinnedBits: state.pinnedBits,
    });
  }

  function filteredWorlds() {
    return allWorlds.filter((w) => {
      for (const r of rules) {
        if (state.on[r.id] && !r.test(w)) return false;
      }
      return true;
    });
  }

  function hintFor(count) {
    if (count === 0) return "No worlds left.";
    if (count === 1) return "One world left.";
    if (count <= 4) return "Almost pinned down.";
    if (count >= 56) return "Almost anything goes.";
    return "";
  }

  function worldCard(w, selected) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "card";
    el.setAttribute("aria-selected", selected ? "true" : "false");
    el.addEventListener("click", () => {
      state.focusBits = w.bits;
      persist();
      render();
    });

    const names = document.createElement("div");
    names.className = "names";

    for (let i = 0; i < 3; i++) {
      const n = document.createElement("div");
      n.className = "name";

      const label = document.createElement("div");
      label.className = "name__label";
      label.textContent = state.names[i];

      const lights = document.createElement("div");
      lights.className = "lights";

      const lt = document.createElement("div");
      lt.className = `lamp ${w.t[i] ? "on t" : "t"}`;
      lt.textContent = "T";

      const lf = document.createElement("div");
      lf.className = `lamp ${w.f[i] ? "on f" : "f"}`;
      lf.textContent = "F";

      lights.appendChild(lt);
      lights.appendChild(lf);
      n.appendChild(label);
      n.appendChild(lights);
      names.appendChild(n);
    }

    const stamp = document.createElement("div");
    stamp.className = "stamp";
    const dot = document.createElement("div");
    dot.className = "dot";
    const hasBoth = (w.t[0] && w.f[0]) || (w.t[1] && w.f[1]) || (w.t[2] && w.f[2]);
    const hasNeither = (!w.t[0] && !w.f[0]) || (!w.t[1] && !w.f[1]) || (!w.t[2] && !w.f[2]);
    if (hasBoth && hasNeither) dot.className = "dot bad";
    else if (hasBoth || hasNeither) dot.className = "dot";
    else dot.className = "dot good";

    const txt = document.createElement("div");
    txt.className = "muted";
    txt.textContent = hasBoth ? (hasNeither ? "mixed" : "has both") : hasNeither ? "has neither" : "plain";
    stamp.appendChild(dot);
    stamp.appendChild(txt);

    el.appendChild(names);
    el.appendChild(stamp);
    return el;
  }

  function focusView(w) {
    const wrap = document.createElement("div");
    wrap.className = "focus";

    const isPinned = state.pinnedBits === w.bits;
    const top = document.createElement("div");
    top.className = "stamp";
    const dot = document.createElement("div");
    dot.className = isPinned ? "dot good" : "dot";
    const txt = document.createElement("div");
    txt.textContent = isPinned ? "Pinned" : "Not pinned";
    top.appendChild(dot);
    top.appendChild(txt);
    wrap.appendChild(top);

    for (let i = 0; i < 3; i++) {
      const p = document.createElement("p");
      const name = state.names[i];
      const lbl = labelOf(w.t[i], w.f[i]);
      p.textContent = `${name} is ${lbl}.`;
      wrap.appendChild(p);
    }

    const p2 = document.createElement("p");
    const onCount = rules.filter((r) => state.on[r.id]).length;
    p2.textContent = onCount === 0 ? "No rules picked." : `${onCount} rule${onCount === 1 ? "" : "s"} picked.`;
    wrap.appendChild(p2);

    return wrap;
  }

  function renderRules() {
    rulesRoot.textContent = "";
    for (const r of rules) {
      const row = document.createElement("label");
      row.className = "rule";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = Boolean(state.on[r.id]);
      box.addEventListener("change", () => {
        state.on[r.id] = box.checked;
        persist();
        render();
      });

      const text = document.createElement("div");
      const name = document.createElement("div");
      name.className = "rule__name";
      name.textContent = r.name;
      const desc = document.createElement("div");
      desc.className = "rule__desc";
      desc.textContent = r.desc;
      text.appendChild(name);
      text.appendChild(desc);

      row.appendChild(box);
      row.appendChild(text);
      rulesRoot.appendChild(row);
    }
  }

  function renderWorlds(list) {
    worldsRoot.textContent = "";
    const max = 30;
    const shown = list.slice(0, max);
    const selectedBits = state.focusBits;

    for (const w of shown) {
      worldsRoot.appendChild(worldCard(w, selectedBits === w.bits));
    }

    if (list.length > max) {
      const more = document.createElement("div");
      more.className = "muted";
      more.textContent = `Showing ${max} of ${list.length}. Tighten the rules to see fewer.`;
      worldsRoot.appendChild(more);
    }
  }

  function renderFocus(list) {
    const bits = state.focusBits ?? state.pinnedBits;
    const w = list.find((x) => x.bits === bits) || null;
    focusRoot.textContent = "";

    if (!w) {
      const m = document.createElement("div");
      m.className = "muted";
      m.textContent = list.length === 0 ? "No world to focus on." : "No world picked yet.";
      focusRoot.appendChild(m);
      pinBtn.disabled = true;
      unpinBtn.disabled = state.pinnedBits == null;
      return;
    }

    focusRoot.appendChild(focusView(w));
    pinBtn.disabled = false;
    unpinBtn.disabled = state.pinnedBits == null;
  }

  function renderMeter(list) {
    const n = list.length;
    countText.textContent = `${n} world${n === 1 ? "" : "s"}`;
    hintText.textContent = hintFor(n);
    const pct = (n / 64) * 100;
    meterFill.style.width = `${clamp(pct, 0, 100).toFixed(1)}%`;
  }

  function render() {
    renderRules();
    const list = filteredWorlds();
    renderMeter(list);
    renderWorlds(list);
    renderFocus(list);
  }

  rerollBtn.addEventListener("click", () => {
    state.seed = (state.seed * 1664525 + 1013904223) >>> 0;
    state.names = pick3(state.seed);
    persist();
    render();
  });

  clearBtn.addEventListener("click", () => {
    for (const r of rules) state.on[r.id] = false;
    state.focusBits = null;
    persist();
    render();
  });

  pinBtn.addEventListener("click", () => {
    if (state.focusBits == null) return;
    state.pinnedBits = state.focusBits;
    persist();
    render();
  });

  unpinBtn.addEventListener("click", () => {
    state.pinnedBits = null;
    persist();
    render();
  });

  render();
})();
