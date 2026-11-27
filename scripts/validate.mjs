// scripts/validate.mjs — структурная проверка данных перед коммитом и публикацией.
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const errors = [], warnings = [];
const err = m => errors.push(m);
const warn = m => warnings.push(m);

const c = await read('countries.json');
const regions = await read('regions.json');
const sources = await read('sources.json');
const officials = await read('officials.json');
const indicators = await read('indicators.json');
const news = await read('news.json');
const geo = await read('geo/countries.json');
const context = await read('geo/context.json');

const regionIds = new Set(regions.regions.map(r => r.id));
const rows = c.rows.map(r => Object.fromEntries(c.schema.map((k, i) => [k, r[i]])));
const ids = rows.map(r => r.id);
if (new Set(ids).size !== ids.length) err('countries.json: повторяющиеся ISO-коды');
if (c.rows.some(r => r.length !== c.schema.length)) err('countries.json: длина строки не совпадает со схемой');

for (const r of rows) {
  for (const k of c.schema) if (r[k] === undefined || r[k] === null || r[k] === '') err(`${r.id}: пустое поле ${k}`);
  if (!/^[a-z]{2}$/.test(r.id)) err(`${r.id}: ожидается ISO 3166-1 alpha-2`);
  if (!/^[A-Z]{3}$/.test(r.iso3)) err(`${r.id}: ожидается ISO 3166-1 alpha-3`);
  if (!regionIds.has(r.region)) err(`${r.id}: неизвестный регион ${r.region}`);
  if (!(typeof r.area === 'number' && r.area > 0)) err(`${r.id}: некорректная площадь`);
  if (!(r.lat >= -90 && r.lat <= 90 && r.lng >= -180 && r.lng <= 180)) err(`${r.id}: координаты вне диапазона`);
  if (!sources.countries[r.id]) err(`${r.id}: нет записи в sources.json`);
  else {
    const s = sources.countries[r.id];
    if (s.iso3 !== r.iso3) err(`${r.id}: iso3 расходится с sources.json`);
    if (!/^Q\d+$/.test(s.qid)) err(`${r.id}: некорректный Wikidata QID`);
    for (const k of ['official', 'mfa', 'stats']) if (!/^https:\/\//.test(s[k])) err(`${r.id}: ${k} должен быть HTTPS`);
    if (!Array.isArray(s.newsKeys) || !s.newsKeys.length) warn(`${r.id}: нет ключей для новостной фильтрации`);
  }
  if (!officials.records[r.id]?.length) warn(`${r.id}: нет карточек должностных лиц`);
  for (const o of officials.records[r.id] || []) {
    if (!o.role) err(`${r.id}: карточка должностного лица без должности`);
    if (!['verified', 'review', 'stale', 'empty'].includes(o.status)) err(`${r.id}: неизвестный статус ${o.status}`);
    if (!/^https:\/\//.test(o.source?.u || '')) err(`${r.id}: источник должностного лица должен быть HTTPS`);
    if (o.status === 'verified' && !o.name) err(`${r.id}: статус verified без имени`);
  }
  const ind = indicators.records[r.id];
  if (!ind) warn(`${r.id}: показатели не загружены (ежегодный job ещё не отработал)`);
  else for (const [k, v] of Object.entries(ind.values || {})) {
    if (typeof v.value !== 'number') err(`${r.id}/${k}: значение не число`);
    if (!/^\d{4}$/.test(String(v.year))) err(`${r.id}/${k}: некорректный год`);
  }
}

const geoIds = new Set();
for (const f of geo.features) {
  const iso = f.properties?.iso;
  if (!iso) err('geo: фича без properties.iso');
  if (!ids.includes(iso)) err(`geo: неизвестная страна ${iso}`);
  if (geoIds.has(iso)) err(`geo: дубликат ${iso}`);
  geoIds.add(iso);
  if (!['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) err(`geo/${iso}: тип геометрии должен быть Polygon или MultiPolygon`);
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) for (const ring of poly) {
    if (ring.length < 4) err(`geo/${iso}: кольцо короче 4 точек`);
    const [fx, fy] = ring[0], [lx, ly] = ring[ring.length - 1];
    if (fx !== lx || fy !== ly) err(`geo/${iso}: кольцо не замкнуто`);
    for (const [x, y] of ring) if (!(x >= -180 && x <= 180 && y >= -90 && y <= 90)) err(`geo/${iso}: координата вне диапазона`);
  }
}
for (const id of ids) if (!geoIds.has(id)) warn(`geo: нет контура для ${id}`);
if (!context.features?.length) err('geo/context.json: пустой фоновый слой');

for (const it of news.items || []) {
  if (!ids.includes(it.country)) err(`news: неизвестная страна ${it.country}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(it.date)) err(`news/${it.id}: некорректная дата`);
  if (!/^https:\/\//.test(it.url)) err(`news/${it.id}: ссылка должна быть HTTPS`);
  if (!it.original) err(`news/${it.id}: нет оригинального заголовка`);
  if (it.ru && !['ok', 'pending'].includes(it.translationStatus)) err(`news/${it.id}: некорректный translationStatus`);
}
if (!['live', 'archive'].includes(news.mode)) err('news.mode должен быть live или archive');

const profiles = await readdir(D('profiles'));
const REQUIRED = ['geography', 'society', 'politics', 'symbols', 'figures', 'history', 'economy', 'international', 'security', 'culture'];
for (const id of ids) {
  const file = `${id}.json`;
  if (!profiles.includes(file)) { err(`profiles: отсутствует ${file}`); continue; }
  const p = await read('profiles/' + file);
  if (p.id !== id) err(`profiles/${file}: id не совпадает`);
  if (!p.lead) err(`profiles/${file}: нет lead`);
  for (const k of REQUIRED) if (!p.sections?.[k]) err(`profiles/${file}: нет раздела ${k}`);
  if (!p.sources?.length) err(`profiles/${file}: нет источников`);
  for (const s of p.sources || []) if (!/^https:\/\//.test(s.u)) err(`profiles/${file}: источник без HTTPS`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.updated)) err(`profiles/${file}: некорректная дата updated`);
}
for (const f of profiles) if (!ids.includes(f.replace('.json', ''))) warn(`profiles: лишний файл ${f}`);

for (const [k, cad] of [['news', 1], ['officials', 7], ['indicators', 365]]) {
  const ds = { news, officials, indicators }[k];
  if (ds.cadenceDays !== cad) err(`${k}: cadenceDays должен быть ${cad}`);
  if (!ds.generatedAt) warn(`${k}: слой ещё не генерировался`);
}

console.log(`Проверено: ${rows.length} стран, ${geo.features.length} контуров, ${profiles.length} профилей.`);
if (warnings.length) console.log('\nПредупреждения:\n' + warnings.map(w => '  · ' + w).join('\n'));
if (errors.length) { console.error('\nОшибки:\n' + errors.map(e => '  ✗ ' + e).join('\n')); process.exit(1); }
console.log('\n✓ Структурных ошибок не обнаружено.');
