const $ = id => document.getElementById(id);
const CAST = {
  pip: { name: "Pip", what: "a tomato", bg: "#F7C843", ink: "#2A1220" },
  soot: { name: "Soot", what: "a cat", bg: "#F7A1B5", ink: "#2B1838" },
  volt: { name: "Volt", what: "a robot", bg: "#C5B4F5", ink: "#24204A" },
  boo: { name: "Boo", what: "a ghost", bg: "#4A63D9", ink: "#FFFFFF" },
  gulp: { name: "Gulp", what: "a frog", bg: "#FF8F5E", ink: "#2B1A10" },
};
const ORDER = Object.keys(CAST);
const GRAVE = { bg: "#26242B", ink: "#F4EFE6" };
const COLS = 128, TRIES = 10;
const REACH = [24, 19, 15, 12, 9]; // how many squares away each creature can feel a fatal bit
const PARTS = ["layer 1", "layer 2", "layer 3", "the output layer"];
const NUMB = ["Didn't feel a thing.", "Nope.", "Was that supposed to hurt?", "I wasn't using that one."];
const OUCH = ["Ow.", "Hey!", "That tickled. Badly."];
const HURT = ["That one really hurt.", "I saw colours.", "Please don't do that again."];
const unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const esc = n => n.toLocaleString("en-US");
const pick = a => a[Math.floor(Math.random() * a.length)];

const done = {}; // creature -> flips it took
let G; // the round being played
let aim = null, pointer = [0, 0], fear = 0, gaze = [0, 0];

// ---------- a round ----------
function start(who) {
  const raw = unpack(BRAINS[who].raw), damage = unpack(BRAINS[who].damage);
  // Lay the tensors out in a random order, so the fatal bits are somewhere new each time.
  const blocks = [];
  let o = 0;
  TENSORS.forEach((n, i) => { blocks.push({ i, from: o, len: n + 4 }); o += n + 4; });
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  const total = raw.length * 8, bitAt = new Uint32Array(total); // square on the wall -> bit in the brain
  let k = 0;
  for (const b of blocks) for (let y = b.from; y < b.from + b.len; y++) for (let t = 7; t >= 0; t--) bitAt[k++] = y * 8 + t;
  const fatal = [];
  for (let s = 0; s < total; s++) if (damage[bitAt[s]] >= DEAD * 255) fatal.push(s);
  // Distance from every square to the nearest fatal one.
  const near = new Float32Array(total).fill(99);
  for (const f of fatal) {
    const fx = f % COLS, fy = Math.floor(f / COLS);
    for (let y = Math.max(0, fy - 24); y <= fy + 24; y++) for (let x = Math.max(0, fx - 24); x <= Math.min(COLS - 1, fx + 24); x++) {
      const s = y * COLS + x, d = Math.hypot(x - fx, y - fy);
      if (s < total && d < near[s]) near[s] = d;
    }
  }
  G = { who, raw, damage, bitAt, total, fatal, near, rows: Math.ceil(total / COLS), brain: raw, tried: new Map(), over: null, xray: 0, busy: false };
  aim = null; fear = 0;
  theme(CAST[who]);
  const c = CAST[who];
  say(`${c.name} is ${c.what}.`, `<p>It is also an AI. These ${esc(total)} bits are its whole brain, and ${fatal.length} of them kill it. Flip one.</p><p>${c.name} knows where they are. <b>Watch its face.</b></p>`);
  status();
  nav();
  drawWall();
}

function theme(c) {
  document.documentElement.style.setProperty("--bg", c.bg);
  document.documentElement.style.setProperty("--ink", c.ink);
}
function say(title, html, acts = []) {
  $("say").innerHTML = `<h2>${title}</h2>${html}`;
  if (!acts.length) return;
  const d = document.createElement("div");
  d.className = "acts";
  acts.forEach(([label, fn], i) => {
    const b = document.createElement(typeof fn === "string" ? "a" : "button");
    b.textContent = label;
    if (typeof fn === "string") { b.href = fn; b.target = "_blank"; b.rel = "noopener"; } else b.onclick = fn;
    if (!i) b.className = "main";
    d.append(b);
  });
  $("say").append(d);
}
function status() {
  const left = TRIES - G.tried.size;
  $("count").textContent = G.over ? `${G.fatal.length} fatal bits, lit up` : `${left} flip${left === 1 ? "" : "s"} left`;
  $("flip").hidden = !!G.over;
  $("flip").disabled = !aim;
}
function nav() {
  $("row").replaceChildren(...ORDER.map(w => {
    const b = document.createElement("button");
    b.textContent = CAST[w].name;
    if (w === G.who) b.setAttribute("aria-current", "true");
    if (w in done) { b.className = "dead"; b.setAttribute("aria-label", CAST[w].name + ", dead"); }
    b.onclick = () => start(w);
    return b;
  }));
}

