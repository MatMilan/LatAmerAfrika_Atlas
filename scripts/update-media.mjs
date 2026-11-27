// Пакетный резолв медиа. Повторно обрабатывает только недостающее; --force обновляет всё.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const write = async (p, o) => writeFile(D(p), JSON.stringify(o, null, 2) + '\n', 'utf8');
const UA = 'AtlasEducacional/1.0 (educational reference; +https://github.com/)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const today = () => new Date().toISOString().slice(0, 10);
const CHECK = process.argv.includes('--check');
const FORCE = process.argv.includes('--force');
const isRemote = u => /^https?:\/\//i.test(u);

async function request(url, tries = 5) {
    let last;
    for (let i = 0; i < tries; i++) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
            if (r.status === 429 || r.status >= 500) {
                const ra = Number(r.headers.get('retry-after')) || 0;
                const wait = ra ? ra * 1000 : 1200 * 2 ** i + Math.random() * 600;
                console.log(`   HTTP ${r.status} — пауза ${Math.round(wait)} мс (${i + 1}/${tries})`);
                await sleep(wait); last = new Error('HTTP ' + r.status); continue;
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return await r.json();
        } catch (e) { last = e; if (i < tries - 1) await sleep(1200 * 2 ** i); }
    }
    throw last;
}
const chunks = (a, n) => a.reduce((r, v, i) => (i % n ? r[r.length - 1].push(v) : r.push([v]), r), []);

