// scripts/deferred.mjs — управление отложенными разделами.
// list | show <iso> <section> | partial <iso> <section> | release <iso> <section> [--force] | audit
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const write = async (p, o) => writeFile(D(p), JSON.stringify(o, null, 2) + '\n', 'utf8');
const [cmd, iso, section, ...flags] = process.argv.slice(2);
const FORCE = flags.includes('--force');

const reg = await read('deferred.json');
const MIN_TEXT = 120, MIN_FACTS = 3, MIN_SOURCES = 2;
const DENY = reg.editorialDenylist || ['убит', 'расстрел', 'резня', 'зверск', 'кровав', 'бандитск', 'наркотрафик', 'картель', 'похищен', 'изнасилов', 'massacre', 'gang', 'cartel', 'kidnap'];

const usage = () => {
  console.log(`Команды:
  npm run deferred list                     список отложенных разделов
  npm run deferred show <iso> <section>     что требуется для публикации
  npm run deferred partial <iso> <section>  публиковать частично, план остаётся виден
  npm run deferred release <iso> <section>  снять заглушку (с проверкой качества)
  npm run deferred audit                    проверка опубликованных разделов на рисковые формулировки`);
};

async function profile(id) {
  try { return await read(`profiles/${id}.json`); } catch { return null; }
}
function inspect(p, key) {
  const problems = [];
  if (!p) return ['профиль страны отсутствует'];
  const s = p.sections?.[key];
  if (!s) problems.push(`в профиле нет раздела sections.${key}`);
  else {
    if (!s.text || s.text.trim().length < MIN_TEXT) problems.push(`sections.${key}.text короче ${MIN_TEXT} символов`);
    if (!Array.isArray(s.facts) || s.facts.length < MIN_FACTS) problems.push(`sections.${key}.facts: нужно не менее ${MIN_FACTS} пар «показатель — значение»`);
    if (Array.isArray(s.facts) && s.facts.some(f => !Array.isArray(f) || f.length !== 2 || !f[0] || !f[1])) problems.push(`sections.${key}.facts: каждая запись должна быть парой непустых строк`);
  }
  const src = p.sources || [];
  if (src.length < MIN_SOURCES) problems.push(`profile.sources: нужно не менее ${MIN_SOURCES} источников`);
  if (src.some(x => !/^https:\/\//.test(x.u || ''))) problems.push('profile.sources: все ссылки должны быть HTTPS');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.updated || '')) problems.push('profile.updated: нужна дата в формате ГГГГ-ММ-ДД');
  const hay = JSON.stringify(s || {}).toLowerCase();
  const hits = DENY.filter(w => hay.includes(w.toLowerCase()));
  if (hits.length) problems.push('рисковые формулировки в разделе: ' + hits.join(', '));
  return problems;
}

if (!cmd || cmd === 'list') {
  const rows = Object.entries(reg.items || {}).flatMap(([id, secs]) => Object.entries(secs).map(([k, v]) => ({ id, k, v })));
  if (!rows.length) { console.log('Отложенных разделов нет.'); process.exit(0); }
  console.log(`Отложено разделов: ${rows.length}\n`);
  for (const { id, k, v } of rows) {
    const p = await profile(id);
    const problems = inspect(p, k);
    console.log(`${v.mode === 'partial' ? '◐' : '○'} ${id} / ${k}${v.mode === 'partial' ? '  (частично публикуется)' : ''}`);
    console.log(`   причина: ${v.reason}`);
    console.log(`   готовность: ${problems.length ? problems.length + ' замечаний' : 'готов к публикации'}`);
  }
  console.log('\n○ — заглушка, ◐ — частичная публикация.');
  process.exit(0);
}

if (cmd === 'show') {
  if (!iso || !section) { usage(); process.exit(1); }
  const entry = reg.items?.[iso]?.[section];
  if (!entry) { console.log(`${iso}/${section} не отложен — раздел публикуется обычным образом.`); process.exit(0); }
  console.log(`Страна: ${iso}\nРаздел: ${section}\nРежим: ${entry.mode === 'partial' ? 'частичная публикация' : 'заглушка'}\n`);
  console.log('Причина отложения:\n  ' + entry.reason + '\n');
  console.log('План наполнения:');
  (entry.plan || []).forEach((x, i) => console.log(`  ${i + 1}. ${x}`));
  console.log('\nИсточники для сверки:');
  (entry.sources || []).forEach(s => console.log(`  · ${s.t} — ${s.u}`));
  console.log('\nНейтральная часть, которая уже показывается:');
  (entry.safe || []).forEach(([k, v]) => console.log(`  · ${k}: ${v}`));
  const problems = inspect(await profile(iso), section);
  console.log('\nЧто нужно исправить перед публикацией:');
  if (!problems.length) console.log('  ✓ требований не нарушено — можно выполнить release');
  else problems.forEach(x => console.log('  ✗ ' + x));
  process.exit(0);
}

if (cmd === 'partial' || cmd === 'release') {
  if (!iso || !section) { usage(); process.exit(1); }
  const entry = reg.items?.[iso]?.[section];
  if (!entry) { console.log(`${iso}/${section} не найден в реестре.`); process.exit(1); }
  const problems = inspect(await profile(iso), section);
  if (cmd === 'partial') {
    entry.mode = 'partial';
    reg.generatedAt = new Date().toISOString().slice(0, 10);
    await write('deferred.json', reg);
    console.log(`◐ ${iso}/${section} переведён в частичную публикацию.`);
    console.log('   Текст раздела показывается, ниже остаётся блок «что ещё предстоит добавить».');
    if (problems.length) { console.log('   Замечания, которые ещё нужно закрыть:'); problems.forEach(x => console.log('   · ' + x)); }
    process.exit(0);
  }
  if (problems.length && !FORCE) {
    console.log(`✗ Публикация ${iso}/${section} отклонена. Замечания:`);
    problems.forEach(x => console.log('   · ' + x));
    console.log('\nИсправьте профиль и повторите. Обход проверки: --force (не рекомендуется).');
    process.exit(1);
  }
  delete reg.items[iso][section];
  if (!Object.keys(reg.items[iso]).length) delete reg.items[iso];
  reg.generatedAt = new Date().toISOString().slice(0, 10);
  await write('deferred.json', reg);
  console.log(`✓ ${iso}/${section} опубликован: запись удалена из реестра.`);
  if (FORCE && problems.length) console.log('   Внимание: применён --force при наличии замечаний.');
  console.log('   Далее: npm run lint:text && npm run validate');
  process.exit(0);
}

if (cmd === 'audit') {
  const { readdir } = await import('node:fs/promises');
  const files = (await readdir(D('profiles'))).filter(f => f.endsWith('.json'));
  let hits = 0;
  for (const f of files) {
    const p = await read('profiles/' + f);
    for (const [key, s] of Object.entries(p.sections || {})) {
      if (reg.items?.[p.id]?.[key] && reg.items[p.id][key].mode !== 'partial') continue;
      const hay = JSON.stringify(s).toLowerCase();
      const found = DENY.filter(w => hay.includes(w.toLowerCase()));
      if (found.length) { hits++; console.log(`✗ ${f} → sections.${key}: ${found.join(', ')}`); }
    }
  }
  console.log(hits ? `\nНайдено разделов с рисковыми формулировками: ${hits}.` : '\n✓ Рисковых формулировок в публикуемых разделах не найдено.');
  process.exit(hits ? 1 : 0);
}

usage();
process.exit(1);
