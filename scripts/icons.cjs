// Run `node scripts/icons.cjs` after changing the brand mark.
const { readFileSync } = require("node:fs");
const sharp = require("sharp");

const mark = readFileSync("src/app/icon.svg", "utf8");
async function render(name, size, margin = 0) {
  // Give OS masks room to crop the corners without clipping the fields.
  const svg = mark.replace("0 0 48 48", `-${margin} -${margin} ${48 + 2 * margin} ${48 + 2 * margin}`);
  const icon = sharp(Buffer.from(svg), { density: 1200 }).resize(size, size);
  if (margin) icon.flatten({ background: "#154f39" });
  await icon.png().toFile(`public/${name}.png`);
}

Promise.all([
  render("icon-192", 192),
  render("icon-512", 512),
  render("apple-touch-icon", 180, 2),
  render("maskable-512", 512, 6),
]).catch(error => { console.error(error); process.exitCode = 1; });