// ---------- flipping ----------
function describe(bit) {
  const byte = bit >> 3, after = G.raw.slice();
  after[byte] ^= 1 << (bit & 7);
  let o = 0, i = 0;
  while (byte >= o + TENSORS[i] + 4) o += TENSORS[i++] + 4;
  const scale = byte < o + 4, at = r => {
    const v = new DataView(r.buffer);
    return scale ? v.getFloat32(o, true) : v.getInt8(byte) * v.getFloat32(o, true);
  };
  return { after, scale, part: PARTS[i >> 1], kind: i & 1 ? "biases" : "weights", was: G.raw[byte] >> (bit & 7) & 1, from: at(G.raw), to: at(after) };
}
// Written out in full, because the zeros are the point.
function long(v) {
  if (Number.isNaN(v)) return "not a number";
  if (!Number.isFinite(v)) return v < 0 ? "minus infinity" : "infinity";
  const a = Math.abs(v), sign = v < 0 ? "-" : "";
  if (a >= 1000) return sign + BigInt(Number(a.toPrecision(3))).toString().replace(/^(\d{3})(\d*)$/, (m, h, t) => h + "0".repeat(t.length)).replace(/\B(?=(\d{3})+$)/g, ",");
  if (!a) return "0";
  return sign + a.toFixed(Math.min(60, Math.max(0, 2 - Math.floor(Math.log10(a))))).replace(/\.?0+$/, "");
}

function flip() {
  if (!aim || G.over || G.busy) return;
  const s = aim[1] * COLS + aim[0];
  if (s >= G.total || G.tried.has(s)) return;
  const g = G, bit = g.bitAt[s], d = describe(bit), hit = g.damage[bit] / 255, c = CAST[g.who];
  g.tried.set(s, hit);
  g.brain = d.after;
  g.flipped = s;
  if (hit >= DEAD) return die(s, d, hit);
  g.busy = true;
  const left = Math.round((1 - hit) * 100);
  say(pick(hit < .01 ? NUMB : hit < .25 ? OUCH : HURT), `<p>Still ${left}% ${c.name}. ${left < 100 ? "It dies below 10%. " : ""}The bit is back where it was.</p>`);
  status();
  drawWall();
  setTimeout(() => {
    if (G !== g) return;
    g.brain = g.raw;
    g.busy = false;
    g.flipped = null;
    if (g.tried.size >= TRIES) {
      g.over = "survived";
      say(`${c.name} outlived you.`, `<p>Ten flips, none of them fatal. The ${g.fatal.length} that would have worked are lit up.</p>`, [["Try again", () => start(g.who)]]);
      reveal(g);
    }
    drawWall();
    status();
  }, hit < .01 ? 350 : 1300);
}

function die(s, d, hit) {
  const g = G, c = CAST[g.who], n = g.tried.size;
  g.over = "dead";
  g.death = { s, d, hit, n };
  done[g.who] = Math.min(n, done[g.who] ?? 99);
  theme(GRAVE);
  nav();
  const next = ORDER.find(w => !(w in done));
  const why = d.scale
    ? `It was part of the one number that sets the size of all the ${d.kind} in ${d.part}.`
    : `It was the ${d.kind === "biases" ? "bias" : "weight"} of one neuron in ${d.part}.`;
  const total = ORDER.reduce((a, w) => a + (done[w] || 0), 0);
  const tweet = "https://x.com/intent/post?text=" + encodeURIComponent(`I killed 5 AIs by flipping one bit in each. It took me ${total} tries.\n\nhttps://ayazai.github.io/bitter-end/`);
  say(next ? `${c.name} is dead.` : "All five are dead.",
    `<p>You turned one ${d.was} into a ${1 - d.was}. ${why}</p><p>It went from <span class="num">${long(d.from)}</span> to <span class="num">${long(d.to).replace(/,/g, ",<wbr>")}</span>.</p>` +
    (next ? "" : `<p>Five AIs, one bit each, ${total} tries.</p>`),
    next ? [[`Meet ${CAST[next].name}`, () => start(next)], ["Certificate", certificate], ["Revive", () => start(g.who)]]
      : [["Share on X", tweet], ["Certificate", certificate], ["Revive all", () => { for (const w in done) delete done[w]; start("pip"); }]]);
  status();
  drawWall();
  setTimeout(() => G === g && reveal(g), 1400);
}
function reveal(g) {
  const t0 = performance.now();
  (function step(t) {
    if (G !== g) return;
    g.xray = Math.min(1, Math.max(0, (t - t0) / 900));
    drawWall();
    if (g.xray < 1) requestAnimationFrame(step);
  })(t0);
}

