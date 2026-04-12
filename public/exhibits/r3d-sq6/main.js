/* Truth Table Rain v1 */
(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const $env = document.getElementById("env");
  const $spawn = document.getElementById("spawn");
  const $burst = document.getElementById("burst");
  const $showEnv = document.getElementById("showEnv");
  const $sound = document.getElementById("sound");

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let dpr = DPR();
  let w = 0;
  let h = 0;
  let running = true;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const COLORS = {
    bg: "#070a12",
    t: "rgba(126, 217, 156, .92)",
    f: "rgba(255, 122, 122, .92)",
    ink: "rgba(255,255,255,.88)",
    faint: "rgba(255,255,255,.18)",
  };

  const vars = ["p", "q", "r"];
  const ops = [
    { k: "not", w: 1 },
    { k: "and", w: 2 },
    { k: "or", w: 2 },
    { k: "imp", w: 1 },
    { k: "iff", w: 1 },
  ];

  function weightedPick(items) {
    const total = items.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * total;
    for (const it of items) {
      r -= it.w;
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }

  function genAst(depth = 0) {
    const stop = depth > 3 ? 0.7 : depth > 2 ? 0.45 : 0.2;
    if (Math.random() < stop) return { t: "var", v: pick(vars) };

    const op = weightedPick(ops).k;
    if (op === "not") return { t: "not", a: genAst(depth + 1) };
    return { t: op, a: genAst(depth + 1), b: genAst(depth + 1) };
  }

  function evalAst(ast, env) {
    switch (ast.t) {
      case "var":
        return !!env[ast.v];
      case "not":
        return !evalAst(ast.a, env);
      case "and":
        return evalAst(ast.a, env) && evalAst(ast.b, env);
      case "or":
        return evalAst(ast.a, env) || evalAst(ast.b, env);
      case "imp": {
        const A = evalAst(ast.a, env);
        const B = evalAst(ast.b, env);
        return (!A) || B;
      }
      case "iff": {
        const A = evalAst(ast.a, env);
        const B = evalAst(ast.b, env);
        return A === B;
      }
      default:
        return false;
    }
  }

  function astToText(ast) {
    switch (ast.t) {
      case "var":
        return ast.v;
      case "not":
        return "¬" + wrap(ast.a, "not");
      case "and":
        return `${wrap(ast.a, "and")} ∧ ${wrap(ast.b, "and")}`;
      case "or":
        return `${wrap(ast.a, "or")} ∨ ${wrap(ast.b, "or")}`;
      case "imp":
        return `${wrap(ast.a, "imp")} → ${wrap(ast.b, "imp")}`;
      case "iff":
        return `${wrap(ast.a, "iff")} ↔ ${wrap(ast.b, "iff")}`;
      default:
        return "?";
    }
  }

  function prec(kind) {
    // Higher means binds tighter
    switch (kind) {
      case "not":
        return 5;
      case "and":
        return 4;
      case "or":
        return 3;
      case "imp":
        return 2;
      case "iff":
        return 1;
      case "var":
        return 6;
      default:
        return 0;
    }
  }

  function wrap(child, parentKind) {
    const ct = child.t === "var" ? "var" : child.t;
    const needs = prec(ct) < prec(parentKind);
    const s = astToText(child);
    return needs ? `(${s})` : s;
  }

  function newEnv() {
    const env = {};
    for (const v of vars) env[v] = Math.random() < 0.5;
    return env;
  }

  function envText(env) {
    return vars.map((v) => `${v}=${env[v] ? "T" : "F"}`).join("  ");
  }

  let env = newEnv();
  let drops = [];

  function resize() {
    dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "alphabetic";
  }

  function spawnOne(x, y) {
    const ast = genAst(0);
    const txt = astToText(ast);
    const val = evalAst(ast, env);
    const size = rand(16, 28);
    drops.push({
      x: x ?? rand(40, w - 40),
      y: y ?? -20,
      vy: rand(40, 140),
      drift: rand(-16, 16),
      rot: rand(-0.12, 0.12),
      t: 0,
      txt,
      val,
      size,
      life: rand(7.5, 12.0),
    });
    tick(val);
  }

  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio = new AC();
    return audio;
  }

  function tick(val) {
    if (!$sound.checked) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = val ? rand(620, 780) : rand(230, 320);
    const now = ac.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.10);
    o.connect(g).connect(ac.destination);
    o.start(now);
    o.stop(now + 0.12);
  }

  function clear() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawGrid(t) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = COLORS.faint;
    ctx.lineWidth = 1;
    const step = clamp(Math.min(w, h) / 10, 54, 110);
    ctx.beginPath();
    for (let x = (t * 18) % step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (t * 12) % step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDrop(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);

    const color = d.val ? COLORS.t : COLORS.f;
    ctx.font = `700 ${d.size}px ui-sans-serif, system-ui`;
    const m = ctx.measureText(d.txt);

    ctx.globalAlpha = 0.15;
    ctx.fillStyle = "#000";
    ctx.fillRect(-m.width / 2 - 12, -d.size - 10, m.width + 24, d.size + 18);

    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.fillText(d.txt, -m.width / 2, 0);

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 ${Math.max(11, d.size * 0.52)}px ui-sans-serif, system-ui`;
    const label = d.val ? "T" : "F";
    ctx.fillText(label, m.width / 2 + 10, 0);
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    clear();
    drawGrid(now / 1000);

    if (running) {
      for (const d of drops) {
        d.t += dt;
        d.y += d.vy * dt;
        d.x += d.drift * dt;
        d.rot += (d.drift * 0.0008) * (d.val ? 1 : -1);
      }
      drops = drops.filter((d) => d.t < d.life && d.y < h + 120);
      if (Math.random() < 0.08) spawnOne();
    }

    for (const d of drops) drawDrop(d);
    requestAnimationFrame(frame);
  }

  function refreshEnv() {
    $env.textContent = `Assignment: ${envText(env)}.`;
    $env.style.display = $showEnv.checked ? "block" : "none";
  }

  function resetEnv() {
    env = newEnv();
    refreshEnv();
  }

  function burst(n = 10) {
    for (let i = 0; i < n; i++) spawnOne(rand(40, w - 40), rand(-60, 20));
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX ?? rect.left + rect.width / 2) - rect.left;
    const y = (ev.clientY ?? rect.top + rect.height / 2) - rect.top;
    return { x, y };
  }

  function onClick(ev) {
    const p = pointerPos(ev);
    spawnOne(p.x, p.y);
    if (Math.random() < 0.25) resetEnv();
  }

  window.addEventListener("resize", () => {
    resize();
    refreshEnv();
  });

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture?.(ev.pointerId);
    onClick(ev);
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      running = !running;
    } else if (ev.key.toLowerCase() === "r") {
      resetEnv();
    } else if (ev.key.toLowerCase() === "b") {
      burst(14);
    }
  });

  $spawn.addEventListener("click", () => spawnOne(rand(40, w - 40), rand(30, 80)));
  $burst.addEventListener("click", () => burst(14));
  $showEnv.addEventListener("change", refreshEnv);
  $sound.addEventListener("change", () => {
    if ($sound.checked) ensureAudio();
  });

  resize();
  refreshEnv();
  clear();
  burst(8);
  requestAnimationFrame(frame);
})();
