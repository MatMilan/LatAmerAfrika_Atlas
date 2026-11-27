// scripts/update.mjs — сборка 2026-11-21c
// Задачи: news | officials | indicators | geo | all
// Флаги: --verbose (подробный журнал), --single (только одиночные запросы показателей)
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD = '2026-11-21c';
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const D = p => resolve(ROOT, 'data', p);
const read = async p => JSON.parse((await readFile(D(p), 'utf8')).replace(/^\uFEFF/, ''));
const write = async (p, o) => writeFile(D(p), JSON.stringify(o, null, 2) + '\n', 'utf8');
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const UA = 'AtlasEducacional/1.0 (educational reference; +https://github.com/)';
const VERBOSE = process.argv.includes('--verbose');
const SINGLE = process.argv.includes('--single');
const log = (...a) => console.log('[update]', ...a);
const dbg = (...a) => { if (VERBOSE) console.log('[update:dbg]', ...a); };
const fail = (...a) => console.warn('[update:warn]', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function request(url, { tries = 5, base = 900, as = 'json', headers = {} } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : '*/*', ...headers } });
      if (r.status === 429 || r.status >= 500) {
        const ra = Number(r.headers.get('retry-after')) || 0;
        const wait = ra ? ra * 1000 : base * 2 ** i + Math.random() * 500;
        fail(`HTTP ${r.status} — пауза ${Math.round(wait)} мс, попытка ${i + 1}/${tries}`);
        await sleep(wait); last = new Error('HTTP ' + r.status); continue;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return as === 'json' ? await r.json() : await r.text();
    } catch (e) { last = e; if (i < tries - 1) await sleep(base * 2 ** i); }
  }
  throw last || new Error('запрос не удался');
}
const chunks = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
const strip = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? strip(m[1]) : ''; };

