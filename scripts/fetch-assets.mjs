// Скачивание медиа в репозиторий и перевод ссылок на локальные пути.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const OUT = resolve(ROOT, 'assets/media');
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const write = async (p, o) => writeFile(D(p), JSON.stringify(o, null, 2) + '\n', 'utf8');
const UA = 'AtlasEducacional/1.0 (educational reference)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
await mkdir(OUT, { recursive: true });

async function grab(url, base) {
    for (let i = 0; i < 4; i++) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': UA } });
            if (r.status === 429 || r.status >= 500) { await sleep(1500 * 2 ** i); continue; }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const buf = Buffer.from(await r.arrayBuffer());
            const ext = extname(new URL(url).pathname) || '.jpg';
            const name = base + ext.toLowerCase();
            await writeFile(resolve(OUT, name), buf);
            return 'assets/media/' + name;
        } catch (e) { if (i === 3) throw e; await sleep(1200 * 2 ** i); }
    }
}
const media = await read('media.json'), tourism = await read('tourism.json');
let ok = 0, bad = 0;
for (const [iso, r] of Object.entries(media.countries)) {
    for (const k of ['flag', 'coat']) {
        const url = r[k + 'Full'] && k === 'flag' ? r[k + 'Full'] : r[k + 'Thumb'];
        if (!url) continue;
        try { r[k + 'Local'] = await grab(url, `${iso}-${k}`); console.log('✓', iso, k); ok++; }
        catch (e) { console.log('✗', iso, k, e.message); bad++; }
        await sleep(350);
    }
}
for (const [name, r] of Object.entries(media.people)) {
    if (!r.thumb) continue;
    const slug = 'person-' + Buffer.from(name).toString('base64url').slice(0, 14);
    try { r.local = await grab(r.thumb, slug); console.log('✓', name); ok++; } catch (e) { console.log('✗', name, e.message); bad++; }
    await sleep(350);
}
for (const p of tourism.items) {
    if (!p.thumb) continue;
    try { p.local = await grab(p.thumb, 'place-' + p.id); console.log('✓', p.id); ok++; } catch (e) { console.log('✗', p.id, e.message); bad++; }
    await sleep(350);
}
const credits = [];
for (const [iso, r] of Object.entries(media.countries)) for (const k of ['flag', 'coat']) if (r[k + 'Local']) credits.push({ file: r[k + 'Local'], kind: k, country: iso, source: r[k + 'Page'], license: r[k + 'License'], artist: r[k + 'Artist'] });
for (const p of tourism.items) if (p.local) credits.push({ file: p.local, kind: 'place', id: p.id, source: p.page, license: 'см. страницу файла Wikimedia Commons', file_commons: p.file });
await write('media.json', media); await write('tourism.json', tourism);
await write('credits.json', { generatedAt: new Date().toISOString(), items: credits });
console.log(`\nСкачано ${ok} файлов, ошибок ${bad}. Создан data/credits.json для страницы лицензий.`);