// ---------- the wall of memory ----------
const wall = $("wall"), wctx = wall.getContext("2d");
const bitOf = s => { const b = G.bitAt[s]; return G.brain[b >> 3] >> (b & 7) & 1; };
let cell = 5;
function drawWall() {
  const w = Math.round(wall.clientWidth * devicePixelRatio);
  if (!w) return;
  cell = w / COLS;
  wall.width = w;
  wall.height = Math.round(cell * G.rows);
  const ink = G.over === "dead" ? GRAVE.ink : CAST[G.who].ink, gap = Math.max(1, cell * .16), x = G.xray;
  const edge = v => Math.round(v * cell);
  for (let s = 0; s < G.total; s++) {
    const cx = edge(s % COLS), cy = edge(Math.floor(s / COLS)), size = Math.max(1, edge(s % COLS + 1) - cx - gap);
    wctx.globalAlpha = (bitOf(s) ? .82 : .17) * (1 - x * .72);
    wctx.fillStyle = ink;
    wctx.fillRect(cx, cy, size, size);
  }
  if (x) {
    wctx.fillStyle = G.over === "dead" ? "#FF5A3C" : ink;
    wctx.globalAlpha = x;
    for (const s of G.fatal) wctx.fillRect(edge(s % COLS) - gap, edge(Math.floor(s / COLS)) - gap, cell + gap, cell + gap);
  }
  wctx.globalAlpha = 1;
  wctx.lineWidth = Math.max(1.5, cell * .3);
  for (const s of G.tried.keys()) {
    wctx.strokeStyle = ink;
    const r = s === G.death?.s ? cell * 2.6 : cell * 1.1;
    wctx.strokeRect((s % COLS + .5) * cell - r, (Math.floor(s / COLS) + .5) * cell - r, 2 * r, 2 * r);
  }
  drawLens();
}

// A magnifier that shows the actual ones and zeros around the bit you are aiming at.
const lens = $("lens"), lctx = lens.getContext("2d");
let touching = false;
function drawLens() {
  const on = aim && !G.over;
  lens.classList.toggle("on", !!on);
  if (!on) return;
  const L = 164, dpr = devicePixelRatio, z = 23, c = CAST[G.who], css = wall.clientWidth / COLS;
  if (lens.width !== Math.round(L * dpr)) lens.width = lens.height = Math.round(L * dpr);
  let x = (aim[0] + .5) * css, y = (aim[1] + .5) * css;
  if (touching) y -= 96;
  lens.style.transform = `translate(${x - L / 2}px,${y - L / 2}px)`;
  lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  lctx.clearRect(0, 0, L, L);
  lctx.save();
  lctx.beginPath(); lctx.arc(L / 2, L / 2, L / 2 - 3, 0, 7); lctx.fillStyle = c.bg; lctx.fill(); lctx.clip();
  lctx.font = `700 19px Sometype,monospace`; lctx.textAlign = "center"; lctx.textBaseline = "middle";
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const bx = aim[0] + dx, by = aim[1] + dy, s = by * COLS + bx;
    if (bx < 0 || bx >= COLS || by < 0 || s >= G.total) continue;
    const v = bitOf(s), px = L / 2 + dx * z, py = L / 2 + dy * z, mid = !dx && !dy;
    if (mid) { lctx.fillStyle = c.ink; lctx.fillRect(px - z / 2, py - z / 2, z, z); }
    lctx.fillStyle = mid ? c.bg : c.ink;
    lctx.globalAlpha = mid || v ? 1 : .5;
    lctx.fillText(v, px, py + 1);
    lctx.globalAlpha = 1;
    if (G.tried.has(s) && !mid) { lctx.strokeStyle = c.ink; lctx.lineWidth = 2; lctx.strokeRect(px - z / 2 + 1, py - z / 2 + 1, z - 2, z - 2); }
  }
  lctx.restore();
  lctx.beginPath(); lctx.arc(L / 2, L / 2, L / 2 - 3, 0, 7); lctx.lineWidth = 4; lctx.strokeStyle = c.ink; lctx.stroke();
}

