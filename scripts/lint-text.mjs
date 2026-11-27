// scripts/lint-text.mjs — смешение алфавитов, CJK, заглушки, двойные пробелы.
import { readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));

let cfg = { words: [], skipKeys: [], skipFiles: [] };
try { cfg = { ...cfg, ...(await read(resolve(ROOT, 'data/lint-allow.json'))) }; } catch {}
const ALLOW = new Set(cfg.words.map(w => w.toLowerCase()));
const SKIP_KEYS = new Set(cfg.skipKeys);
const SKIP_FILES = cfg.skipFiles.map(f => f.replace(/\//g, '\\'));

const files = [];
async function walk(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) await walk(p);
    else if (e.name.endsWith('.json')) files.push(p);
  }
}
await walk(resolve(ROOT, 'data'));

const LAT = /\p{Script=Latin}/u, CYR = /\p{Script=Cyrillic}/u, CJK = /[\u3040-\u30ff\u3400-\u9fff]/u;
let errors = 0, warns = 0;

for (const f of files) {
  const rel = f.slice(ROOT.length + 1);
  if (rel === 'data\\lint-allow.json' || SKIP_FILES.some(s => rel.startsWith(s))) continue;
  const report = (sev, path, label, snippet) => {
    sev === '✗' ? errors++ : warns++;
    console.log(`${sev} ${rel} ${path}\n   ${label}\n   …${String(snippet).slice(0, 170)}…`);
  };
  const visit = (node, path, key) => {
    if (typeof node === 'string') {
      if (CJK.test(node)) report('✗', path, 'CJK-символы: ' + (node.match(/[\u3040-\u30ff\u3400-\u9fff]/gu) || []).join(' '), node);
      for (const w of node.match(/[\p{Script=Latin}\p{Script=Cyrillic}\u00C0-\u024F]+/gu) || [])
        if (LAT.test(w) && CYR.test(w)) report('✗', path, `Смешение алфавитов в слове: ${w}`, node);
      if (SKIP_KEYS.has(key)) return;
      if (/\b(TODO|FIXME|Lorem ipsum)\b/i.test(node)) report('✗', path, 'Служебная заглушка', node);
      if (/[^\s] {2,}[^\s]/.test(node)) report('·', path, 'Двойной пробел', node);
      const cyr = (node.match(/\p{Script=Cyrillic}/gu) || []).length;
      if (cyr <= 25) return;
      for (const w of node.match(/[\p{Script=Latin}\u00C0-\u024F]+/gu) || []) {
        if (w.length < 5 || ALLOW.has(w.toLowerCase()) || /^[A-Z][a-z]+$/.test(w)) continue;
        report('·', path, `Латинское слово в русском тексте: ${w} — транслитерируйте или добавьте в lint-allow.json`, node);
      }
    } else if (Array.isArray(node)) node.forEach((v, i) => visit(v, `${path}[${i}]`, key));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) visit(v, `${path}.${k}`, k);
  };
  visit(await read(f), '', '');
}
console.log(`\nОшибок: ${errors}, предупреждений: ${warns}.`);
process.exit(errors ? 1 : 0);
