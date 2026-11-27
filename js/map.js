// js/map.js — карта мира: проекции, зум/пан, слои, управляемые подписи, экспорт.
import { state, byId, regionOf } from './data.js';
import { esc, flag, toast, download, ls } from './ui.js';
import { worldFeatures, simplifyFeature, RESOLUTIONS } from './geo.js';
import { loadTourism } from './tourism.js';
import { openLightbox } from './media.js';

let W = 1000, H = 780;
const PAD = 22;
const VIEWS = {
  world:    { label: 'Весь мир',            lon: [-180, 180], lat: [-85, 85] },
  atlantic: { label: 'Атлантический мир',   lon: [-95, 55],   lat: [-40, 45] },
  africa:   { label: 'Африка',              lon: [-26, 55],   lat: [-37, 38] },
  americas: { label: 'Америки',             lon: [-130, -30], lat: [-56, 50] },
  caribbean:{ label: 'Карибский бассейн',   lon: [-90, -58],  lat: [8, 28] },
  asia:     { label: 'Азия и Океания',      lon: [60, 180],   lat: [-45, 55] },
  catalog:  { label: 'Только с карточками', lon: null,        lat: null }
};
const cfg = {
  view: 'world', proj: 'equi', res: '110m', zoom: 1, eps: 0, stroke: 0.7, sat: 82,
  grid: true, caps: true, poi: false, dim: true,
  labels: 'card', labelSize: 11, labelMin: 26, labelFit: true, labelHalo: true, labelNoOverlap: true
};

let host, svg, gRoot, gGrid, gVoid, gCard, gCap, gPoi, gLab, tip, statusEl;
let feats = [], cardFeats = [], meta = null, POI = [];
let fit = { s: 1, ox: 0, oy: 0 }, cur = { k: 1, x: 0, y: 0 }, tgt = { k: 1, x: 0, y: 0 };
let raf = 0, lastK = 1, dragging = false, last = null, moved = false, selected = null, ro = null;
let wish = new Set(ls.get('wish', []));

