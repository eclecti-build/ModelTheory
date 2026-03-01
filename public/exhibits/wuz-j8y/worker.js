/* eslint-disable no-restricted-globals */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function fmt(n) {
  return (Math.round(n * 10) / 10).toString();
}

function pathForRibbon(r, t) {
  const pts = Math.max(60, Math.min(260, r.points | 0));
  const phase = r.phase || 0;
  const twist = r.twist || 0;

  const fx = clamp(r.fx || 3, 1, 12);
  const fy = clamp(r.fy || 2, 1, 12);
  const ax = clamp(r.ax || 180, 20, 600);
  const ay = clamp(r.ay || 120, 20, 600);

  const cx = r.cx || 500;
  const cy = r.cy || 350;

  const bendX = clamp(r.bendX || 0, -1.2, 1.2);
  const bendY = clamp(r.bendY || 0, -1.2, 1.2);

  const wobbleA = 0.12 + 0.08 * Math.sin(t * 0.00023 + twist);
  const wobbleB = 0.10 + 0.06 * Math.cos(t * 0.00019 + twist * 1.7);

  let d = "";
  for (let i = 0; i < pts; i++) {
    const u = i / (pts - 1);
    const ang = u * Math.PI * 2;

    const bendU = (u - 0.5);
    const bend = bendU * bendU * bendU;

    const x =
      cx +
      ax *
        (Math.sin(fx * ang + phase + 0.7 * Math.sin(t * 0.00031 + twist)) +
          wobbleA * Math.sin((fx + 1) * ang - phase * 0.55)) +
      bendX * bend * 520;

    const y =
      cy +
      ay *
        (Math.cos(fy * ang + phase * 1.1 + 0.6 * Math.cos(t * 0.00027 + twist)) +
          wobbleB * Math.sin((fy + 2) * ang + phase * 0.6)) +
      bendY * bend * 420;

    if (i === 0) d += `M ${fmt(x)} ${fmt(y)}`;
    else d += ` L ${fmt(x)} ${fmt(y)}`;
  }
  return d;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || msg.type !== "frame") return;

  const t = msg.t || 0;
  const ribbons = Array.isArray(msg.ribbons) ? msg.ribbons : [];

  const paths = ribbons.map((r) => ({
    id: r.id,
    d: pathForRibbon(r, t),
    strokeWidth: r.strokeWidth,
  }));

  self.postMessage({ type: "frame", paths });
};