async function commonsInfo(files) {
    const out = new Map();
    for (const group of chunks([...new Set(files)], 40)) {
        if (!group.length) continue;
        const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&titles=' +
            group.map(f => 'File:' + f).join('|').replace(/\|/g, '%7C');
        try {
            const j = await request(u);
            const norm = new Map((j.query?.normalized || []).map(n => [n.from, n.to]));
            for (const p of Object.values(j.query?.pages || {})) {
                const key = (norm.get(p.title) || p.title).replace(/^File:/, '');
                const ii = p.imageinfo?.[0];
                out.set(key, p.missing !== undefined || !ii ? null : {
                    file: key, thumb: ii.thumburl || ii.url, full: ii.url,
                    page: ii.descriptionurl || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(key)}`,
                    license: strip(ii.extmetadata?.LicenseShortName?.value) || 'см. страницу файла',
                    artist: strip(ii.extmetadata?.Artist?.value) || 'автор не указан'
                });
            }
            for (const f of group) if (!out.has(f)) out.set(f, null);
        } catch (e) { console.log('✗ Commons пакет:', e.message); for (const f of group) out.set(f, null); }
        await sleep(900);
    }
    return out;
}
async function commonsSearch(term) {
    const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&list=search&srnamespace=6&srlimit=10&srsearch=' + encodeURIComponent(term);
    try {
        const j = await request(u);
        return (j.query?.search || []).map(s => s.title.replace(/^File:/, '')).filter(f => /\.svg$/i.test(f));
    } catch { return []; }
}
async function wikiImages(items) {
    const byLang = {};
    for (const it of items) { const l = it.lang || 'en'; (byLang[l] ||= []).push(it.title); }
    const found = new Map();
    for (const [lang, titles] of Object.entries(byLang)) {
        for (const group of chunks([...new Set(titles)], 40)) {
            const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=original|thumbnail|name&pithumbsize=900&titles=` +
                group.join('|').replace(/\|/g, '%7C');
            try {
                const j = await request(u);
                const chain = new Map();
                for (const n of j.query?.normalized || []) chain.set(n.from, n.to);
                for (const r of j.query?.redirects || []) chain.set(r.from, r.to);
                const follow = t => { let x = t, i = 0; while (chain.has(x) && i++ < 5) x = chain.get(x); return x; };
                const pages = new Map(Object.values(j.query?.pages || {}).map(p => [p.title, p]));
                for (const t of group) {
                    const p = pages.get(follow(t));
                    found.set(lang + ':' + t, !p || p.missing !== undefined ? null : {
                        thumb: p.thumbnail?.source || p.original?.source || null,
                        full: p.original?.source || p.thumbnail?.source || null,
                        file: p.pageimage || null,
                        page: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title)}`
                    });
                }
            } catch (e) { console.log(`✗ ${lang}.wikipedia пакет:`, e.message); for (const t of group) found.set(lang + ':' + t, null); }
            await sleep(900);
        }
    }
    return found;
}

const media = await read('media.json');
const tourism = await read('tourism.json');
let ok = 0, bad = 0;

/* ---------------- ПРОВЕРКА ---------------- */
if (CHECK) {
    const targets = [];
    for (const [iso, r] of Object.entries(media.countries))
        for (const k of ['flag', 'coat']) {
            const url = r[k + 'Local'] || r[k + 'Thumb'] || (r[k]?.[0] ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(r[k][0])}` : null);
            if (!url) { console.log(`· ${iso}/${k}: не задан`); bad++; continue; }
            targets.push([`${iso}/${k}`, url]);
        }
    for (const [name, r] of Object.entries(media.people)) {
        const url = r.local || r.thumb;
        if (!url) { console.log(`· ${name}: монограмма (фото не найдено)`); continue; }
        targets.push([name, url]);
    }
    for (const p of tourism.items) {
        const url = p.local || p.thumb || p.img;
        if (!url) { console.log(`· place ${p.id}: фото не закреплено`); bad++; continue; }
        targets.push([`place ${p.id}`, url]);
    }
    for (const [label, url] of targets) {
        if (!isRemote(url)) {
            try {
                const s = await stat(resolve(ROOT, url));
                if (s.size > 0) { console.log(`✓ ${label} → локальный, ${(s.size / 1024).toFixed(0)} КБ`); ok++; }
                else { console.log(`✗ ${label} → пустой файл ${url}`); bad++; }
            } catch { console.log(`✗ ${label} → файла нет: ${url}`); bad++; }
            continue;
        }
        try {
            const r = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA } });
            console.log(`${r.ok ? '✓' : '✗'} ${label} → ${r.status}`); r.ok ? ok++ : bad++;
        } catch (e) { console.log(`✗ ${label} → ${e.message}`); bad++; }
        await sleep(220);
    }
    console.log(`\nИтого: ${ok} доступно, ${bad} требует правки.`);
    process.exit(bad ? 1 : 0);
}

/* ---------------- ФЛАГИ И ГЕРБЫ ---------------- */
const need = [];
for (const r of Object.values(media.countries))
    for (const k of ['flag', 'coat']) if (FORCE || !r[k + 'Thumb']) need.push(...(r[k] || []));
console.log(need.length ? `Commons: проверяем ${new Set(need).size} имён…` : 'Commons: все флаги и гербы уже закреплены');
const info = await commonsInfo(need);

for (const [iso, r] of Object.entries(media.countries)) {
    for (const k of ['flag', 'coat']) {
        if (!FORCE && r[k + 'Thumb']) { ok++; continue; }
        let hit = (r[k] || []).map(f => info.get(f)).find(Boolean);

        if (!hit && k === 'coat') {
            for (const term of r.coatSearch || []) {
                const cands = await commonsSearch(term);
                await sleep(700);
                if (!cands.length) continue;
                const ci = await commonsInfo(cands.slice(0, 6));
                hit = cands.map(f => ci.get(f)).find(Boolean);
                if (hit) { console.log(`   ${iso}/coat найден поиском: ${hit.file}`); break; }
            }
            if (!hit && r.coatWiki) {
                const wi = await wikiImages([r.coatWiki]);
                const w = wi.get((r.coatWiki.lang || 'en') + ':' + r.coatWiki.title);
                if (w?.file) {
                    const ci = await commonsInfo([w.file]);
                    hit = ci.get(w.file);
                    if (hit) console.log(`   ${iso}/coat взят из статьи Wikipedia: ${hit.file}`);
                }
            }
        }
        if (!hit) { console.log(`✗ ${iso}/${k}: не найдено`); bad++; continue; }
        r[k] = [hit.file, ...(r[k] || []).filter(x => x !== hit.file)];
        r[k + 'Thumb'] = hit.thumb; r[k + 'Full'] = hit.full; r[k + 'Page'] = hit.page;
        r[k + 'License'] = hit.license; r[k + 'Artist'] = hit.artist;
        delete r[k + 'Local'];
        console.log(`✓ ${iso}/${k}: ${hit.file} · ${hit.license}`); ok++;
    }
}

/* ---------------- ПЕРСОНЫ И МЕСТА ---------------- */
const targets = [];
for (const [name, r] of Object.entries(media.people)) {
    if (!FORCE && r.thumb) { ok++; continue; }
    for (const w of [r.wiki, ...(r.alts || [])]) if (w) targets.push({ ...w, ref: r, label: name });
}
for (const p of tourism.items) {
    if (!FORCE && p.thumb) { ok++; continue; }
    for (const w of [p.wiki, ...(p.alts || [])]) if (w) targets.push({ ...w, ref: p, label: p.id, place: true });
}
console.log(targets.length ? `Wikipedia: проверяем ${targets.length} заголовков…` : 'Wikipedia: все изображения уже закреплены');
const imgs = await wikiImages(targets);
const done = new Set();
for (const t of targets) {
    if (done.has(t.label)) continue;
    const hit = imgs.get((t.lang || 'en') + ':' + t.title);
    if (!hit?.thumb) continue;
    done.add(t.label);
    t.ref.thumb = hit.thumb; t.ref.img = hit.full; t.ref.page = hit.page;
    t.ref.wiki = { lang: t.lang || 'en', title: t.title };
    delete t.ref.local;
    if (t.place) t.ref.file = hit.file;
    console.log(`✓ ${t.label}`); ok++;
}
for (const [name, r] of Object.entries(media.people)) if (!r.thumb) console.log(`· ${name}: фото нет — монограмма`);
for (const p of tourism.items) if (!p.thumb) { console.log(`· ${p.id}: фото нет — заглушка`); bad++; }

media.generatedAt = today(); tourism.generatedAt = today();
await write('media.json', media);
await write('tourism.json', tourism);
console.log(`\nГотово: ${ok} закреплено, ${bad} без изображения.`);