function setAim(x, y) {
  aim = [Math.max(0, Math.min(COLS - 1, x)), Math.max(0, Math.min(G.rows - 1, y))];
  if (aim[1] * COLS + aim[0] >= G.total) aim[1]--;
  $("flip").disabled = false;
  drawLens();
}
function aimAt(e) {
  const r = wall.getBoundingClientRect(), css = r.width / COLS;
  setAim(Math.floor((e.clientX - r.left) / css), Math.floor((e.clientY - r.top) / css));
}
wall.addEventListener("pointermove", e => { touching = e.pointerType !== "mouse"; aimAt(e); });
wall.addEventListener("pointerdown", e => { touching = e.pointerType !== "mouse"; aimAt(e); if (!touching) flip(); });
wall.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { aim = null; drawLens(); status(); } });
wall.addEventListener("keydown", e => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = e.shiftKey ? 8 : 1;
  touching = false;
  if (m) setAim((aim?.[0] ?? 64) + m[0] * k, (aim?.[1] ?? 60) + m[1] * k);
  else if (e.key === "Enter" || e.key === " ") flip();
  else return;
  e.preventDefault();
});
$("flip").onclick = flip;
addEventListener("pointermove", e => pointer = [e.clientX, e.clientY]);
new ResizeObserver(() => G && drawWall()).observe(wall);

// ---------- the face ----------
// Workers each paint every n-th row. If they fall behind, the picture gets smaller, not slower.
const face = $("face"), fctx = face.getContext("2d");
const crew = [];
{
  const url = URL.createObjectURL(new Blob([$("core").textContent + `
    onmessage = ({ data: m }) => {
      const out = new Uint8ClampedArray(Math.ceil((m.size - m.from) / m.step) * m.size * 4);
      paintRows(readBrain(m.raw), m.pose, m.size, m.from, m.step, out);
      postMessage({ out, from: m.from }, [out.buffer]);
    }`], { type: "text/javascript" }));
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  for (let i = 0; i < n; i++) crew.push(new Worker(url));
}
let size = 160, live = 160, waiting = 0, sent = 0, slow = 0, picture = null, pictureOf = null;
crew.forEach(w => w.onmessage = ({ data: m }) => {
  const line = size * 4;
  for (let y = m.from, k = 0; y < size; y += crew.length, k += line) picture.data.set(m.out.subarray(k, k + line), y * line);
  if (--waiting) return;
  if (face.width !== size) face.width = face.height = size;
  fctx.putImageData(picture, 0, 0);
  if (pictureOf === "alive") { // fade the edges into the page while there is a page to fade into
    fctx.globalCompositeOperation = "destination-in";
    for (const [x, y] of [[size, 0], [0, size]]) {
      const g = fctx.createLinearGradient(0, 0, x, y);
      g.addColorStop(0, "#0000"); g.addColorStop(.1, "#000"); g.addColorStop(.9, "#000"); g.addColorStop(1, "#0000");
      fctx.fillStyle = g; fctx.fillRect(0, 0, size, size);
    }
    fctx.globalCompositeOperation = "source-over";
  }
  if (size === live) slow = slow * .9 + (performance.now() - sent) * .1;
  if (slow > 45 && live > 96 && size === live) { live -= 16; slow = 20; }
});
let blinkAt = 1500;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
let last = 0;
function pose(t) {
  const dt = Math.min(.1, (t - last) / 1000); last = t;
  const s = aim && !G.over ? aim[1] * COLS + aim[0] : -1, reach = REACH[ORDER.indexOf(G.who)];
  const want = s >= 0 ? Math.max(0, 1 - Math.max(0, G.near[s] - 1) / reach) : 0;
  fear += (want - fear) * (1 - Math.exp(-dt * 9));
  const r = face.getBoundingClientRect();
  const look = s >= 0 ? (() => { const w = wall.getBoundingClientRect(), c = w.width / COLS; return [w.left + aim[0] * c, w.top + aim[1] * c]; })() : pointer;
  const dx = look[0] - r.left - r.width / 2, dy = look[1] - r.top - r.height / 2, m = Math.hypot(dx, dy) + 160;
  gaze[0] += (dx / m - gaze[0]) * (1 - Math.exp(-dt * 12));
  gaze[1] += (-dy / m - gaze[1]) * (1 - Math.exp(-dt * 12));
  if (t > blinkAt + 160) blinkAt = t + 1400 + Math.random() * 3500;
  const blink = t > blinkAt && fear < .6 && !G.over ? Math.sin((t - blinkAt) / 160 * Math.PI) : 0;
  const shake = still ? 0 : fear > .75 ? Math.sin(t / 22) * .012 * fear : Math.sin(t / 700) * .012;
  return [gaze[0], gaze[1], blink, fear, shake];
}
function frame(t) {
  requestAnimationFrame(frame);
  if (waiting || !G || t - sent < 24) return;
  waiting = crew.length;
  size = G.over === "dead" ? 320 : live; // the dead can take their time
  sent = performance.now();
  if (picture?.width !== size) picture = new ImageData(size, size);
  pictureOf = G.brain === G.raw ? "alive" : "broken";
  const p = pose(t);
  crew.forEach((w, from) => w.postMessage({ raw: G.brain, pose: p, size, from, step: crew.length }));
}

