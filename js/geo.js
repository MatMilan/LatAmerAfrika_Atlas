// js/geo.js — мировые границы: локальный файл → CDN → кэш → локальный контур. Никогда не бросает.
import { jget, state } from './data.js';

const VERSION = 'v2';
const RES = {
    '110m': {
        label: 'Обзорная 110m',
        urls: [
            'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
            'https://unpkg.com/world-atlas@2/countries-110m.json',
            'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_admin_0_countries.geojson',
            'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson'
        ]
    },
    '50m': {
        label: 'Подробная 50m',
        urls: [
            'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
            'https://unpkg.com/world-atlas@2/countries-50m.json',
            'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_50m_admin_0_countries.geojson'
        ]
    }
};

// Числовой код ООН (M49). Дополняется полем m49 из sources.json.
const M49 = {
  br: 76, pt: 620, ao: 24, mz: 508, cv: 132, gw: 624, st: 678, gq: 226, tl: 626,
  ar: 32, cl: 152, pe: 604, co: 170, ec: 218, bo: 68, py: 600, uy: 858, ve: 862,
  gy: 328, sr: 740, mx: 484, bz: 84, gt: 320, hn: 340, sv: 222, ni: 558, cr: 188, pa: 591,
  cu: 192, ht: 332, do: 214, jm: 388, tt: 780, bs: 44, bb: 52, ag: 28, dm: 212, gd: 308, kn: 659, lc: 662, vc: 670, pr: 630, vi: 850, vg: 92, mq: 474, gp: 312, ms: 500,
  dz: 12, eg: 818, ly: 434, ma: 504, sd: 729, tn: 788, bw: 72, ls: 426, na: 516, sz: 748, za: 710,
  bj: 204, bf: 854, ci: 384, gm: 270, gh: 288, gn: 324, lr: 430, ml: 466, mr: 478, ne: 562, ng: 566, sn: 686, sl: 694, tg: 768,
  cm: 120, cf: 140, td: 148, cg: 178, cd: 180, ga: 266,
  km: 174, dj: 262, mg: 450, mu: 480, sc: 690, so: 706, er: 232, et: 231,
  bi: 108, ke: 404, mw: 454, rw: 646, tz: 834, ug: 800, ss: 728, zm: 894, zw: 716
};