/* ================= ПОКАЗАТЕЛИ ================= */
async function indicators() {
  log('сборка индикаторов: v3 (перечень экономик + все страницы + поштучный добор)');
  const src = await read('sources.json');
  const cat = await read('countries.json');
  const out = await read('indicators.json');
  out.records = out.records || {};

  const iId = cat.schema.indexOf('id'), iIso3 = cat.schema.indexOf('iso3');
  const idByIso3 = {}, iso3ById = {}, idByIso2 = {}, idByNum = {};
  for (const r of cat.rows) {
    const id = r[iId], iso3 = String(r[iIso3]).toUpperCase();
    idByIso3[iso3] = id; iso3ById[id] = iso3; idByIso2[id.toUpperCase()] = id;
  }
  for (const [id, m] of Object.entries(src.countries)) {
    if (!idByIso3[String(m.iso3).toUpperCase()]) { idByIso3[String(m.iso3).toUpperCase()] = id; iso3ById[id] = String(m.iso3).toUpperCase(); }
    if (m.m49) idByNum[String(Number(m.m49))] = id;
  }
  const catalog = Object.keys(iso3ById);
  const resolveId = rec => {
    const a = String(rec.countryiso3code || '').toUpperCase();
    if (a && idByIso3[a]) return idByIso3[a];
    const b = String(rec.country?.id || '').toUpperCase();
    if (b && idByIso3[b]) return idByIso3[b];
    if (b && idByIso2[b]) return idByIso2[b];
    const n = String(Number(b));
    return (n && idByNum[n]) || null;
  };

  // Перечень экономик: отсекаем территории, которых нет в базе, ДО пакетных запросов.
  const economies = new Set();
  try {
    let page = 1, pages = 1;
    do {
      const j = await request(`${src.worldBank.endpoint}/country?format=json&per_page=400&page=${page}`);
      pages = Number(j?.[0]?.pages || 1);
      for (const c of j?.[1] || []) if (c.id && c.capitalCity) economies.add(String(c.id).toUpperCase());
      dbg(`перечень экономик: страница ${page}/${pages}, накоплено ${economies.size}`);
      page++; await sleep(400);
    } while (page <= pages);
    log('экономик в справочнике Всемирного банка:', economies.size);
  } catch (e) { fail('перечень экономик недоступен:', e.message, '— фильтровать не будем'); }

  const valid = economies.size ? catalog.filter(id => economies.has(iso3ById[id])) : catalog;
  const notEconomy = economies.size ? catalog.filter(id => !economies.has(iso3ById[id])) : [];
  if (notEconomy.length) log('не выделены в отдельную экономику:', notEconomy.join(', '));
  log('запрашиваем показателей по', valid.length, 'экономикам');

  const noData = {}, errored = {};
  let got = 0;
  const indicatorsList = src.worldBank.indicators;

  for (const ind of indicatorsList) {
    const best = new Map();
    const absorb = rows => {
      for (const r of rows) {
        if (!r || r.value == null) continue;
        const id = resolveId(r); if (!id) continue;
        if (!best.has(id) || Number(best.get(id).date) < Number(r.date)) best.set(id, r);
      }
    };

    if (!SINGLE) {
      for (const group of chunks(valid.map(id => iso3ById[id]), 12)) {
        let page = 1, pages = 1, rows = 0;
        do {
          const url = `${src.worldBank.endpoint}/country/${group.join(';')}/indicator/${ind}?format=json&per_page=1000&date=2000:2026&page=${page}`;
          try {
            const j = await request(url);
            const meta = j?.[0] || {};
            pages = Number(meta.pages || 1);
            const batch = Array.isArray(j?.[1]) ? j[1] : [];
            rows += batch.length; absorb(batch);
            dbg(`${ind} chunk[${group.length}] стр.${page}/${pages} записей:${batch.length} total:${meta.total ?? '?'}`);
            if (!Array.isArray(j?.[1]) && meta.message) fail(ind, JSON.stringify(meta.message).slice(0, 220));
          } catch (e) { fail(ind, group.join(','), 'стр.' + page, e.message); pages = page; }
          page++; await sleep(420);
        } while (page <= pages);
        const returned = new Set();
        dbg(`${ind}: чанк ${group[0]}…${group[group.length - 1]} дал ${rows} записей`);
      }
    }

    const missing = valid.filter(id => !best.has(id));
    if (missing.length) log(`${ind}: поштучно добираем ${missing.length}`);
    for (const id of missing) {
      const iso3 = iso3ById[id];
      try {
        const j = await request(`${src.worldBank.endpoint}/country/${iso3}/indicator/${ind}?format=json&mrnev=1`);
        const batch = Array.isArray(j?.[1]) ? j[1] : [];
        if (batch.length) absorb(batch);
        else { (noData[id] ||= []).push(ind); dbg(`${ind} ${iso3}: ряд пуст — показателя нет в базе`); }
      } catch (e) { (errored[id] ||= []).push(ind); fail(ind, iso3, e.message); }
      await sleep(360);
    }

    for (const [id, rec] of best) {
      const cur = out.records[id] || { values: {} };
      cur.values = cur.values || {};
      cur.values[ind] = { value: rec.value, year: String(rec.date), url: `https://data.worldbank.org/indicator/${ind}?locations=${iso3ById[id]}` };
      cur.retrievedAt = now();
      out.records[id] = cur; got++;
    }
    log(`${ind}: получено ${best.size} из ${valid.length} экономик`);
  }

  out.generatedAt = now();
  out.notEconomies = notEconomy;
  out.noData = noData;
  out.note = `World Bank API v2: перечень экономик, чтение всех страниц, поштучный добор. Обновлено значений: ${got}. Вне базы: ${notEconomy.join(', ') || 'нет'}.`;
  await write('indicators.json', out);

  const total = indicatorsList.length;
  for (const id of catalog) {
    if (notEconomy.includes(id)) { log(`${id}: вне базы Всемирного банка — показатели не применяются`); continue; }
    const n = Object.keys(out.records[id]?.values || {}).length;
    const gaps = noData[id] || [], errs = errored[id] || [];
    log(`${id}: ${n}/${total}${gaps.length ? ` · нет в базе: ${gaps.join(', ')}` : ''}${errs.length ? ` · ошибки запроса: ${errs.join(', ')}` : ''}`);
  }
  return { changed: true };
}

