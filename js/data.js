// js/data.js — загрузка, кэш, статусы свежести, живые показатели World Bank.
export const CADENCE = { news: 1, officials: 7, indicators: 365 };
export const WB = {
  'SP.POP.TOTL':      { label: 'Население', unit: 'чел.', fmt: 'int' },
  'NY.GDP.MKTP.CD':   { label: 'ВВП (тек. US$)', unit: 'US$', fmt: 'money' },
  'NY.GDP.PCAP.CD':   { label: 'ВВП на душу', unit: 'US$', fmt: 'num' },
  'SP.URB.TOTL.IN.ZS':{ label: 'Городское население', unit: '%', fmt: 'pct' },
  'SP.DYN.LE00.IN':   { label: 'Ожидаемая продолжительность жизни', unit: 'лет', fmt: 'num' },
  'SL.UEM.TOTL.ZS':   { label: 'Безработица', unit: '%', fmt: 'pct' }
};
const BASE = 'data/';
const cache = new Map();
export const state = { countries: [], regions: {}, sources: {}, officials: null, indicators: null, news: null, geo: null, context: null, errors: [] };

const stripBom = s => s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s;

export async function jget(path, { fresh = false } = {}) {
  if (!fresh && cache.has(path)) return cache.get(path);
  const r = await fetch(BASE + path, { cache: fresh ? 'no-store' : 'default' });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const text = stripBom(await r.text());
  let j;
  try { j = JSON.parse(text); }
  catch (e) { throw new Error(`${path}: повреждённый JSON — ${e.message}`); }
  cache.set(path, j);
  return j;
}

export async function loadCore() {
  // Обязательное ядро: без него сайт не имеет смысла.
  const [c, reg, src] = await Promise.all([jget('countries.json'), jget('regions.json'), jget('sources.json')]);
  state.regions = Object.fromEntries(reg.regions.map(r => [r.id, r]));
  state.countries = c.rows.map(row => Object.fromEntries(c.schema.map((k, i) => [k, row[i]])));
  state.countriesMeta = { generatedAt: c.generatedAt, cadenceDays: c.cadenceDays, schema: c.schema };
  state.sources = src;
  state.warnings = [];

  // Необязательные слои: повреждение одного не должно ломать весь проект.
  const optional = [
    ['officials.json', 'officials', { records: {} }],
    ['indicators.json', 'indicators', { records: {} }],
    ['news.json', 'news', { mode: 'archive', items: [] }],
    ['deferred.json', 'deferred', { items: {} }],
    ['statuses.json', 'statuses', { items: {} }]
  ];
  await Promise.all(optional.map(async ([file, key, fallback]) => {
    try { state[key] = await jget(file); }
    catch (e) {
      state[key] = { ...fallback, generatedAt: null, cadenceDays: 1, broken: true };
      state.warnings.push(`${file} — ${e.message}`);
    }
  }));
  return state;
}
export async function loadGeo() {
  if (state.geo) return state;
  const [g, ctx] = await Promise.all([jget('geo/countries.json'), jget('geo/context.json')]);
  state.geo = g; state.context = ctx;
  return state;
}
export async function loadProfile(id) {
  if (cache.has('p:' + id)) return cache.get('p:' + id);
  const p = await jget(`profiles/${id}.json`);
  cache.set('p:' + id, p);
  return p;
}
export const byId = id => state.countries.find(c => c.id === id);
export const regionOf = c => state.regions[c.region] || { name: '—', color: '#12556f' };
export const inRegion = rid => state.countries.filter(c => c.region === rid);

export const daysBetween = (a, b) => Math.floor((b - a) / 864e5);
export function freshness(generatedAt, cadenceDays) {
  if (!generatedAt) return { status: 'empty', days: null, label: 'нет данных' };
  const d = daysBetween(new Date(generatedAt), new Date());
  if (d > cadenceDays) return { status: 'stale', days: d, label: `просрочено на ${d - cadenceDays} дн.` };
  return { status: 'verified', days: d, label: d === 0 ? 'обновлено сегодня' : `${d} дн. назад` };
}
export const STATUS_RU = { verified: 'подтверждено', review: 'требует проверки', stale: 'устарело', empty: 'нет данных' };