// Латинские написания имён из Natural Earth / world-atlas.
const ALIASES = {
  br: ['brazil', 'brasil'], pt: ['portugal'], ao: ['angola'],
  mz: ['mozambique', 'mocambique'], cv: ['cape verde', 'cabo verde'],
  gw: ['guinea-bissau', 'guinea bissau'], st: ['sao tome and principe', 'sao tome e principe'],
  gq: ['eq. guinea', 'equatorial guinea', 'guinea ecuatorial'], tl: ['timor-leste', 'east timor'],
  ar: ['argentina'], cl: ['chile'], pe: ['peru'], co: ['colombia'], ec: ['ecuador'],
  bo: ['bolivia'], py: ['paraguay'], uy: ['uruguay'], ve: ['venezuela'],
  gy: ['guyana'], sr: ['suriname'], mx: ['mexico'], bz: ['belize'],
  gt: ['guatemala'], hn: ['honduras'], sv: ['el salvador'], ni: ['nicaragua'],
  cr: ['costa rica'], pa: ['panama'],
  cu: ['cuba'], ht: ['haiti'], do: ['dominican rep.', 'dominican republic'],
  jm: ['jamaica'], tt: ['trinidad and tobago'], bs: ['bahamas', 'the bahamas'],
  bb: ['barbados'], ag: ['antigua and barb.', 'antigua and barbuda'],
  dm: ['dominica'], gd: ['grenada'], kn: ['st. kitts and nevis', 'saint kitts and nevis'],
  lc: ['st. lucia', 'saint lucia'], vc: ['st. vin. and gren.', 'saint vincent and the grenadines', 'st. vincent and the grenadines'], pr: ['puerto rico'],
  vi: ['u.s. virgin islands', 'us virgin islands', 'virgin islands (u.s.)'],
  vg: ['british virgin islands', 'virgin islands (british)'],
  mq: ['martinique'], gp: ['guadeloupe'], ms: ['montserrat'],
  dz: ['algeria'], eg: ['egypt'], ly: ['libya'], ma: ['morocco'],
  sd: ['sudan'], tn: ['tunisia'], bw: ['botswana'], ls: ['lesotho'],
  na: ['namibia'], sz: ['eswatini', 'swaziland'], za: ['south africa', 's. africa'],
  bj: ['benin'], bf: ['burkina faso'], ci: ["cote d'ivoire", "côte d'ivoire", 'ivory coast'],
  gm: ['gambia', 'the gambia'], gh: ['ghana'], gn: ['guinea'],
  lr: ['liberia'], ml: ['mali'], mr: ['mauritania'], ne: ['niger'],
  ng: ['nigeria'], sn: ['senegal'], sl: ['sierra leone'], tg: ['togo'],
  cm: ['cameroon', 'cameroun'], cf: ['central african rep.', 'central african republic'],
  td: ['chad'], cg: ['congo', 'republic of the congo', 'congo-brazzaville'],
  cd: ['dem. rep. congo', 'democratic republic of the congo', 'congo-kinshasa', 'dr congo'],
  ga: ['gabon'],
  km: ['comoros'], dj: ['djibouti'], mg: ['madagascar'], mu: ['mauritius'],
  sc: ['seychelles'], so: ['somalia'], er: ['eritrea'], et: ['ethiopia'],
  bi: ['burundi'], ke: ['kenya'], mw: ['malawi'], rw: ['rwanda'],
  tz: ['tanzania'], ug: ['uganda'], ss: ['south sudan'],
  zm: ['zambia'], zw: ['zimbabwe']
};

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function catalogIndex() {
    const byNum = new Map(), byName = new Map();
    for (const c of state.countries) {
        const m = state.sources?.countries?.[c.id]?.m49 ?? M49[c.id];
        if (m != null) byNum.set(Number(m), c.id);
        for (const a of [c.name, ...(ALIASES[c.id] || [])]) byName.set(norm(a), c.id);
    }
    return { byNum, byName };
}

function decodeTopo(topo, objName) {
    const obj = topo.objects[objName] || topo.objects[Object.keys(topo.objects)[0]];
    const tf = topo.transform || { scale: [1, 1], translate: [0, 0] };
    const arcs = topo.arcs.map(arc => {
        let x = 0, y = 0;
        return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]]; });
    });
    const ring = idx => {
        const out = [];
        for (const i of idx) {
            const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
            out.push(...(out.length ? a.slice(1) : a));
        }
        return out;
    };
    return obj.geometries.map(g => {
        let geometry = null;
        if (g.type === 'Polygon') geometry = { type: 'Polygon', coordinates: g.arcs.map(ring) };
        else if (g.type === 'MultiPolygon') geometry = { type: 'MultiPolygon', coordinates: g.arcs.map(p => p.map(ring)) };
        return geometry ? { type: 'Feature', id: g.id, properties: { ...(g.properties || {}) }, geometry } : null;
    }).filter(Boolean);
}

const fromGeoJSON = fc => (fc.features || []).map(f => ({
    type: 'Feature',
    id: f.id ?? f.properties?.ISO_N3 ?? f.properties?.iso_n3,
    properties: { ...f.properties, name: f.properties?.NAME || f.properties?.ADMIN || f.properties?.name },
    geometry: f.geometry
})).filter(f => f.geometry);