/* ================= ГРАНИЦЫ ================= */
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-12;
  let idx = -1, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}
async function geo() {
  const src = await read('sources.json');
  const cat = await read('countries.json');
  const want = new Set(cat.rows.map(r => r[cat.schema.indexOf('id')]));
  const mirrors = r => [
    `https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_${r}_admin_0_countries.geojson`,
    src.geo.source.replace('110m', r)
  ];
  const load = async r => { let last; for (const u of mirrors(r)) { try { return await request(u); } catch (e) { last = e; } } throw last; };
  const epsWorld = src.geo.simplifyTolerance, epsCat = 0.006, prec = 4;
  const round = p => [+p[0].toFixed(prec), +p[1].toFixed(prec)];
  const convert = (f, eps) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const simp = polys.map(poly => poly.map(ring => { const s = rdp(ring, eps).map(round); return s.length >= 4 ? s : ring.map(round); })).filter(p => p[0].length >= 4);
    if (!simp.length) return null;
    const iso = String(f.properties.ISO_A2_EH || f.properties.ISO_A2 || '').toLowerCase();
    return { type: 'Feature', properties: { iso, m49: String(f.properties.ISO_N3 || ''), name: f.properties.NAME || f.properties.ADMIN }, geometry: { type: 'MultiPolygon', coordinates: simp } };
  };
  const rawWorld = await load('110m');
  const world = [];
  for (const f of rawWorld.features) { const c = convert(f, epsWorld); if (c && /^[a-z]{2}$/.test(c.properties.iso)) world.push(c); }
  let rawCat;
  try { rawCat = await load('50m'); } catch (e) { fail('50m недоступен, добираем из 110m:', e.message); rawCat = rawWorld; }
  const mine = [], seen = new Set();
  for (const f of rawCat.features) {
    const iso = String(f.properties.ISO_A2_EH || f.properties.ISO_A2 || '').toLowerCase();
    if (!want.has(iso)) continue;
    const c = convert(f, epsCat); if (!c) continue;
    mine.push(c); seen.add(iso);
  }
  for (const f of rawWorld.features) {
    const iso = String(f.properties.ISO_A2_EH || f.properties.ISO_A2 || '').toLowerCase();
    if (!want.has(iso) || seen.has(iso)) continue;
    const c = convert(f, epsCat); if (!c) continue;
    mine.push(c); seen.add(iso);
  }
  const still = [...want].filter(id => !seen.has(id));
  if (still.length) {
    const prev = await read('geo/countries.json').catch(() => ({ features: [] }));
    for (const f of prev.features) if (still.includes(f.properties?.iso)) { mine.push(f); seen.add(f.properties.iso); log(`${f.properties.iso}: сохранён прежний локальный контур`); }
  }
  const stamp = `Мировой фон: Natural Earth 110m. Каталог: Natural Earth 50m, упрощение ${epsCat}. Сгенерировано ${today()}. Сборка ${BUILD}.`;
  await write('geo/world.json', { type: 'FeatureCollection', note: stamp, features: world });
  await write('geo/countries.json', { type: 'FeatureCollection', note: stamp, features: mine });
  log(`мировых контуров: ${world.length} · каталог: ${mine.length}/${want.size}`);
  const left = [...want].filter(id => !seen.has(id));
  if (left.length) fail('без контура остались:', left.join(', '));
  return { changed: true };
}

