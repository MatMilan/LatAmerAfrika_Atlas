// scripts/doctor.mjs — точная диагностика запуска.
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const P = p => resolve(ROOT, p);
let errors = 0, warns = 0;
const bad = m => { errors++; console.log('✗ ' + m); };
const warn = m => { warns++; console.log('· ' + m); };
const good = m => console.log('✓ ' + m);

console.log('Корень проекта:', ROOT, '\n');

/* 1. Обязательные файлы */
console.log('— Файлы —');
const required = ['index.html', 'css/styles.css', 'js/app.js', 'js/data.js', 'js/ui.js', 'js/map.js', 'js/geo.js', 'js/media.js', 'js/tourism.js',
  'data/countries.json', 'data/regions.json', 'data/sources.json', 'data/officials.json', 'data/indicators.json', 'data/news.json', 'data/media.json', 'data/tourism.json',
  'data/geo/countries.json', 'data/geo/context.json'];
for (const f of required) { try { await stat(P(f)); good(f); } catch { bad(`нет файла ${f}`); } }

/* 2. JSON и кодировка */
console.log('\n— JSON и кодировка —');
async function walk(d, out = []) { for (const e of await readdir(P(d), { withFileTypes: true })) { const rel = d + '/' + e.name; e.isDirectory() ? await walk(rel, out) : e.name.endsWith('.json') && out.push(rel); } return out; }
const hex = b => [...b.subarray(0, 6)].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');
for (const f of await walk('data')) {
  const buf = await readFile(P(f));
  let enc = 'UTF-8';
  if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) enc = 'UTF-8 с BOM';
  else if (buf[0] === 0xFF && buf[1] === 0xFE) enc = 'UTF-16LE';
  else if (buf[0] === 0xFE && buf[1] === 0xFF) enc = 'UTF-16BE';
  const text = buf.toString('utf8').replace(/^\uFEFF/, '');
  try {
    JSON.parse(text);
    enc === 'UTF-8' ? good(`${f} (${(buf.length / 1024).toFixed(0)} КБ)`) : bad(`${f}: кодировка ${enc} — выполните npm run fix:encoding`);
  } catch (e) {
    const pos = Number((e.message.match(/position (\d+)/) || [])[1]);
    let where = '';
    if (!isNaN(pos)) {
      const before = text.slice(0, pos);
      where = ` — строка ${before.split('\n').length}, символ ${pos - before.lastIndexOf('\n')}\n   рядом: …${text.slice(Math.max(0, pos - 60), pos + 60).replace(/\n/g, '⏎')}…`;
    }
    bad(`${f}: ${enc}; ${e.message}${where}\n   первые байты: ${hex(buf)}`);
  }
}

/* 3. Синтаксис модулей */
console.log('\n— Синтаксис JS —');
const jsFiles = [...(await readdir(P('js'))).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
...(await readdir(P('scripts'))).filter(f => f.endsWith('.mjs')).map(f => 'scripts/' + f)];
for (const f of jsFiles) {
  try { execFileSync(process.execPath, ['--check', P(f)], { stdio: 'pipe' }); good(f); }
  catch (e) { bad(`${f}\n${(e.stderr || e.stdout || '').toString().split('\n').slice(0, 6).join('\n')}`); }
}
/* 3б. Дубли объявлений и метка сборки */
console.log('\n— Дубли объявлений —');
for (const f of jsFiles) {
  const src = await readFile(P(f), 'utf8');
  const names = new Map();
  for (const m of src.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) names.set(m[1], (names.get(m[1]) || 0) + 1);
  for (const m of src.matchAll(/^const\s+([A-Za-z_$][\w$]*)\s*=/gm)) names.set(m[1], (names.get(m[1]) || 0) + 1);
  const dup = [...names].filter(([, n]) => n > 1);
  if (dup.length) bad(`${f}: повторные объявления — ${dup.map(([n, c]) => `${n}×${c}`).join(', ')}. Побеждает последнее, правка выше может не работать.`);
  else good(f);
}
const upd = await readFile(P('scripts/update.mjs'), 'utf8');
/build/.test(upd) && upd.includes('сборка индикаторов: v3')
  ? good('update.mjs: сборщик показателей v3 на месте')
  : bad('update.mjs: сборщик показателей v3 отсутствует — файл не заменён');
  
/* 4. Импорты: существует ли файл и экспортируется ли имя */
console.log('\n— Импорты —');
const exportsOf = async f => {
  const src = await readFile(P(f), 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop().trim(); if (n) names.add(n); }
  return names;
};
for (const f of jsFiles.filter(x => x.startsWith('js/'))) {
  const src = await readFile(P(f), 'utf8');
  for (const m of src.matchAll(/import\s+(?:\*\s+as\s+[\w$]+|\{([^}]+)\}|[\w$]+)\s+from\s+['"]([^'"]+)['"]/g)) {
    const [, named, spec] = m;
    if (!spec.startsWith('.')) continue;
    const target = 'js/' + spec.replace(/^\.\//, '');
    try { await stat(P(target)); } catch { bad(`${f}: импорт из несуществующего ${spec}`); continue; }
    if (!named) continue;
    const ex = await exportsOf(target);
    for (const raw of named.split(',')) {
      const n = raw.trim().split(/\s+as\s+/)[0].trim();
      if (n && !ex.has(n)) bad(`${f}: из ${spec} импортируется «${n}», но там такого экспорта нет`);
    }
  }
}
if (!errors) good('все именованные импорты разрешаются');

/* 5. Ссылки из index.html */
console.log('\n— index.html —');
const html = await readFile(P('index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="((?!https?:|#|data:)[^"]+)"/g)) {
  try { await stat(P(m[1])); good(m[1]); } catch { bad(`index.html ссылается на ${m[1]}, файла нет`); }
}

/* 6. Медиа */
console.log('\n— Медиа —');
try {
  const files = await readdir(P('assets/media'));
  const media = JSON.parse((await readFile(P('data/media.json'), 'utf8')).replace(/^\uFEFF/, ''));
  let miss = 0;
  for (const [iso, r] of Object.entries(media.countries)) for (const k of ['flagLocal', 'coatLocal']) if (r[k]) { try { await stat(P(r[k])); } catch { bad(`${iso}: ${r[k]} указан, но файла нет`); miss++; } }
  if (!miss) good(`assets/media: ${files.length} файлов, пути флагов и гербов корректны`);
} catch { warn('assets/media отсутствует — изображения будут грузиться из сети'); }

/* 7. Сервер */
console.log('\n— Сервер —');
for (const port of [5173, 5500]) {
  try {
    const r = await fetch(`http://localhost:${port}/data/countries.json`, { signal: AbortSignal.timeout(2500) });
    const ct = r.headers.get('content-type') || '';
    r.ok && ct.includes('json') ? good(`порт ${port}: отдаёт JSON (${ct})`) : bad(`порт ${port}: отвечает ${r.status} ${ct} — это не тот корень или не тот сервер`);
  } catch { warn(`порт ${port}: не отвечает`); }
}

console.log(`\nИтог: ошибок ${errors}, предупреждений ${warns}.`);
if (errors) console.log('Устраните ошибки выше — экран «Нужен локальный сервер» вызван одной из них.');
process.exit(errors ? 1 : 0);