export function rdp(pts, eps) {
    if (eps <= 0 || pts.length < 3) return pts;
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
export function simplifyFeature(f, eps) {
    if (eps <= 0) return f;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const out = polys.map(p => p.map(r => { const s = rdp(r, eps); return s.length >= 4 ? s : r; })).filter(p => p[0].length >= 4);
    return out.length ? { ...f, geometry: { type: 'MultiPolygon', coordinates: out } } : f;
}

async function fetchJSON(url, ms = 9000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(url, { signal: ctl.signal, cache: 'force-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
    } finally { clearTimeout(t); }
}

const mem = new Map();
const lsKey = r => `atlas:world:${VERSION}:${r}`;

async function localSet() {
    const [cat, ctx] = await Promise.all([
        jget('geo/countries.json').catch(() => ({ features: [] })),
        jget('geo/context.json').catch(() => ({ features: [] }))
    ]);
    return { cat: cat.features || [], ctx: ctx.features || [] };
}

async function loadWorld(res, onStatus) {
    if (mem.has(res)) return mem.get(res);
    try {
        onStatus('Читаем локальный data/geo/world.json…');
        const j = await jget('geo/world.json');
        const feats = j.type === 'Topology' ? decodeTopo(j, 'countries') : fromGeoJSON(j);
        if (feats.length > 20) { const o = { feats, origin: 'локальный файл', res }; mem.set(res, o); return o; }
    } catch { /* файла нет — нормально */ }
    try {
        const c = JSON.parse(localStorage.getItem(lsKey(res)) || 'null');
        if (c?.feats?.length > 20) { const o = { feats: c.feats, origin: 'кэш браузера', res }; mem.set(res, o); return o; }
    } catch { /* квота */ }
    let lastErr;
    for (const u of RES[res].urls) {
        try {
            onStatus('Источник: ' + new URL(u).hostname);
            const j = await fetchJSON(u);
            const feats = j.type === 'Topology' ? decodeTopo(j, 'countries') : fromGeoJSON(j);
            if (feats.length < 20) throw new Error('слишком мало объектов');
            try { localStorage.setItem(lsKey(res), JSON.stringify({ feats })); } catch { /* квота */ }
            const o = { feats, origin: new URL(u).hostname, res };
            mem.set(res, o); return o;
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('источники недоступны');
}

export async function worldFeatures(res = '110m', onStatus = () => {}) {
  let base, degraded = false, reason = '';
  try { base = await loadWorld(res, onStatus); }
  catch (e) {
    degraded = true; reason = e.message;
    onStatus('Внешние источники недоступны — рисуем локальные контуры');
    const { cat, ctx } = await localSet();
    base = { feats: [...ctx.map(f => ({ ...f, properties: { name: f.properties?.name || 'Материк' }, contextOnly: true })), ...cat], origin: 'локальный набор', res };
  }

  const { byNum, byName } = catalogIndex();
  const { cat } = await localSet();
  const localByIso = new Map(cat.filter(f => f.properties?.iso).map(f => [f.properties.iso, f]));
  const resolveIso = f => {
    const num = Number(String(f.id ?? '').replace(/\D/g, ''));
    let iso = byNum.get(num) || byName.get(norm(f.properties?.name)) || null;
    if (!iso) {
      const a2 = String(f.properties?.ISO_A2_EH || f.properties?.ISO_A2 || f.properties?.iso || '').toLowerCase();
      if (a2.length === 2 && state.countries.some(c => c.id === a2)) iso = a2;
    }
    return iso;
  };

  const used = new Set();
  const list = [];
  for (const f of base.feats) {
    if (f.contextOnly) { list.push({ ...f, iso: null, name: f.properties?.name || '' }); continue; }
    const iso = resolveIso(f);
    // Страны каталога рисуем из локального набора: он точнее обзорного мирового слоя
    // и включает мелкие острова, от которых зависят метки столиц и подписи.
    if (iso && localByIso.has(iso)) { used.add(iso); continue; }
    if (iso) used.add(iso);
    list.push({ ...f, iso, name: f.properties?.name || f.properties?.NAME || '—' });
  }
  for (const [iso, f] of localByIso) {
    if (!state.countries.some(c => c.id === iso)) continue;
    list.push({ ...f, iso, name: f.properties?.name || state.countries.find(c => c.id === iso)?.name || iso, local: true });
    used.add(iso);
  }
  return {
    list, origin: base.origin, res, degraded, reason,
    supplemented: [...localByIso.keys()],
    stillMissing: state.countries.filter(c => !used.has(c.id)).map(c => c.id)
  };
}
export const RESOLUTIONS = RES;