/* ================= ДОЛЖНОСТНЫЕ ЛИЦА ================= */
async function officials() {
  const src = await read('sources.json');
  const cur = await read('officials.json');
  const wd = src.wikidata;
  const values = Object.entries(src.countries).map(([id, m]) => `("${id}" wd:${m.qid})`).join(' ');
  const q = `SELECT ?iso ?hsLabel ?hgLabel WHERE {
    VALUES (?iso ?c) { ${values} }
    OPTIONAL { ?c wdt:${wd.properties.headOfState} ?hs }
    OPTIONAL { ?c wdt:${wd.properties.headOfGovernment} ?hg }
    OPTIONAL { ?c wdt:P1308 ?fm }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "ru,pt,en,es,fr,ar". }
  }`;
  let j;
  try { j = await request(`${wd.endpoint}?format=json&query=${encodeURIComponent(q)}`, { headers: { 'User-Agent': wd.userAgent, Accept: 'application/sparql-results+json' } }); }
  catch (e) {
    fail('Wikidata недоступна:', e.message, '— прежние значения сохранены');
    for (const rows of Object.values(cur.records)) for (const r of rows) if (r.status === 'verified') r.status = 'stale';
    cur.generatedAt = now(); await write('officials.json', cur); return { changed: true };
  }
  let n = 0;
  for (const b of j.results?.bindings || []) {
    const iso = b.iso?.value, rows = cur.records[iso]; if (!rows) continue;
    const set = (re, name) => { const r = rows.find(x => re.test(x.role)); if (r && name) { r.name = name; r.asOf = today(); r.status = 'verified'; n++; } };
    set(/Президент|Глава государства|Король|Губернатор/i, b.hsLabel?.value);
    set(/Премьер|Глава правительства|Председатель Совета министров/i, b.hgLabel?.value);
    set(/Министр иностранных дел|Министр внешних|Министр международных|Народный министр иностранных дел|Министр иностранных дел и вероисповедания|Министр иностранных дел и мобильности человека|Министр иностранных дел и внешней торговли|Министр иностранных дел и дел Карибского|Министр иностранных дел и сотрудничества|Народный министр иностранных дел/, b.fmLabel?.value);
    for (const r of rows) if (/иностранных|внешних|внешне/i.test(r.role)) r.status = 'review';
  }
  cur.generatedAt = now();
  cur.note = `Пакетная сверка P35/P6 через Wikidata. Подтверждено значений: ${n}. Министры иностранных дел требуют официальной сверки. Сборка ${BUILD}.`;
  await write('officials.json', cur);
  log('подтверждено имён:', n);
  return { changed: true };
}

