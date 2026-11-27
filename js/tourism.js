// js/tourism.js — раздел «Туризм»: карточки мест, фильтры, галерея.
import { byId, jget, regionOf, state } from './data.js';
import { hydrateMedia, mediaSlot, openLightbox } from './media.js';
import { esc } from './ui.js';

let T = null;
export async function loadTourism() {
    if (T) return T;
    try { T = await jget('tourism.json'); } catch { T = { items: [] }; }
    return T;
}
export const kindsOf = t => [...new Set(t.items.map(i => i.kind))].sort((a, b) => a.localeCompare(b, 'ru'));

function card(p) {
    const c = byId(p.country), color = c ? regionOf(c).color : '#12556f';
    const attrs = [
        `data-wiki='${JSON.stringify(p.wiki || null)}'`,
        p.local ? `data-local="${esc(p.local)}"` : '',
        p.thumb ? `data-thumb="${esc(p.thumb)}"` : '',
        p.img ? `data-img="${esc(p.img)}"` : ''
    ].filter(Boolean).join(' ');
    return `<article class="place rev" style="--rc:${color}">
    ${mediaSlot('place', p.id, p.name, color, attrs)}
    <div class="place-b">
      <div class="place-tags"><span class="pill">${esc(p.kind)}</span>${p.unesco ? '<span class="pill cplp">ЮНЕСКО</span>' : ''}</div>
      <h3>${esc(p.name)}</h3>
      <div class="meta">${esc(c?.name || '')}${p.area ? ' · ' + esc(p.area) : ''}</div>
      <p>${esc(p.text)}</p>
      <div class="place-act">
        <button class="btn btn-2 btn-s" data-place="${p.id}">Фото и подробнее</button>
        <a class="btn btn-2 btn-s" href="https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=11/${p.lat}/${p.lng}" target="_blank" rel="noopener">На карте ↗</a>
      </div>
    </div></article>`;
}
function bindCards(root, items) {
    root.querySelectorAll('[data-place]').forEach(b => b.onclick = () => {
        const idx = items.findIndex(x => x.id === b.dataset.place);
        openLightbox(items.map(p => ({
            kind: 'place', key: p.id, title: p.name,
            caption: p.text + (p.note ? ' ' + p.note : ''),
            local: p.local, thumb: p.thumb, img: p.img, wiki: p.wiki, page: p.page,
            credit: 'Wikimedia Commons'
        })), Math.max(0, idx));
    });
    hydrateMedia(root);
}

export async function tourismSection(countryId) {
    const t = await loadTourism();
    const items = t.items.filter(p => p.country === countryId);
    if (!items.length) return `<section class="sec rev" id="tourism"><h2>Туризм и достопримечательности</h2><div class="note w">⚠ Подборка для этой страны ещё не подготовлена. Места добавляются в <code>data/tourism.json</code>.</div></section>`;
    return `<section class="sec rev" id="tourism"><h2>Туризм и достопримечательности</h2>
    <p class="meta" style="margin-top:-6px">${items.length} мест · фотографии Wikimedia Commons с указанием источника · описания нейтральные, справочные</p>
    <div class="places" id="countryPlaces">${items.map(card).join('')}</div>
    <div class="src"><span class="badge b-review">требует проверки</span><span>Дата среза: ${esc(t.generatedAt || '—')}</span><a href="#/tourism">Вся галерея достопримечательностей →</a></div>
  </section>`;
}
export function bindTourismSection(countryId) {
    loadTourism().then(t => {
        const root = document.getElementById('countryPlaces');
        if (root) bindCards(root, t.items.filter(p => p.country === countryId));
    });
}

export async function pageTourism() {
    const t = await loadTourism();
    const opts = a => a.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    return `<div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Атлас</a><span>›</span><span>Туризм</span></div>
    <h1>Достопримечательности</h1><p class="lead">Природные и культурные объекты стран каталога. Фотографии подгружаются из Wikimedia Commons с ссылкой на источник; при недоступности показывается нейтральная заглушка.</p></div></div>
  <div class="wrap">
    <div class="toolbar" style="grid-template-columns:2fr 1fr 1fr 1fr auto">
      <div class="f"><label for="tq">Поиск</label><input id="tq" type="search" placeholder="Водопад, остров, парк…"></div>
      <div class="f"><label for="tc">Страна</label><select id="tc"><option value="">Все</option>${state.countries.filter(c => t.items.some(p => p.country === c.id)).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="tk">Тип</label><select id="tk"><option value="">Любой</option>${opts(kindsOf(t))}</select></div>
      <div class="f"><label for="tu">Наследие</label><select id="tu"><option value="">Все</option><option value="1">Только ЮНЕСКО</option></select></div>
      <div class="f"><label for="ts">Сортировка</label><select id="ts"><option value="name">По названию</option><option value="country">По стране</option></select></div>
    </div>
    <div class="res-line"><span id="tcnt"></span><button class="btn btn-2 btn-s" id="treset">Сбросить</button></div>
    <div class="places" id="tres"></div>
  </div>`;
}
export function bindTourism() {
    loadTourism().then(t => {
        const $ = id => document.getElementById(id);
        const apply = () => {
            const q = $('tq').value.trim().toLowerCase();
            let l = t.items.filter(p =>
                (!q || [p.name, p.text, p.area, byId(p.country)?.name].join(' ').toLowerCase().includes(q)) &&
                (!$('tc').value || p.country === $('tc').value) &&
                (!$('tk').value || p.kind === $('tk').value) &&
                ($('tu').value !== '1' || p.unesco));
            l.sort((a, b) => $('ts').value === 'country' ? (a.country + a.name).localeCompare(b.country + b.name, 'ru') : a.name.localeCompare(b.name, 'ru'));
            $('tres').innerHTML = l.length ? l.map(card).join('') : '<div class="empty" style="grid-column:1/-1"><div class="big">🗺</div><h3>Ничего не найдено</h3></div>';
            $('tcnt').textContent = `Показано ${l.length} из ${t.items.length}`;
            bindCards($('tres'), l);
            document.querySelectorAll('#tres .rev').forEach(e => e.classList.add('in'));
        };
        ['tq', 'tc', 'tk', 'tu', 'ts'].forEach(id => $(id).addEventListener('input', apply));
        $('treset').onclick = () => { ['tq', 'tc', 'tk', 'tu'].forEach(id => $(id).value = ''); $('ts').value = 'name'; apply(); };
        apply();
    });
}