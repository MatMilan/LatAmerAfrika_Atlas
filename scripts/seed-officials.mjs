// scripts/seed-officials.mjs — идемпотентное дополнение data/officials.json.
// Существующие записи, имена, даты и статусы не изменяются никогда.
// Флаги: --dry (предпросмотр), --audit (кто остался без подтверждённых имён)
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const write = async (p, o) => writeFile(D(p), JSON.stringify(o, null, 2) + '\n', 'utf8');
const DRY = process.argv.includes('--dry');
const AUDIT = process.argv.includes('--audit');

const cat = await read('countries.json');
const src = await read('sources.json');
const seed = await read('officials.seed.json');
const off = await read('officials.json');
off.records = off.records || {};
const ids = cat.rows.map(r => r[cat.schema.indexOf('id')]);

const urlFor = (id, key) => {
  const m = src.countries[id];
  if (!m) return null;
  if (key === 'official') return m.official;
  if (key === 'mfa') return m.mfa;
  if (key === 'stats') return m.stats;
  return /^https:\/\//.test(key) ? key : null;
};
const titleFor = key => key === 'mfa' ? 'Министерство иностранных дел'
  : key === 'official' ? 'Официальный портал органов власти'
  : 'Официальный источник';

if (AUDIT) {
  let empty = 0, partial = 0, full = 0;
  for (const id of ids) {
    const rows = off.records[id] || [];
    if (!rows.length) { console.log(`✗ ${id}: записей нет`); empty++; continue; }
    const named = rows.filter(r => r.name).length;
    const verified = rows.filter(r => r.status === 'verified').length;
    if (!named) { console.log(`○ ${id}: ${rows.length} должностей, имена не подтверждены`); empty++; }
    else if (named < rows.length) { console.log(`◐ ${id}: ${named}/${rows.length} имён, подтверждено ${verified}`); partial++; }
    else { console.log(`● ${id}: ${named}/${rows.length}, подтверждено ${verified}`); full++; }
  }
  console.log(`\nБез имён: ${empty}. Частично: ${partial}. Заполнено: ${full}.`);
  console.log('Имена подставляет еженедельный job: npm run update:officials');
  process.exit(0);
}

const added = [], kept = [], noSeed = [], badSource = [];
for (const id of ids) {
  if (Array.isArray(off.records[id]) && off.records[id].length) { kept.push(id); continue; }
  const template = seed.records[id];
  if (!template) { noSeed.push(id); continue; }
  const rows = [];
  for (const [role, key] of template) {
    const u = urlFor(id, key);
    if (!u) { badSource.push(`${id}/${role}`); continue; }
    rows.push({ role, name: null, asOf: null, status: 'review', source: { t: titleFor(key), u } });
  }
  if (!rows.length) { badSource.push(`${id}: ни одного источника`); continue; }
  off.records[id] = rows;
  added.push(id);
}

// Орфаны: записи, которых нет в каталоге. Не удаляем, только сообщаем.
const orphans = Object.keys(off.records).filter(id => !ids.includes(id));

off.cadenceDays = 7;
off.method = off.method || 'Пакетный запрос Wikidata P35 и P6 с обязательной официальной сверкой министра иностранных дел';
off.note = `Должности заданы шаблоном data/officials.seed.json, имена подставляет еженедельная сверка. Записей по каталогу: ${ids.length - noSeed.length}. Пустое имя предпочтительнее выдуманного.`;
// generatedAt не меняем: он отражает дату реальной сверки, а не дату посева.

console.log(`Каталог: ${ids.length} записей.`);
console.log(`Уже было: ${kept.length}. Добавлено: ${added.length}. Без шаблона: ${noSeed.length}.`);
if (added.length) console.log('Добавлены: ' + added.join(', '));
if (noSeed.length) console.log('✗ нет шаблона в officials.seed.json: ' + noSeed.join(', '));
if (badSource.length) console.log('✗ не разрешён источник: ' + badSource.join('; '));
if (orphans.length) console.log('· записи вне каталога (оставлены): ' + orphans.join(', '));

if (DRY) { console.log('\nПредпросмотр: файл не изменён.'); process.exit(noSeed.length || badSource.length ? 1 : 0); }
if (!added.length && !noSeed.length && !badSource.length) { console.log('\nИзменений не требуется.'); process.exit(0); }
await write('officials.json', off);
console.log('\n✓ data/officials.json дополнен. Существующие имена и статусы сохранены.');
process.exit(noSeed.length || badSource.length ? 1 : 0);