/* ================= НОВОСТИ ================= */
function categorize(h) {
  const map = { 'спорт': ['football', 'futebol', 'sport', 'olimp', 'copa'], 'экономика': ['econom', 'gdp', 'inflation', 'mercado', 'trade', 'petróleo', 'oil', 'bank'], 'наука': ['research', 'science', 'stud', 'pesquis', 'universi', 'climate'], 'культура': ['cultur', 'music', 'festival', 'film', 'arte', 'book'], 'погода': ['weather', 'cyclone', 'chuva', 'rain', 'storm', 'drought'], 'чрезвычайные ситуации': ['emergency', 'flood', 'earthquake', 'acidente', 'rescue'], 'политика': ['election', 'president', 'governo', 'parliament', 'minister', 'elei'] };
  for (const [k, ws] of Object.entries(map)) if (ws.some(w => h.includes(w))) return k;
  return 'общество';
}
async function translateBatch(items, cfg) {
  if (!items.length) return items;
  const lt = process.env[cfg.envUrl];
  const email = process.env.MYMEMORY_EMAIL || '';
  let budget = cfg.budgetChars || 4500, used = 0;
  for (const it of items) {
    const srcLang = (it.lang || 'pt').slice(0, 2);
    if (lt) {
      try {
        const r = await fetch(lt.replace(/\/$/, '') + '/translate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ q: it.original, source: 'auto', target: cfg.target, format: 'text', api_key: process.env[cfg.envKey] || '' }) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        if (j.translatedText) { it.ru = j.translatedText; it.translationStatus = 'ok'; it.translationProvider = 'libretranslate'; continue; }
      } catch (e) { fail('LibreTranslate:', e.message); }
    }
    if (!cfg.mymemory) continue;
    if (used + it.original.length > budget) { fail('лимит перевода исчерпан — остальные заголовки останутся pending'); break; }
    try {
      const u = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(it.original)}&langpair=${srcLang}|${cfg.target}${email ? '&de=' + encodeURIComponent(email) : ''}`;
      const j = await request(u);
      const t = j.responseData?.translatedText;
      if (j.responseStatus === 200 && t && !/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) { it.ru = t; it.translationStatus = 'ok'; it.translationProvider = 'mymemory'; used += it.original.length; }
      else fail('MyMemory:', j.responseDetails || 'нет перевода');
    } catch (e) { fail('MyMemory:', e.message); }
    await sleep(400);
  }
  if (used) log('переведено через MyMemory:', used, 'символов');
  return items;
}
async function news() {
  const src = await read('sources.json');
  const policy = src.newsPolicy;
  const deny = [...policy.denylist, ...(policy.sensitive || [])];
  const seen = new Set(), collected = [];
  for (const feed of src.feeds) {
    if (feed.enabled === false) { log(feed.id, 'отключена в sources.json'); continue; }
    try {
      const xml = await request(feed.url, { as: 'text', tries: 3 });
      const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
      log(feed.id, 'записей:', blocks.length);
      for (const b of blocks) {
        const title = tag(b, 'title');
        let link = tag(b, 'link');
        if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
        const date = new Date(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
        if (!title || !link || isNaN(date)) continue;
        if ((Date.now() - date) / 864e5 > policy.maxAgeDays) continue;
        const hay = (title + ' ' + (tag(b, 'description') || tag(b, 'summary'))).toLowerCase();
        if (deny.some(w => hay.includes(w)) || seen.has(link)) continue;
        seen.add(link);
        const iso = Object.entries(src.countries).find(([, c]) => c.newsKeys.some(k => hay.includes(k.toLowerCase())))?.[0];
        if (!iso) continue;
        collected.push({ id: 'n' + Buffer.from(link).toString('base64url').slice(0, 12), country: iso, date: date.toISOString().slice(0, 10), category: categorize(hay), source: feed.title, url: link, original: title, lang: feed.lang || 'pt', ru: null, translationStatus: 'pending' });
      }
    } catch (e) {
      fail(feed.id, /fetch failed|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|certificate/i.test(e.message) ? 'хост недоступен из вашей сети — поставьте "enabled": false' : e.message);
    }
    await sleep(600);
  }
  const per = {}, items = [];
  for (const it of (await translateBatch(collected, src.translation)).sort((a, b) => b.date.localeCompare(a.date))) {
    per[it.country] = (per[it.country] || 0) + 1;
    if (per[it.country] <= policy.perCountry) items.push(it);
  }
  if (!items.length) { fail('новых материалов нет — файл не изменён'); return { changed: false }; }
  const ru = items.filter(i => i.ru).length;
  await write('news.json', { mode: 'live', generatedAt: now(), cadenceDays: 1, note: `RSS-агрегация. Переведено ${ru} из ${items.length}. Машинный перевод требует редакторской проверки. Сборка ${BUILD}.`, items });
  log(`новостей: ${items.length}, с русским переводом: ${ru}`);
  return { changed: true };
}

const TASKS = { news, officials, indicators, geo };
const arg = process.argv[2] || 'all';
const list = arg === 'all' ? ['news', 'officials', 'indicators'] : [arg];
log('update.mjs сборка', BUILD);
for (const t of list) {
  if (!TASKS[t]) { console.error('Неизвестная задача:', t, '· доступно:', Object.keys(TASKS).join(', '), 'all'); process.exit(1); }
  log('задача:', t);
  try { await TASKS[t](); } catch (e) { console.error('[update:error]', t, e.message); process.exitCode = 1; }
}
log('готово');