const rad = d => d * Math.PI / 180;
function pointInRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}
function polysOf(f) { return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; }
function capitalAnchor(c, f) {
  const pt = [c.lng, c.lat];
  if (!f) return pt;
  for (const poly of polysOf(f)) if (pointInRing(pt, poly[0])) return pt;
  // Столица не попала в контур: ставим метку на ближайший участок суши, а не в океан.
  let best = pt, bd = Infinity;
  for (const poly of polysOf(f)) {
    const r = poly[0]; let x = 0, y = 0;
    for (const p of r) { x += p[0]; y += p[1]; }
    const cen = [x / r.length, y / r.length];
    const d = (cen[0] - pt[0]) ** 2 + (cen[1] - pt[1]) ** 2;
    if (d < bd) { bd = d; best = cen; }
  }
  return best;
}
function proj(lon, lat) {
  if (cfg.proj === 'merc') { const l = Math.max(-85, Math.min(85, lat)); return [rad(lon), Math.log(Math.tan(Math.PI / 4 + rad(l) / 2))]; }
  return [rad(lon), rad(lat)];
}
function boundsOf(list) {
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
  for (const f of list) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) for (const [lon, lat] of poly[0]) { x0 = Math.min(x0, lon); x1 = Math.max(x1, lon); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat); }
  }
  return { lon: [x0, x1], lat: [y0, y1] };
}
function computeFit() {
  let v = VIEWS[cfg.view];
  if (cfg.view === 'catalog') { const b = boundsOf(cardFeats.length ? cardFeats : feats); v = { lon: [b.lon[0] - 8, b.lon[1] + 8], lat: [b.lat[0] - 6, b.lat[1] + 6] }; }
  const nw = proj(v.lon[0], v.lat[1]), se = proj(v.lon[1], v.lat[0]);
  const dx = Math.abs(se[0] - nw[0]) || 1e-9, dy = Math.abs(se[1] - nw[1]) || 1e-9;
  const s = Math.min((W - PAD * 2) / dx, (H - PAD * 2) / dy);
  fit = { s, ox: W / 2 - s * (nw[0] + se[0]) / 2, oy: H / 2 + s * (nw[1] + se[1]) / 2 };
}
const P = ([lon, lat]) => { const [x, y] = proj(lon, lat); return [x * fit.s + fit.ox, -y * fit.s + fit.oy]; };
function pathOf(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let d = '';
  for (const poly of polys) for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) { const [x, y] = P(ring[i]); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); }
    d += 'Z';
  }
  return d;
}
function bboxOf(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = null, ba = -1;
  for (const poly of polys) {
    const pts = poly[0].map(P), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (w * h > ba) { ba = w * h; best = { a: w * h, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }
  }
  return best;
}
function fillOf(c) {
  const n = parseInt(regionOf(c).color.slice(1), 16), a = cfg.sat / 100, bg = [12, 46, 63];
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(bg[i] + (v - bg[i]) * a)).join(',')})`;
}
function graticule() {
  let d = '';
  for (let lon = -180; lon <= 180; lon += 20) { let s = ''; for (let lat = -80; lat <= 80; lat += 5) s += (s ? 'L' : 'M') + P([lon, lat]).map(n => n.toFixed(1)).join(' '); d += s; }
  for (let lat = -80; lat <= 80; lat += 20) { let s = ''; for (let lon = -180; lon <= 180; lon += 5) s += (s ? 'L' : 'M') + P([lon, lat]).map(n => n.toFixed(1)).join(' '); d += s; }
  return d;
}
function buildGeometry() {
  computeFit();
  const prepared = feats.map(f => ({ ...f, geometry: simplifyFeature(f, cfg.eps).geometry }));
  gGrid.innerHTML = cfg.grid ? `<path class="graticule" d="${graticule()}"/>` : '';
  gVoid.innerHTML = prepared.filter(f => !f.iso).map(f => `<path class="land-void${f.contextOnly ? ' ctx' : ''}" data-name="${esc(f.name)}" d="${pathOf(f.geometry)}"/>`).join('');
  gCard.innerHTML = prepared.filter(f => f.iso).map(f => `<path class="land-card${selected === f.iso ? ' sel' : ''}" data-iso="${f.iso}" d="${pathOf(f.geometry)}" fill="${fillOf(byId(f.iso))}"/>`).join('');
  gCap.innerHTML = cfg.caps ? state.countries.map(c => {
    const f = feats.find(x => x.iso === c.id);
    const [lng, lat] = capitalAnchor(c, f);
    const [x, y] = P([lng, lat]);
    return `<circle class="cap" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"><title>${esc(c.capital)}</title></circle>`;
  }).join('') : '';
  wire(); drawPoi(); relabel(); restyle();
}
function applyLabelStyle() {
  gLab.style.setProperty('--lab-fs', (cfg.labelSize / cur.k).toFixed(2) + 'px');
  gLab.style.setProperty('--lab-sw', (cfg.labelHalo ? 2.8 / cur.k : 0).toFixed(2) + 'px');
}
function relabel() {
  if (cfg.labels === 'off') { gLab.innerHTML = ''; return; }
  const src = cfg.labels === 'all' ? feats : feats.filter(f => f.iso);
  const placed = [];
  const boxes = [];
  const tryPlace = (cx, cy, text, isCard) => {
    const fs = 10.5 / cur.k, w = text.length * fs * 0.62, h = fs * 1.2;
    const offsets = [[0, 0], [14, -9], [14, 9], [-14, -9], [-14, 9], [0, -16], [0, 16]];
    for (const [dx, dy] of offsets) {
      const x = cx + dx / cur.k, y = cy + dy / cur.k;
      const box = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
      if (boxes.some(b => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1))) continue;
      boxes.push(box);
      const leader = (dx || dy) ? `<line class="mlab-line" x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>` : '';
      return `${leader}<text class="mlab${isCard ? ' card' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle">${esc(text)}</text>`;
    }
    return '';
  };
  // Сначала крупные страны, затем мелкие островные — у них приоритет на подпись.
  const ordered = [...src].sort((a, b) => {
    const aa = a.iso ? 1 : 0, bb = b.iso ? 1 : 0;
    if (aa !== bb) return bb - aa;
    return (bboxOf(b.geometry)?.a || 0) - (bboxOf(a.geometry)?.a || 0);
  });
  for (const f of ordered) {
    const b = bboxOf(f.geometry); if (!b) continue;
    const c = f.iso ? byId(f.iso) : null;
    if (!c && b.a * cur.k * cur.k < cfg.labelMin * 100) continue;
    let cx = b.cx, cy = b.cy;
    if (c) { const [lng, lat] = capitalAnchor(c, f); const p = P([lng, lat]); cx = p[0]; cy = p[1]; }
    const html = tryPlace(cx, cy, c ? c.name : f.name, !!c);
    if (html) placed.push(html);
  }
  gLab.innerHTML = placed.join('');
  rescale(true);
}
function drawPoi() {
  if (!cfg.poi || !POI.length) { gPoi.innerHTML = ''; return; }
  gPoi.innerHTML = POI.map((p, i) => { const [x, y] = P([p.lng, p.lat]); return `<g class="poi" data-poi="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="4"/><path d="M0-1.6 1.5 1.6H-1.5Z"/></g>`; }).join('');
  gPoi.querySelectorAll('.poi').forEach(g => {
    const p = POI[+g.dataset.poi];
    g.onpointerenter = e => showTip(e, `<b>${esc(p.name)}</b><i>${esc(byId(p.country)?.name || '')} · ${esc(p.kind)}</i><i class="go">Нажмите — фото и описание</i>`);
    g.onpointermove = moveTip; g.onpointerleave = hideTip;
    g.onclick = () => { if (!moved) openLightbox(POI.map(x => ({ kind: 'place', key: x.id, title: x.name, caption: x.text, local: x.local, thumb: x.thumb, img: x.img, wiki: x.wiki, page: x.page, credit: 'Wikimedia Commons' })), +g.dataset.poi); };
  });
  rescale(true);
}
function restyle() {
  gCard.querySelectorAll('.land-card').forEach(p => { const c = byId(p.dataset.iso); if (c) p.setAttribute('fill', fillOf(c)); });
  gVoid.querySelectorAll('.land-void').forEach(p => p.classList.toggle('dim', cfg.dim && !p.classList.contains('ctx')));
  rescale(true);
}
function rescale(force) {
  if (!force && Math.abs(cur.k - lastK) < .03) return;
  lastK = cur.k;
  const sw = (cfg.stroke / cur.k).toFixed(3);
  gGrid.querySelectorAll('path').forEach(p => p.setAttribute('stroke-width', (0.5 / cur.k).toFixed(3)));
  gVoid.querySelectorAll('path').forEach(p => p.setAttribute('stroke-width', sw));
  gCard.querySelectorAll('path').forEach(p => p.setAttribute('stroke-width', (Math.max(cfg.stroke, 1) / cur.k).toFixed(3)));
  gCap.querySelectorAll('circle').forEach(p => { p.setAttribute('r', (3 / cur.k).toFixed(2)); p.setAttribute('stroke-width', (0.9 / cur.k).toFixed(3)); });
  gPoi.querySelectorAll('.poi').forEach(g => {
    const t = g.getAttribute('transform').split(')')[0] + ')';
    g.setAttribute('transform', `${t} scale(${(1 / cur.k).toFixed(3)})`);
  });
  applyLabelStyle();
}
function wire() {
  gCard.querySelectorAll('.land-card').forEach(p => {
    const c = byId(p.dataset.iso);
    p.onpointerenter = e => showTip(e, `<b>${flag(c.id)} ${esc(c.name)}</b><i>${esc(c.capital)} · ${esc(regionOf(c).name)}</i><i class="go">Карточка готова — нажмите</i>`);
    p.onpointermove = moveTip; p.onpointerleave = hideTip;
  });
  gVoid.querySelectorAll('.land-void:not(.ctx)').forEach(p => {
    const n = p.dataset.name;
    p.onpointerenter = e => showTip(e, `<b>${esc(n)}</b><i>Карточка ещё не подготовлена</i><i class="go">Нажмите, чтобы добавить в план</i>`);
    p.onpointermove = moveTip; p.onpointerleave = hideTip;
    p.onclick = () => { if (moved) return; addWish(n); p.classList.add('ping'); setTimeout(() => p.classList.remove('ping'), 700); };
  });
}
function addWish(name) {
  if (wish.has(name)) { toast(`«${name}» уже в плане наполнения`); return; }
  wish.add(name); ls.set('wish', [...wish]); renderWish();
  toast(`«${name}» добавлена в план наполнения`, () => { wish.delete(name); ls.set('wish', [...wish]); renderWish(); });
}
function renderWish() {
  const box = host.querySelector('#wishBox'); if (!box) return;
  box.innerHTML = wish.size
    ? `<div class="wish-list">${[...wish].map(n => `<span>${esc(n)}<button data-wish="${esc(n)}" aria-label="Убрать">×</button></span>`).join('')}</div>
       <div class="row" style="margin-top:8px"><button class="btn btn-2 btn-s" id="wishExp">Выгрузить план</button><button class="btn btn-2 btn-s" id="wishClr">Очистить</button></div>`
    : '<p class="meta" style="margin:0">Кликните по стране без карточки — она попадёт в план наполнения.</p>';
  box.querySelectorAll('[data-wish]').forEach(b => b.onclick = () => { wish.delete(b.dataset.wish); ls.set('wish', [...wish]); renderWish(); });
  const e = box.querySelector('#wishExp'), c = box.querySelector('#wishClr');
  if (e) e.onclick = () => { download('atlas-content-plan.json', JSON.stringify({ createdAt: new Date().toISOString(), requested: [...wish] }, null, 2)); toast('План выгружен'); };
  if (c) c.onclick = () => { const old = [...wish]; wish.clear(); ls.set('wish', []); renderWish(); toast('План очищен', () => { wish = new Set(old); ls.set('wish', old); renderWish(); }); };
}
function showTip(e, html) { tip.innerHTML = html; tip.classList.add('on'); moveTip(e); }
function moveTip(e) { tip.style.left = Math.min(e.clientX + 14, innerWidth - 270) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; }
function hideTip() { tip.classList.remove('on'); }
function apply() { gRoot.setAttribute('transform', `translate(${cur.x.toFixed(2)} ${cur.y.toFixed(2)}) scale(${cur.k.toFixed(4)})`); }
function loop() {
  const dk = tgt.k - cur.k, dx = tgt.x - cur.x, dy = tgt.y - cur.y;
  if (Math.abs(dk) < 1e-4 && Math.abs(dx) < .08 && Math.abs(dy) < .08) { cur = { ...tgt }; apply(); rescale(true); relabel(); raf = 0; return; }
  cur.k += dk * .2; cur.x += dx * .2; cur.y += dy * .2; apply(); rescale();
  raf = requestAnimationFrame(loop);
}
const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
function setZoom(k, px = W / 2, py = H / 2) {
  k = Math.max(.5, Math.min(60, k));
  tgt.x = px - (px - tgt.x) * (k / tgt.k); tgt.y = py - (py - tgt.y) * (k / tgt.k); tgt.k = k;
  const s = host.querySelector('#mZoom'); if (s) { s.value = String(k); host.querySelector('#mZoomV').textContent = k.toFixed(1) + '×'; }
  kick();
}
function flyTo(f) {
  computeFit();
  const b = bboxOf(f.geometry); if (!b) return;
  const k = Math.max(.8, Math.min(40, Math.min(W / ((b.x1 - b.x0) * 1.6 || 1), H / ((b.y1 - b.y0) * 1.6 || 1))));
  tgt = { k, x: W / 2 - k * b.cx, y: H / 2 - k * b.cy };
  const s = host.querySelector('#mZoom'); if (s) { s.value = String(k); host.querySelector('#mZoomV').textContent = k.toFixed(1) + '×'; }
  kick();
}
function resetView() { tgt = { k: 1, x: 0, y: 0 }; const s = host.querySelector('#mZoom'); if (s) { s.value = '1'; host.querySelector('#mZoomV').textContent = '1.0×'; } kick(); }
function syncSize() {
  const r = svg.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const h = Math.round(W * r.height / r.width);
  if (Math.abs(h - H) < 6) return;
  H = h;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  host.querySelectorAll('#bgA,#bgB').forEach(el => el.setAttribute('height', H));
  buildGeometry(); apply();
}
const tgRow = (id, label, on) => `<div class="tg"><span>${label}</span><button class="switch" id="${id}" aria-pressed="${on}" aria-label="${label}"></button></div>`;
const slider = (id, label, min, max, step, val, unit = '') => `<div class="ctl"><div class="lab"><span>${label}</span><b id="${id}V">${val}${unit}</b></div><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;

export async function mountMap(node, opts = {}) {
  host = node; selected = opts.selected || null;
  host.innerHTML = `<div class="map-shell"><aside class="rail"><h3>Карта мира</h3><p class="meta" id="mapStatus">Загрузка границ…</p></aside><div class="map-stage"><div class="boot" style="padding:22vh 20px"><div class="boot-orb"></div><p>Загружаем контуры стран…</p></div></div></div>`;
  statusEl = host.querySelector('#mapStatus');
  const data = await worldFeatures(cfg.res, t => { if (statusEl) statusEl.textContent = t; });
  feats = data.list; cardFeats = feats.filter(f => f.iso); meta = data;
  if (selected && !cardFeats.some(f => f.iso === selected)) selected = null;
  try { POI = (await loadTourism()).items; } catch { POI = []; }

  host.innerHTML = `
  <div class="map-shell">
    <aside class="rail">
      <h3>Карта мира</h3>
      <p class="meta" id="mapStatus"></p>
      <div class="grp">
        <div class="ctl"><div class="lab"><span>Охват</span></div><select id="mView">${Object.entries(VIEWS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></div>
        <div class="ctl"><div class="lab"><span>Проекция</span></div><select id="mProj"><option value="equi">Равнопромежуточная</option><option value="merc">Меркатор</option></select></div>
        <div class="ctl"><div class="lab"><span>Детализация границ</span></div><select id="mRes">${Object.entries(RESOLUTIONS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></div>
        ${slider('mZoom', 'Масштаб', 0.5, 60, 0.1, 1, '×')}
        <div class="ctl"><div class="lab"><span>Перейти к стране</span></div><select id="mGoto"><option value="">— выберите —</option>${state.countries.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      </div>
      <div class="grp">
        <div class="lab" style="font-size:11px;font-weight:850;letter-spacing:.1em;text-transform:uppercase;color:var(--terra)">Подписи</div>
        <div class="ctl"><div class="lab"><span>Что подписывать</span></div><select id="mLabels"><option value="card">Только страны с карточкой</option><option value="all">Все страны мира</option><option value="off">Ничего — выключить</option></select></div>
        <div class="tg"><span>Названия государств</span><button class="switch" id="mNames" aria-pressed="true" aria-label="Названия государств"></button></div>
        ${slider('mLabSize', 'Размер шрифта', 6, 24, 0.5, cfg.labelSize, ' px')}
        ${slider('mLab', 'Порог показа', 0, 150, 2, cfg.labelMin)}
        ${tgRow('mLabFit', 'Не шире страны (иначе код ISO)', cfg.labelFit)}
        ${tgRow('mLabNo', 'Запретить наложение подписей', cfg.labelNoOverlap)}
        ${tgRow('mLabHalo', 'Обводка текста', cfg.labelHalo)}
        <button class="btn btn-2 btn-s" id="mLabReset">Подписи по умолчанию</button>
      </div>
      <div class="grp">
        <div class="lab" style="font-size:11px;font-weight:850;letter-spacing:.1em;text-transform:uppercase;color:var(--terra)">Оформление</div>
        ${slider('mEps', 'Упрощение контуров', 0, 0.6, 0.02, 0, '°')}
        ${slider('mStroke', 'Толщина границ', 0.2, 2.5, 0.1, cfg.stroke)}
        ${slider('mSat', 'Насыщенность заливки', 20, 100, 1, cfg.sat, '%')}
        ${tgRow('mGrid', 'Координатная сетка', cfg.grid)}
        ${tgRow('mCaps', 'Столицы', cfg.caps)}
        ${tgRow('mPoi', 'Достопримечательности', cfg.poi)}
        ${tgRow('mDim', 'Приглушать страны без карточек', cfg.dim)}
      </div>
      <div class="grp">
        <button class="btn btn-2 btn-s" id="mReset">Сбросить вид</button>
        <button class="btn btn-2 btn-s" id="mRandom">Случайная страна с карточкой</button>
        <button class="btn btn-1 btn-s" id="mExport">Экспорт SVG</button>
      </div>
      <div class="grp"><div class="lab" style="font-size:11px;font-weight:850;letter-spacing:.1em;text-transform:uppercase;color:var(--terra)">План наполнения</div><div id="wishBox"></div></div>
    </aside>
    <div>
      <div class="map-stage">
        <div class="map-badge"><span id="bView">${VIEWS[cfg.view].label}</span><span id="bCount"></span><span id="bLabels"></span><span id="bProj">Equirectangular</span></div>
        <svg id="mapSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Политическая карта мира">
          <defs><radialGradient id="ocean" cx="50%" cy="42%" r="80%">
            <stop offset="0%" stop-color="#16485f"/><stop offset="60%" stop-color="#0e3446"/><stop offset="100%" stop-color="#08222f"/>
          </radialGradient></defs>
          <rect id="bgA" width="${W}" height="${H}" fill="#0d3346"/>
          <rect id="bgB" width="${W}" height="${H}" fill="url(#ocean)" opacity=".9"/>
          <g id="gRoot"><g id="gGrid"></g><g id="gVoid"></g><g id="gCard"></g><g id="gCap"></g><g id="gPoi"></g><g id="gLab"></g></g>
        </svg>
        <div class="map-hint">Колесо — масштаб · Перетаскивание — панорама · Двойной клик — приблизить</div>
      </div>
      <div class="legend">
        ${Object.values(state.regions).map(r => `<span><i class="dot" style="--rc:${r.color}"></i>${esc(r.name)}</span>`).join('')}
        <span><i class="dot" style="--rc:transparent;border:1px solid #8fa9b5"></i>Страна без карточки — только контур</span>
      </div>
      <p class="meta" style="margin-top:10px" id="mapNote"></p>
    </div>
  </div>`;

  svg = host.querySelector('#mapSvg'); gRoot = host.querySelector('#gRoot');
  gGrid = host.querySelector('#gGrid'); gVoid = host.querySelector('#gVoid'); gCard = host.querySelector('#gCard');
  gCap = host.querySelector('#gCap'); gPoi = host.querySelector('#gPoi'); gLab = host.querySelector('#gLab');
  tip = document.getElementById('mapTip') || (() => { const d = document.createElement('div'); d.id = 'mapTip'; d.className = 'tip'; document.body.append(d); return d; })();

  host.querySelector('#mapStatus').innerHTML = `Источник: ${esc(meta.origin)} · ${RESOLUTIONS[meta.res].label}<br>Стран на карте: <b>${feats.filter(f => !f.contextOnly).length}</b> · с карточкой: <b>${cardFeats.length}</b>`;
  host.querySelector('#bCount').textContent = `${cardFeats.length} с карточкой`;
  host.querySelector('#mapNote').innerHTML =
    (meta.degraded ? `<b style="color:var(--warn)">Мировой слой недоступен (${esc(meta.reason)}).</b> Показаны локальные контуры. Выполните <code>npm run update:geo</code>.<br>` : '') +
    'Границы: Natural Earth, обзорная генерализация; не юридически точный источник.' +
    (meta.supplemented.length ? ` Контуры ${meta.supplemented.map(i => byId(i)?.name).join(', ')} добавлены из слоя 50m или локального набора.` : '') +
    (meta.stillMissing.length ? ` Нет контура: ${meta.stillMissing.map(i => byId(i)?.name).join(', ')} — включите детализацию 50m.` : '');

  cur = { k: 1, x: 0, y: 0 }; tgt = { ...cur }; lastK = 1;
  buildGeometry(); apply(); renderWish();

  const on = (id, ev, fn) => host.querySelector('#' + id).addEventListener(ev, fn);
  let epsTimer;
  on('mView', 'change', e => { cfg.view = e.target.value; host.querySelector('#bView').textContent = VIEWS[cfg.view].label; buildGeometry(); resetView(); });
  on('mProj', 'change', e => { cfg.proj = e.target.value; host.querySelector('#bProj').textContent = cfg.proj === 'equi' ? 'Equirectangular' : 'Mercator'; buildGeometry(); resetView(); });
  on('mRes', 'change', async e => {
    const r = e.target.value; host.querySelector('#mapStatus').textContent = 'Загружаем слой…';
    try {
      const d = await worldFeatures(r, t => host.querySelector('#mapStatus').textContent = t);
      feats = d.list; cardFeats = feats.filter(f => f.iso); meta = d; cfg.res = r; cfg.eps = r === '50m' ? .12 : 0;
      host.querySelector('#mEps').value = String(cfg.eps); host.querySelector('#mEpsV').textContent = cfg.eps.toFixed(2) + '°';
      host.querySelector('#mapStatus').innerHTML = `Источник: ${esc(meta.origin)} · ${RESOLUTIONS[r].label}<br>Стран на карте: <b>${feats.filter(f => !f.contextOnly).length}</b> · с карточкой: <b>${cardFeats.length}</b>`;
      host.querySelector('#bCount').textContent = `${cardFeats.length} с карточкой`;
      buildGeometry(); apply();
    } catch { toast('Подробный слой недоступен'); e.target.value = cfg.res; }
  });
  on('mZoom', 'input', e => setZoom(+e.target.value));
  on('mGoto', 'change', e => { const f = cardFeats.find(x => x.iso === e.target.value); if (f) { selected = f.iso; buildGeometry(); apply(); flyTo(f); } });
  on('mLabSize', 'input', e => { cfg.labelSize = +e.target.value; host.querySelector('#mLabSizeV').textContent = cfg.labelSize + ' px'; relabel(); });
  on('mLab', 'input', e => { cfg.labelMin = +e.target.value; host.querySelector('#mLabV').textContent = cfg.labelMin; relabel(); });
  const tg = (id, key, after) => on(id, 'click', e => { cfg[key] = !cfg[key]; e.currentTarget.setAttribute('aria-pressed', String(cfg[key])); after(); });
  tg('mLabFit', 'labelFit', relabel); tg('mLabNo', 'labelNoOverlap', relabel); tg('mLabHalo', 'labelHalo', applyLabelStyle);
  tg('mGrid', 'grid', () => { buildGeometry(); apply(); });
  tg('mCaps', 'caps', () => { buildGeometry(); apply(); });
  tg('mPoi', 'poi', drawPoi);
  tg('mDim', 'dim', restyle);
  let lastLabelMode = cfg.labels === 'off' ? 'card' : cfg.labels;
  const namesBtn = host.querySelector('#mNames');
  namesBtn.setAttribute('aria-pressed', String(cfg.labels !== 'off'));
  namesBtn.addEventListener('click', () => {
    if (cfg.labels === 'off') { cfg.labels = lastLabelMode; }
    else { lastLabelMode = cfg.labels; cfg.labels = 'off'; }
    namesBtn.setAttribute('aria-pressed', String(cfg.labels !== 'off'));
    const sel = host.querySelector('#mLabels'); if (sel) sel.value = cfg.labels;
    relabel();
  });
  host.querySelector('#mLabels').addEventListener('change', e => {
    cfg.labels = e.target.value;
    if (cfg.labels !== 'off') lastLabelMode = cfg.labels;
    namesBtn.setAttribute('aria-pressed', String(cfg.labels !== 'off'));
    relabel();
  });
  on('mLabReset', 'click', () => {
    Object.assign(cfg, { labels: 'card', labelSize: 11, labelMin: 26, labelFit: true, labelNoOverlap: true, labelHalo: true });
    host.querySelector('#mLabels').value = 'card';
    host.querySelector('#mLabSize').value = '11'; host.querySelector('#mLabSizeV').textContent = '11 px';
    host.querySelector('#mLab').value = '26'; host.querySelector('#mLabV').textContent = '26';
    for (const [id, v] of [['mLabFit', true], ['mLabNo', true], ['mLabHalo', true]]) host.querySelector('#' + id).setAttribute('aria-pressed', String(v));
    relabel();
  });
  on('mEps', 'input', e => { cfg.eps = +e.target.value; host.querySelector('#mEpsV').textContent = cfg.eps.toFixed(2) + '°'; clearTimeout(epsTimer); epsTimer = setTimeout(() => { buildGeometry(); apply(); }, 140); });
  on('mStroke', 'input', e => { cfg.stroke = +e.target.value; host.querySelector('#mStrokeV').textContent = cfg.stroke.toFixed(1); rescale(true); });
  on('mSat', 'input', e => { cfg.sat = +e.target.value; host.querySelector('#mSatV').textContent = cfg.sat + '%'; restyle(); });
  on('mReset', 'click', () => { selected = null; buildGeometry(); resetView(); });
  on('mRandom', 'click', () => { const c = state.countries[Math.floor(Math.random() * state.countries.length)]; location.hash = '#/country/' + c.id; });
  on('mExport', 'click', () => {
    const clone = svg.cloneNode(true); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const fs = (cfg.labelSize / cur.k).toFixed(2) + 'px', sw = (cfg.labelHalo ? 2.8 / cur.k : 0).toFixed(2) + 'px';
    clone.querySelectorAll('.mlab').forEach(t => { t.style.fontSize = fs; t.style.strokeWidth = sw; });
    const st = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    st.textContent = '.graticule{stroke:rgba(255,255,255,.14);fill:none}.land-void{fill:rgba(255,255,255,.05);stroke:#7fa2b1}.land-void.ctx{fill:rgba(255,255,255,.07);stroke:rgba(255,255,255,.2)}.land-card{stroke:#08222f}.cap{fill:#e8b23a;stroke:#08222f}.poi circle{fill:#e8b23a;stroke:#08222f}.poi path{fill:#08222f}.mlab{fill:#dfeef4;font-family:sans-serif;font-weight:700;paint-order:stroke;stroke:#08222f}.mlab.card{fill:#fff}';
    clone.insertBefore(st, clone.firstChild);
    download(`atlas-world-${cfg.view}.svg`, new XMLSerializer().serializeToString(clone), 'image/svg+xml');
    toast('Карта выгружена в SVG');
  });

  const pt = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  svg.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = pt(e); setZoom(tgt.k * (e.deltaY < 0 ? 1.18 : 1 / 1.18), x, y); }, { passive: false });
  svg.addEventListener('dblclick', e => { const [x, y] = pt(e); setZoom(tgt.k * 1.9, x, y); });
  svg.addEventListener('pointerdown', e => { dragging = true; moved = false; last = [e.clientX, e.clientY]; svg.classList.add('drag'); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => {
    if (!dragging) return;
    const r = svg.getBoundingClientRect(), dx = (e.clientX - last[0]) * W / r.width, dy = (e.clientY - last[1]) * H / r.height;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    tgt.x += dx; tgt.y += dy; cur.x = tgt.x; cur.y = tgt.y; last = [e.clientX, e.clientY]; apply();
  });
  const stop = e => { dragging = false; svg.classList.remove('drag'); try { svg.releasePointerCapture(e.pointerId); } catch {} setTimeout(() => { moved = false; }, 0); };
  svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop); svg.addEventListener('pointerleave', hideTip);
  svg.addEventListener('click', e => {
    if (moved) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const path = el && el.closest ? el.closest('.land-card') : null;
    if (path && path.dataset.iso) location.hash = '#/country/' + path.dataset.iso;
  });

  requestAnimationFrame(syncSize);
  ro = new ResizeObserver(() => syncSize());
  ro.observe(host.querySelector('.map-stage'));
  if (selected) { const f = cardFeats.find(x => x.iso === selected); if (f) flyTo(f); }
  return () => { if (raf) cancelAnimationFrame(raf); raf = 0; ro?.disconnect(); ro = null; hideTip(); };
}
