#!/usr/bin/env node
// Casino Tycoon – gradnja enega index.html iz modulov v src/ (brez paketov, Node 18+).
//
//   node build.mjs           zgradi index.html
//   node build.mjs --check   zgradi v pomnilnik in javi napako, če se index.html razlikuje
//                            (GitHub Actions s tem preveri, da je objavljena datoteka ažurna)
//
// Ogrodje je src/index.html. Vrstica  <!-- @js pot -->  se zamenja z vsebino modula
// (pred njo pride komentar /* ---- pot ---- */, da se v zgrajeni datoteki ve, od kod je koda),
// vrstica  <!-- @css pot -->  pa z vsebino slogov. Vrstni red vključitev je vrstni red izvajanja.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = 'src/index.html';
const OUT = 'index.html';
const check = process.argv.includes('--check');

const read = (p) => {
  const full = join(ROOT, p);
  if (!existsSync(full)) fail(`manjka datoteka: ${p}`);
  return readFileSync(full, 'utf8');
};

function fail(msg) {
  console.error('✖ ' + msg);
  process.exit(1);
}

const INCLUDE = /^<!-- @(js|css) (\S+) -->$/;
const used = new Set();
let modules = 0;

const out = read(TEMPLATE)
  .split('\n')
  .map((line) => {
    const m = INCLUDE.exec(line);
    if (!m) return line + '\n';
    const [, kind, path] = m;
    if (used.has(path)) fail(`modul je vključen dvakrat: ${path}`);
    used.add(path);
    modules++;
    const body = read(path);
    if (body && !body.endsWith('\n')) fail(`${path} se mora končati z novo vrstico`);
    return (kind === 'js' ? `/* ---- ${path} ---- */\n` : '') + body;
  })
  .join('')
  .slice(0, -1); // split/join doda \n za zadnjim (praznim) delom

// Vsak <script> blok mora biti veljaven JavaScript (sintaksa; koda se ne izvede).
const blocks = [...out.matchAll(/<script>\n([\s\S]*?)<\/script>/g)];
blocks.forEach((b, i) => {
  try {
    new vm.Script(b[1], { filename: `index.html <script> #${i + 1}` });
  } catch (e) {
    // poišči modul in vrstico v njem (oznaka /* ---- pot ---- */ pred vrstico z napako)
    const at = new RegExp(`#${i + 1}:(\\d+)`).exec(e.stack || '');
    let where = '';
    if (at) {
      const lines = b[1].split('\n').slice(0, +at[1]);
      for (let k = lines.length - 1; k >= 0; k--) {
        const mk = /^\/\* ---- (\S+) ---- \*\/$/.exec(lines[k]);
        if (mk) { where = ` (${mk[1]}, vrstica ${lines.length - 1 - k})`; break; }
      }
    }
    fail(`napaka v skriptu #${i + 1}${where}: ${e.message}`);
  }
});

const kb = (Buffer.byteLength(out) / 1024).toFixed(0);
if (check) {
  const current = existsSync(join(ROOT, OUT)) ? readFileSync(join(ROOT, OUT), 'utf8') : '';
  if (current !== out) fail(`${OUT} ni zgrajen iz trenutnih modulov – zaženi: node build.mjs`);
  console.log(`✔ ${OUT} je ažuren (${modules} modulov, ${blocks.length} skriptov, ${kb} KB)`);
} else {
  writeFileSync(join(ROOT, OUT), out);
  console.log(`✔ zgrajen ${OUT} (${modules} modulov, ${blocks.length} skriptov, ${kb} KB)`);
}
