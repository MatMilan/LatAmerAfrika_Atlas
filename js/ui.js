// js/ui.js — форматирование, бейджи, карточки, тосты, палитра поиска, локальное хранилище.
import { state, byId, regionOf, statusOf } from './data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = n => new Intl.NumberFormat('ru-RU').format(n);
export const flag = id => id.toUpperCase().replace(/./g, c => String.fromCodePoint(127397 + c.charCodeAt()));
export const ruDate = s => s ? new Date(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
export const rc = c => regionOf(c).color;
export const badge = st => `<span class="badge b-${st}">${({ verified: 'подтверждено', review: 'требует проверки', stale: 'устарело', empty: 'нет данных' })[st] || st}</span>`;

export const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('atlas:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('atlas:' + k, JSON.stringify(v)); } catch { } }
};
export const favs = new Set(ls.get('favs', []));
export const saveFavs = () => ls.set('favs', [...favs]);
export const notes = ls.get('notes', {});
export const saveNotes = () => ls.set('notes', notes);

export function toast(msg, undo) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button type="button">Отменить</button>' : '');
  if (undo) el.querySelector('button').onclick = () => { undo(); el.remove(); };
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), 5000);
}
export function countryCard(c) {
  return `<article class="card rev" style="--rc:${rc(c)}">
    <button class="star ${favs.has(c.id) ? 'on' : ''}" data-fav="${c.id}" aria-label="Избранное: ${esc(c.name)}">★</button>
    <div class="cover"><span class="fl">${flag(c.id)}</span></div>
    <div class="card-b">
      <h3><a href="#/country/${c.id}">${esc(c.name)}</a></h3>
      <div class="meta">${esc(c.capital)} · ${esc(regionOf(c).name)}</div>
      <div class="pills"><span class="pill">${nf(c.area)} км²</span><span class="pill">${esc(c.currency)}</span>${c.cplp ? '<span class="pill cplp">CPLP</span>' : ''}${statusOf(c.id)?.kind === 'territory' ? '<span class="pill warn">территория</span>' : ''}</div>
    </div></article>`;
}
export function bindStars(root = document, after) {
  root.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => {
    const id = b.dataset.fav, c = byId(id);
    if (favs.has(id)) { favs.delete(id); saveFavs(); toast(`${c.name} — удалено из избранного`, () => { favs.add(id); saveFavs(); after?.(); }); }
    else { favs.add(id); saveFavs(); toast(`${c.name} — добавлено в избранное`); }
    after?.();
  });
}
export function facts(list) { return `<div class="facts">${list.map(([k, v]) => `<div class="fact"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>`; }
export function timeline(list) { return `<div class="tl">${list.map(([d, t]) => `<div class="tl-i"><b>${esc(d)}</b><p>${esc(t)}</p></div>`).join('')}</div>`; }
export function people(list, color) {
  return `<div class="people">${list.map(p => `<article class="person" style="--rc:${color}">
    <div class="media portrait" data-media="person" data-key="${esc(p.n)}" data-title="${esc(p.n)}" data-color="${color}"></div>
    <h4>${esc(p.n)}</h4><div class="meta">${esc(p.y)} · ${esc(p.f)}</div><p>${esc(p.t)}</p></article>`).join('')}</div>`;
}
export function srcLine(sources, at, status) {
  return `<div class="src">${badge(status)}${(sources || []).map(s => `<span><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)} ↗</a></span>`).join('')}<span>Дата среза: ${ruDate(at)}</span></div>`;
}
export function reveal() {
  const els = document.querySelectorAll('.rev:not(.in)');
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { els.forEach(e => e.classList.add('in')); return; }
  const io = new IntersectionObserver(en => en.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .06 });
  els.forEach(e => io.observe(e));
}
export function download(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// --- Палитра поиска ---
let pIdx = 0, pList = [];
export function initPalette() {
  const box = document.getElementById('palette'), inp = document.getElementById('paletteInput'), list = document.getElementById('paletteList');
  const close = () => { box.classList.remove('on'); };
  const draw = q => {
    const t = q.trim().toLowerCase();
    pList = state.countries.filter(c => !t || [c.name, c.official, c.capital, regionOf(c).name, c.id, c.iso3].join(' ').toLowerCase().includes(t));
    pIdx = 0;
    list.innerHTML = pList.length ? pList.map((c, i) => `<a class="p-item ${i === 0 ? 'on' : ''}" href="#/country/${c.id}" data-i="${i}"><span class="fl">${flag(c.id)}</span><span><b>${esc(c.name)}</b><small>${esc(c.capital)} · ${esc(regionOf(c).name)}</small></span></a>`).join('')
      : '<div class="empty" style="border:0;padding:28px">Ничего не найдено</div>';
    list.querySelectorAll('.p-item').forEach(a => a.onclick = close);
  };
  const move = d => {
    if (!pList.length) return;
    pIdx = (pIdx + d + pList.length) % pList.length;
    list.querySelectorAll('.p-item').forEach((a, i) => a.classList.toggle('on', i === pIdx));
    list.querySelector('.p-item.on')?.scrollIntoView({ block: 'nearest' });
  };
  window.openPalette = () => { box.classList.add('on'); inp.value = ''; draw(''); setTimeout(() => inp.focus(), 20); };
  document.getElementById('btnSearch').onclick = window.openPalette;
  inp.oninput = e => draw(e.target.value);
  box.onclick = e => { if (e.target === box) close(); };
  document.addEventListener('keydown', e => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (e.key === '/' && !typing) { e.preventDefault(); window.openPalette(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); window.openPalette(); }
    if (!box.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    if (e.key === 'Enter' && pList[pIdx]) { close(); location.hash = '#/country/' + pList[pIdx].id; }
  });
}
