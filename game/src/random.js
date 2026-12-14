// A tiny deterministic RNG (mulberry32) so battles, tests and screenshots
// are reproducible from a seed. The engine keeps the state in a plain
// object so a battle can be cloned or replayed exactly.

export function makeRng(seed) {
  return { s: (seed >>> 0) || 1 };
}

export function nextFloat(rng) {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Integer in [0, n).
export function nextInt(rng, n) {
  return Math.floor(nextFloat(rng) * n);
}

// A percentage roll: true with `chance` percent probability.
export function rollPct(rng, chance) {
  return nextFloat(rng) * 100 < chance;
}

export function pick(rng, list) {
  return list[nextInt(rng, list.length)];
}

// Shuffle a copy of the list; the original is left alone.
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Hash a string seed ("ember-3") into a number, for ?seed= links.
export function seedFromString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
