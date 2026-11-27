// scripts/coverage.mjs — отчёт: страны без достопримечательностей.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));

const cat = await read('countries.json');
const iId = cat.schema.indexOf('id'), iName = cat.schema.indexOf('name'), iRegion = cat.schema.indexOf('region');
const countries = cat.rows.map(r => ({ id: r[iId], name: r[iName], region: r[iRegion] }));

const regions = (await read('regions.json')).regions;
const regionName = Object.fromEntries(regions.map(r => [r.id, r.name]));

const tourism = await read('tourism.json');
const byCountry = {};
for (const it of tourism.items || []) (byCountry[it.country] ||= []).push(it);

const present = countries.filter(c => byCountry[c.id]?.length);
const missing = countries.filter(c => !byCountry[c.id]?.length);

console.log(`Всего стран: ${countries.length}`);
console.log(`С достопримечательностями: ${present.length}`);
console.log(`Без достопримечательностей: ${missing.length}\n`);

if (!missing.length) { console.log('✓ У всех стран есть достопримечательности.'); process.exit(0); }

console.log('Страны без достопримечательностей:');
for (const c of missing) console.log(`  ✗ ${c.id}   ${c.name}   (${regionName[c.region] || c.region})`);

console.log('\nГотовые шаблоны — вставьте в data/tourism.json → "items":');
for (const c of missing) {
  console.log(`
    { "id": "${c.id}-site", "country": "${c.id}", "name": "Название на русском", "kind": "Природа", "area": "Регион", "unesco": false, "lat": 0.0, "lng": 0.0, "wiki": { "lang": "en", "title": "Article_Title" }, "text": "Нейтральное описание." },`);
}
