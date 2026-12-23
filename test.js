// Checks the shipped damage maps against the JavaScript that paints the faces. Run: node test.js
const fs = require("fs"), assert = require("assert");
new Function(fs.readFileSync(`${__dirname}/src/core.js`, "utf8") + ";Object.assign(globalThis,{TENSORS,shape,lost,DEAD})")();
for (const n of ["pip", "soot", "volt", "boo", "gulp"]) {
  const j = JSON.parse(fs.readFileSync(`${__dirname}/data/${n}.json`)), raw = Uint8Array.from(Buffer.from(j.raw, "base64")), damage = Buffer.from(j.damage, "base64");
  assert.equal(raw.length, TENSORS.reduce((a, b) => a + b + 4, 0));
  assert.equal(damage.length, raw.length * 8);
  const before = shape(raw), fatal = [], harmless = damage.filter(v => v < 2.55).length;
  let worst = 0;
  const check = b => {
    const r = raw.slice();
    r[b >> 3] ^= 1 << (b & 7);
    const now = lost(before, shape(r));
    worst = Math.max(worst, Math.abs(now - damage[b] / 255));
    return now;
  };
  for (let b = 0; b < damage.length; b++) if (damage[b] >= DEAD * 255) fatal.push(b);
  for (const b of fatal) assert(check(b) > DEAD - 0.05, `${n}: bit ${b} should be fatal`);
  for (let b = 7; b < damage.length; b += 61) check(b); // and a spread of ordinary bits
  // Python and JavaScript add in a different order, and a brain full of huge numbers magnifies that, so allow a little.
  assert(worst < 0.05, `${n}: damage map is off by ${worst}`);
  let o = 0; const scale = new Set(); // which fatal bits sit in a scale number?
  for (const t of TENSORS) { for (let i = 0; i < 32; i++) scale.add(o * 8 + i); o += t + 4; }
  console.log(`${n}: ${damage.length} bits, ${fatal.length} fatal (${fatal.filter(b => scale.has(b)).length} in scale numbers), ${Math.round(harmless / damage.length * 100)}% cost it under 1% of its face. Map agrees to ${(worst * 100).toFixed(1)} points.`);
}
