// Сверка путей из data/*.json с файлами в assets/media.
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = async p => JSON.parse((await readFile(resolve(ROOT, 'data', p), 'utf8')).replace(/^\uFEFF/, ''));
const media = await read('media.json'), tourism = await read('tourism.json');
const onDisk = new Set(await readdir(resolve(ROOT, 'assets/media')).catch(() => []));
let ok = 0, missing = 0, remote = 0;
const check = async (label, path) => {
    if (!path) { remote++; console.log(`· ${label}: локального файла нет, используется внешняя ссылка`); return; }
    try { const s = await stat(resolve(ROOT, path)); console.log(`✓ ${label}: ${path} (${(s.size / 1024).toFixed(0)} КБ)`); ok++; }
    catch { console.log(`✗ ${label}: путь указан, но файла нет — ${path}`); missing++; }
};
for (const [iso, r] of Object.entries(media.countries)) {
    await check(`${iso}/flag`, r.flagLocal);
    await check(`${iso}/coat`, r.coatLocal);
}
for (const [name, r] of Object.entries(media.people)) await check(name, r.local);
for (const p of tourism.items) await check(`place ${p.id}`, p.local);
const orphans = [...onDisk].filter(f => {
    const rel = 'assets/media/' + f;
    return !Object.values(media.countries).some(r => r.flagLocal === rel || r.coatLocal === rel)
        && !Object.values(media.people).some(r => r.local === rel)
        && !tourism.items.some(p => p.local === rel);
});
console.log(`\nЛокальных файлов используется: ${ok}, отсутствует: ${missing}, только внешние: ${remote}.`);
if (orphans.length) console.log(`Файлы на диске без ссылки в JSON (${orphans.length}): ${orphans.slice(0, 12).join(', ')}${orphans.length > 12 ? '…' : ''}`);
process.exit(missing ? 1 : 0);
