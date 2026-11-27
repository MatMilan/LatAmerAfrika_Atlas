// scripts/fix-encoding.mjs — подбор кодировки по фактическому разбору содержимого.
// node scripts/fix-encoding.mjs          исправить
// node scripts/fix-encoding.mjs --check  только проверить
import { readFile, writeFile, readdir, mkdir, copyFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CHECK = process.argv.includes('--check');
const EXT = new Set(['.json', '.js', '.mjs', '.css', '.html', '.md', '.yml', '.yaml', '.svg']);
const SKIP = new Set(['node_modules', '.git', 'assets', 'dist', '.broken']);

const files = [];
async function walk(rel) {
  for (const e of await readdir(resolve(ROOT, rel), { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) await walk(r);
    else if (EXT.has(extname(e.name).toLowerCase())) files.push(r);
  }
}
await walk('');

const hex = b => [...b.subarray(0, 12)].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');
const swap = b => { const o = Buffer.from(b); for (let i = 0; i + 1 < o.length; i += 2) { const t = o[i]; o[i] = o[i + 1]; o[i + 1] = t; } return o; };
const u16 = b => new TextDecoder('utf-16le', { fatal: false }).decode(b);
const u32 = (b, le) => { let s = ''; for (let i = 0; i + 3 < b.length; i += 4) { const cp = le ? b.readUInt32LE(i) : b.readUInt32BE(i); if (cp > 0x10FFFF) return null; try { s += String.fromCodePoint(cp); } catch { return null; } } return s; };

function candidates(buf) {
  const list = [];
  const push = (name, text) => { if (typeof text === 'string') list.push({ name, text: text.replace(/^\uFEFF/, '') }); };
  push('utf8', buf.toString('utf8'));
  if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) push('utf8-bom', buf.subarray(3).toString('utf8'));
  if (buf[0] === 0xFF && buf[1] === 0xFE) push('utf16le-bom', u16(buf.subarray(2)));
  if (buf[0] === 0xFE && buf[1] === 0xFF) push('utf16be-bom', u16(swap(buf.subarray(2))));
  push('utf16le', u16(buf));
  push('utf16be', u16(swap(buf)));
  if (buf[0] === 0xFF && buf[1] === 0xFE && buf[2] === 0 && buf[3] === 0) push('utf32le-bom', u32(buf.subarray(4), true));
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 0xFE && buf[3] === 0xFF) push('utf32be-bom', u32(buf.subarray(4), false));
  push('utf32le', u32(buf, true));
  push('utf32be', u32(buf, false));
  return list;
}
const clean = s => s && !s.includes('\u0000') && !s.includes('\uFFFD');
const parses = s => { try { JSON.parse(s); return true; } catch { return false; } };

let fixed = 0, ok = 0, failed = 0;
const backupDir = resolve(ROOT, '.broken');
let backedUp = false;
console.log('Корень:', ROOT, '\n');

for (const rel of files) {
  const abs = resolve(ROOT, rel);
  const buf = await readFile(abs);
  const isJson = extname(rel).toLowerCase() === '.json';
  const asUtf8 = buf.toString('utf8');
  const utf8Fine = clean(asUtf8) && (!isJson || parses(asUtf8.replace(/^\uFEFF/, '')));
  const hasBom = buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF;

  if (utf8Fine && !hasBom) { ok++; continue; }

  const variants = candidates(buf);
  const winner = isJson
    ? variants.find(v => clean(v.text) && parses(v.text))
    : variants.find(v => clean(v.text));

  console.log(`✗ ${rel}\n   первые байты: ${hex(buf)}`);
  if (!winner) {
    console.log('   ! ни один вариант декодирования не дал валидного содержимого — файл оставлен без изменений');
    failed++; continue;
  }
  console.log(`   распознано как: ${winner.name}${isJson ? ' (JSON разбирается)' : ''}`);
  if (CHECK) { console.log('   → будет перезаписан в UTF-8 без BOM'); fixed++; continue; }
  if (!backedUp) { await mkdir(backupDir, { recursive: true }); backedUp = true; }
  await copyFile(abs, resolve(backupDir, rel.replace(/[\\/]/g, '__') + '.' + Date.now() + '.bak'));
  await writeFile(abs, winner.text, 'utf8');
  const back = await readFile(abs, 'utf8');
  if (isJson && !parses(back)) { console.log('   ! контрольная проверка не прошла'); failed++; continue; }
  console.log('   ✓ перезаписан в UTF-8 без BOM, копия прежнего файла в .broken/');
  fixed++;
}

console.log(`\nПроверено: ${files.length}. Корректных: ${ok}. Исправлено: ${fixed}. Не удалось: ${failed}.`);
if (CHECK && fixed) console.log('Запустите без --check, чтобы исправить.');
if (failed) console.log('Файлы, которые не удалось починить, пересоздайте вручную — содержимое приложения не пострадает.');
process.exit(failed ? 1 : 0);
