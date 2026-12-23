// The creature's brain: read it out of raw memory, and paint with it.
// Runs on the page, inside the painting workers, and in Node for test.js.
const H = 28, IN = 6; // hidden width; inputs are x, y, gaze x, gaze y, blink, fear
const TENSORS = [H * IN, H, H * H, H, H * H, H, 3 * H, 3];

// Memory is eight tensors in a row. Each is a 4-byte float (the scale), then one signed byte per weight.
// Every weight the network uses is byte * scale.
function readBrain(raw) {
  const v = new DataView(raw.buffer, raw.byteOffset, raw.length), out = [];
  let o = 0;
  for (const n of TENSORS) {
    const scale = v.getFloat32(o, true), t = new Float64Array(n);
    for (let i = 0; i < n; i++) t[i] = v.getInt8(o + 4 + i) * scale;
    out.push(t);
    o += 4 + n;
  }
  return out;
}

// A quick sine for everyday numbers. A broken brain makes enormous ones, and those get the real thing.
function sine(x) {
  if (!(x < 1e5 && x > -1e5)) return Math.sin(x);
  let t = x * 0.15915494309189535;
  t -= Math.round(t);
  const y = t * (8 - 16 * Math.abs(t));
  return y * (0.775 + 0.225 * Math.abs(y));
}

// Paint rows from, from + step, ... of a size x size picture into rgba.
function paintRows(brain, pose, size, from, step, rgba, exact) {
  const [A, a, B, b, C, c, D, d] = brain, f = exact ? Math.sin : sine;
  const [gx, gy, blink, fear, bob = 0] = pose;
  const base = new Float64Array(H), p = new Float64Array(H), q = new Float64Array(H), r = new Float64Array(H);
  let k = 0;
  for (let row = from; row < size; row += step) {
    const y = 1 - (row + 0.5) / size * 2 - bob;
    for (let j = 0; j < H; j++) {
      const o = j * IN;
      base[j] = a[j] + A[o + 1] * y + A[o + 2] * gx + A[o + 3] * gy + A[o + 4] * blink + A[o + 5] * fear;
    }
    for (let col = 0; col < size; col++) {
      const x = (col + 0.5) / size * 2 - 1;
      for (let j = 0; j < H; j++) p[j] = f(base[j] + A[j * IN] * x);
      for (let j = 0, o = 0; j < H; j++) {
        let s = b[j];
        for (let i = 0; i < H; i++) s += B[o++] * p[i];
        q[j] = f(s);
      }
      for (let j = 0, o = 0; j < H; j++) {
        let s = c[j];
        for (let i = 0; i < H; i++) s += C[o++] * q[i];
        r[j] = f(s);
      }
      for (let j = 0, o = 0; j < 3; j++) {
        let s = d[j];
        for (let i = 0; i < H; i++) s += D[o++] * r[i];
        rgba[k++] = s * 255; // clamps to 0..255, and NaN becomes 0
      }
      rgba[k++] = 255;
    }
  }
}

// How much of the face is lost after a flip, from 0 to 1. The picture's overall tint is ignored, so a
// green tomato still counts as a tomato. A blank picture, noise or a photo negative counts as gone.
const POSES = [[0, 0, 0, 0], [0.8, 0.5, 0, 0], [-0.8, -0.5, 0, 0.5], [0, 0, 1, 1]];
const SAMPLE = 24, DEAD = 0.9;
function shape(raw) {
  const brain = readBrain(raw), n = SAMPLE * SAMPLE * 4, px = new Uint8ClampedArray(n * POSES.length);
  POSES.forEach((p, i) => paintRows(brain, p, SAMPLE, 0, 1, px.subarray(i * n, i * n + n), true));
  const mean = [0, 0, 0, 0], out = new Float64Array(px.length);
  px.forEach((v, i) => mean[i & 3] += v / (px.length / 4));
  let sum = 0;
  px.forEach((v, i) => sum += (out[i] = v - mean[i & 3]) ** 2);
  return sum > 1 ? out.map(v => v / Math.sqrt(sum)) : out.fill(0);
}
const lost = (before, after) => 1 - Math.max(0, before.reduce((s, v, i) => s + v * after[i], 0));
