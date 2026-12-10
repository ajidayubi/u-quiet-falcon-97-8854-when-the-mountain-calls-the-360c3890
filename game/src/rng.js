// Seeded randomness for When the Mountain Calls.
// One seed string decides the whole pass: the quest, the nine regions,
// where the gear lies and what hunts in them. Same seed, same mountain.

// Hash a seed string ("MOUNTAIN-7", "12345", anything) into a uint32.
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text || 'MOUNTAIN');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// A small fast PRNG (mulberry32). Deterministic across browsers, which is
// what makes a seed shareable and a screenshot reproducible.
export function makeRng(seedText) {
  let a = hashSeed(seedText);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    // Integer in [lo, hi], inclusive.
    int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    // True with probability p.
    chance(p) { return next() < p; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    // A child stream for one region / one system, so adding a feature to
    // region 3 never reshuffles region 7.
    fork(label) { return makeRng(String(seedText) + '::' + label); },
  };
}

// A readable default seed for a fresh run, e.g. "PASS-4812".
export function randomSeedText() {
  return 'PASS-' + Math.floor(1000 + Math.random() * 9000);
}
