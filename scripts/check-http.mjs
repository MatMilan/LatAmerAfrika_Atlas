// Проверка отдачи файлов через запущенный dev-сервер.
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const BASE = process.env.BASE || 'http://localhost:5173/';
const files = await readdir(resolve(ROOT, 'assets/media')).catch(() => null);
if (!files) { console.error('Папка assets/media не найдена в корне проекта:', ROOT); process.exit(1); }
console.log('Корень проекта:', ROOT);
console.log('Файлов в assets/media:', files.length);
let ok = 0, no = 0;
for (const f of files) {
    try {
        const r = await fetch(BASE + 'assets/media/' + f, { cache: 'no-store' });
        const ct = r.headers.get('content-type') || '';
        const len = r.headers.get('content-length') || '?';
        if (r.ok && !ct.includes('text/html')) { console.log(`✓ ${f} → ${r.status} ${ct} ${len} б`); ok++; }
        else { console.log(`✗ ${f} → ${r.status} ${ct}`); no++; }
    } catch (e) { console.log(`✗ ${f} → ${e.message} (сервер не запущен?)`); no++; }
}
const j = JSON.parse((await readFile(resolve(ROOT, 'data/media.json'), 'utf8')).replace(/^\uFEFF/, ''));
console.log('\nПоля Local в media.json:');
for (const [iso, r] of Object.entries(j.countries)) console.log(` ${iso}: flag=${r.flagLocal || '—'} coat=${r.coatLocal || '—'}`);
console.log(`\nОтдаётся: ${ok}, проблем: ${no}.`);
process.exit(no ? 1 : 0);
