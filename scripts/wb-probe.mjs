// scripts/wb-probe.mjs — диагностика Всемирного банка.
// node scripts/wb-probe.mjs za SP.POP.TOTL
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = async p => JSON.parse((await readFile(resolve(ROOT, 'data', p), 'utf8')).replace(/^\uFEFF/, ''));
const src = await read('sources.json');
const cat = await read('countries.json');
const [iso = 'za', ind = 'SP.POP.TOTL'] = process.argv.slice(2);
const meta = src.countries[iso];
if (!meta) { console.error('Нет записи в sources.json:', iso); process.exit(1); }
const UA = 'AtlasEducacional/1.0 (educational reference)';
const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, j, text: t }; };
const show = (label, url, res) => {
  console.log('— ' + label);
  console.log('  ' + url);
  console.log('  HTTP ' + res.status);
  if (!res.j) { console.log('  не JSON: ' + res.text.slice(0, 240)); return; }
  if (!Array.isArray(res.j)) { console.log('  ' + JSON.stringify(res.j).slice(0, 400)); return; }
  console.log('  meta: ' + JSON.stringify(res.j[0]));
  const rows = Array.isArray(res.j[1]) ? res.j[1] : [];
  console.log('  записей: ' + rows.length);
  if (!rows.length) { console.log('  пусто'); return; }
  if (rows[0].iso2Code !== undefined || rows[0].capitalCity !== undefined) {
    for (const c of rows.slice(0, 3)) console.log(`   ${c.id} / ${c.iso2Code} · ${c.name} · столица: ${c.capitalCity || '—'} · регион: ${c.region?.value || '—'}`);
    return;
  }
  const codes = new Set();
  for (const r of rows) codes.add(String(r.countryiso3code || r.country?.id || '?').toUpperCase());
  for (const r of rows.slice(0, 4)) console.log(`   ${r.countryiso3code || r.country?.id} ${r.date} = ${r.value}`);
  if (codes.size > 1 || rows.length > 4) console.log('  различных кодов в ответе: ' + codes.size + ' → ' + [...codes].join(', '));
};

console.log(`Страна: ${iso} → ${meta.iso3} · показатель: ${ind}\n`);
const base = src.worldBank.endpoint;
show('одиночный запрос mrnev=1', `${base}/country/${meta.iso3}/indicator/${ind}?format=json&mrnev=1`, await get(`${base}/country/${meta.iso3}/indicator/${ind}?format=json&mrnev=1`));
console.log('');
show('одиночный запрос с диапазоном', `${base}/country/${meta.iso3}/indicator/${ind}?format=json&per_page=1000&date=2000:2026`, await get(`${base}/country/${meta.iso3}/indicator/${ind}?format=json&per_page=1000&date=2000:2026`));
console.log('');
show('карточка страны в перечне экономик', `${base}/country/${meta.iso3}?format=json`, await get(`${base}/country/${meta.iso3}?format=json`));
console.log('');

// Воспроизведение пакетного запроса: наш код плюс соседние по каталогу.
const iId = cat.schema.indexOf('id');
const order = cat.rows.map(r => r[iId]);
const at = order.indexOf(iso);
const around = order.slice(Math.max(0, at - 2), at + 4).filter(x => src.countries[x]);
const codes = around.map(x => src.countries[x].iso3);
const url = `${base}/country/${codes.join(';')}/indicator/${ind}?format=json&per_page=1000&date=2000:2026`;
console.log('— пакетный запрос как в сборщике');
console.log('  запрошено кодов: ' + codes.length + ' → ' + codes.join(', '));
const res = await get(url);
show('ответ', url, res);
if (Array.isArray(res.j) && Array.isArray(res.j[1])) {
  const back = new Set(res.j[1].map(r => String(r.countryiso3code || r.country?.id || '').toUpperCase()));
  const lost = codes.filter(c => !back.has(c.toUpperCase()));
  console.log(lost.length ? '  ✗ не вернулись: ' + lost.join(', ') : '  ✓ вернулись все запрошенные коды');
}
