// Puts everything into one index.html. Run: node build.js
const fs = require("fs"), read = f => fs.readFileSync(`${__dirname}/${f}`, "utf8"), b64 = f => fs.readFileSync(`${__dirname}/${f}`, "base64");
const brains = {};
for (const n of ["pip", "soot", "volt", "boo", "gulp"]) {
  const { raw, damage } = JSON.parse(read(`data/${n}.json`));
  brains[n] = { raw, damage };
}
const parts = { DARUMA: b64("src/DarumadropOne.woff2"), SOMETYPE: b64("src/SometypeMono.woff2"), DATA: "const BRAINS = " + JSON.stringify(brains) + ";", CORE: read("src/core.js"), PAGE: read("src/page.js") };
fs.writeFileSync(`${__dirname}/index.html`, read("src/index.src.html").replace(/\/\*([A-Z]+)\*\//g, (m, k) => parts[k] ?? m));
