/* Rewrite worker. Keeps the UI responsive. */

self.onmessage = (e) => {
  const data = e.data || {};
  const id = data.id;
  const source = typeof data.source === "string" ? data.source : "";
  const rules = data.rules && typeof data.rules === "object" ? data.rules : {};
  const limit = Number.isFinite(data.limit) ? Math.max(0, Math.floor(data.limit)) : 200000;

  try {
    const out = [];
    let len = 0;
    let truncated = false;

    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      const rep = Object.prototype.hasOwnProperty.call(rules, ch) ? String(rules[ch]) : ch;
      const nextLen = len + rep.length;
      if (nextLen > limit) {
        truncated = true;
        break;
      }
      out.push(rep);
      len = nextLen;
    }

    self.postMessage({
      id,
      ok: true,
      result: out.join(""),
      length: len,
      truncated,
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? String(err.message) : "Worker error",
    });
  }
};