// --- Живые показатели Всемирного банка (CORS разрешён источником) ---
const LS_WB = 'atlas:wb';
const wbCache = (() => { try { return JSON.parse(localStorage.getItem(LS_WB)) || {}; } catch { return {}; } })();
export function wbCached(iso3) { return wbCache[iso3] || null; }
export async function wbFetch(iso3) {
  const keys = Object.keys(WB);
  const out = { retrievedAt: new Date().toISOString(), values: {} };
  const results = await Promise.allSettled(keys.map(async k => {
    const url = `https://api.worldbank.org/v2/country/${iso3}/indicator/${k}?format=json&mrnev=1`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const rec = Array.isArray(j) && Array.isArray(j[1]) ? j[1][0] : null;
    if (!rec || rec.value == null) return;
    out.values[k] = { value: rec.value, year: rec.date, url: `https://data.worldbank.org/indicator/${k}?locations=${iso3}` };
  }));
  out.ok = results.some(r => r.status === 'fulfilled') && Object.keys(out.values).length > 0;
  if (out.ok) { wbCache[iso3] = out; try { localStorage.setItem(LS_WB, JSON.stringify(wbCache)); } catch {} }
  return out;
}
export function indicatorsFor(c) {
  const seeded = state.indicators?.records?.[c.id]?.values || {};
  const live = wbCached(c.iso3);
  const values = Object.keys(seeded).length ? seeded : (live?.values || {});
  const at = Object.keys(seeded).length ? state.indicators.records[c.id].retrievedAt : live?.retrievedAt || null;
  const notEconomy = (state.indicators?.notEconomies || []).includes(c.id);
  const noData = state.indicators?.noData?.[c.id] || [];
  return {
    values, at, notEconomy, noData,
    origin: Object.keys(seeded).length ? 'репозиторий' : live ? 'живой запрос' : null
  };
}
export function fmtIndicator(key, v) {
  if (v == null) return '—';
  const t = WB[key]?.fmt;
  if (t === 'money') return v >= 1e12 ? (v / 1e12).toFixed(2) + ' трлн' : v >= 1e9 ? (v / 1e9).toFixed(1) + ' млрд' : v >= 1e6 ? (v / 1e6).toFixed(1) + ' млн' : String(Math.round(v));
  if (t === 'int') return new Intl.NumberFormat('ru-RU').format(Math.round(v));
  if (t === 'pct') return v.toFixed(1) + '%';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(v);
}
export function newsFor(id) {
  const n = state.news;
  if (!n) return { mode: 'empty', items: [] };
  const items = (n.items || []).filter(i => i.country === id);
  return { mode: n.mode, generatedAt: n.generatedAt, items };
}
export function officialsFor(id) {
  const r = state.officials?.records?.[id];
  return { generatedAt: state.officials?.generatedAt || null, rows: r || [] };
}
export function validate() {
  const errors = [], warnings = [];
  const ids = state.countries.map(c => c.id);
  if (new Set(ids).size !== ids.length) errors.push('Повторяющиеся ISO-коды в countries.json');
  for (const c of state.countries) {
    for (const k of ['id', 'name', 'official', 'capital', 'region', 'iso3', 'area', 'languages', 'currency', 'government', 'lat', 'lng'])
      if (c[k] === undefined || c[k] === null || c[k] === '') errors.push(`${c.id}: пустое поле ${k}`);
    if (!state.regions[c.region]) errors.push(`${c.id}: неизвестный регион ${c.region}`);
    if (!/^[a-z]{2}$/.test(c.id)) errors.push(`${c.id}: код должен быть ISO 3166-1 alpha-2`);
    if (!/^[A-Z]{3}$/.test(c.iso3)) errors.push(`${c.id}: неверный ISO3`);
    if (!state.sources.countries?.[c.id]) errors.push(`${c.id}: нет записи в sources.json`);
    if (!state.officials?.records?.[c.id]?.length) warnings.push(`${c.id}: нет карточек должностных лиц`);
    if (!state.indicators?.records?.[c.id]) warnings.push(`${c.id}: показатели не загружены`);
  }
  if (state.geo) for (const f of state.geo.features) {
    if (!f.properties?.iso) errors.push('GeoJSON: фича без properties.iso');
    if (!['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) errors.push(`${f.properties?.iso}: геометрия не Polygon/MultiPolygon`);
  }
  for (const [k, cad] of Object.entries(CADENCE)) {
    const ds = state[k];
    const f = freshness(ds?.generatedAt, cad);
    if (f.status !== 'verified') warnings.push(`${k}: ${f.label}`);
  }
  return { errors, warnings };
}
export const deferredFor = (id, key) => state.deferred?.items?.[id]?.[key] || null;
export const statusOf = id => state.statuses?.items?.[id] || null;
export const dateLabel = c => statusOf(c.id) ? 'Ключевая дата' : 'Независимость';
export const deferredList = () => Object.entries(state.deferred?.items || {}).flatMap(([id, secs]) => Object.keys(secs).map(k => ({ id, key: k, ...secs[k] })));