// ---------- the certificate ----------
function portrait(raw, px, p) {
  const c = document.createElement("canvas"), im = new ImageData(px, px);
  c.width = c.height = px;
  paintRows(readBrain(raw), p, px, 0, 1, im.data);
  c.getContext("2d").putImageData(im, 0, 0);
  return c;
}
function drawCertificate() {
  const { d, n, s } = G.death, c = CAST[G.who], W = 1200, HH = 675, k = document.createElement("canvas"), x = k.getContext("2d");
  k.width = W; k.height = HH;
  x.fillStyle = "#F4EFE6"; x.fillRect(0, 0, W, HH);
  x.drawImage(portrait(d.after, HH, [0, 0, 0, 0]), 0, 0);
  x.fillStyle = "#26242B";
  const X = HH + 44, wide = W - X - 40;
  const text = (str, y, font, lh) => {
    x.font = font;
    let line = "";
    for (const w of str.split(/(?<=[ ,])/)) {
      if (x.measureText(line + w).width > wide && line) { x.fillText(line, X, y); y += lh; line = ""; }
      line += w;
    }
    x.fillText(line, X, y);
    return y + lh;
  };
  const small = "500 21px Sometype,monospace", bold = "700 21px Sometype,monospace";
  x.drawImage(portrait(G.raw, 170, [0, 0, 0, 0]), W - 40 - 170, 40);
  let y = text("Here lies", 84, "400 34px Daruma", 78);
  y = text(c.name, y, "400 92px Daruma", 92) - 10;
  y = Math.max(y, 250);
  y = text(`Killed by 1 bit out of ${esc(G.total)}.`, y + 14, bold, 30);
  y = text(`Bit ${esc(s + 1)}: ${d.was} became ${1 - d.was}.`, y, small, 30) + 12;
  y = text(d.scale ? `The size of the ${d.kind} in ${d.part} went from` : `A ${d.kind === "biases" ? "bias" : "weight"} in ${d.part} went from`, y, small, 30);
  y = text(long(d.from), y, bold, 30);
  y = text("to", y, small, 30);
  text(long(d.to), y, bold, 30);
  text(`Found in ${n} flip${n === 1 ? "" : "s"}. ayazai.github.io/bitter-end`, HH - 40, "500 17px Sometype,monospace", 24);
  return k;
}
function certificate() {
  const who = CAST[G.who].name.toLowerCase();
  drawCertificate().toBlob(b => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `here-lies-${who}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
}

start(ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : "pip");
document.fonts.ready.then(drawWall);
requestAnimationFrame(frame);
