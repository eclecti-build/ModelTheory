/* eslint-disable no-restricted-globals */
const corpus = [
  "for all x in X",
  "there exists y",
  "assume toward a contradiction",
  "let f be a map",
  "consider a structure M",
  "in a saturated model",
  "by compactness",
  "by induction on n",
  "take a type p",
  "choose a witness",
  "extend to an automorphism",
  "fix parameters",
  "in the language L",
  "a definable set",
  "a generic point",
  "an elementary submodel",
  "a finite diagram",
  "a consistent theory",
  "a partial isomorphism",
  "a back-and-forth",
  "the remainder is routine",
  "this forces stability",
  "this fails in general",
  "up to equivalence",
  "uniformly in i",
  "with probability one",
  "in the limit",
];

function randInt(n) {
  return Math.floor(Math.random() * n);
}

function pick(arr) {
  return arr[randInt(arr.length)];
}

function titleCase(s) {
  if (!s) return s;
  return s[0].toUpperCase() + s.slice(1);
}

function generateStatement() {
  const a = pick(corpus);
  const b = pick(corpus);
  const c = pick(corpus);
  const glue = Math.random() < 0.5 ? ", " : "; ";
  const tail = Math.random() < 0.33 ? "." : "";
  const raw = `${titleCase(a)}${glue}${b}${glue}${c}${tail}`;
  return raw.replace(/\s+/g, " ").trim();
}

self.onmessage = (e) => {
  const msg = e?.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "generate") {
    const count = Math.max(1, Math.min(20, Number(msg.count ?? 1) || 1));
    const out = Array.from({ length: count }, () => generateStatement());
    self.postMessage({ type: "generated", id: msg.id ?? null, out });
  }
};

