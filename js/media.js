// js/media.js — локальные файлы по соглашению имён, повторные попытки, журнал попыток.
import { jget } from './data.js';
import { esc } from './ui.js';

let MEDIA = null, PLACES = null, mediaError = null;
export function mediaState() { return { loaded: !!MEDIA && !mediaError, error: mediaError, countries: Object.keys(MEDIA?.countries || {}).length, people: Object.keys(MEDIA?.people || {}).length, places: PLACES?.size || 0 }; }

export async function loadMedia(force = false) {
    if (!force && MEDIA && !mediaError && PLACES) return MEDIA;
    try { MEDIA = await jget('media.json', { fresh: force }); mediaError = null; }
    catch (e) { MEDIA = { countries: {}, people: {} }; mediaError = e.message; }
    try { const t = await jget('tourism.json', { fresh: force }); PLACES = new Map((t.items || []).map(p => [p.id, p])); }
    catch { PLACES = new Map(); }
    return MEDIA;
}
export const commons = (file, w = 640) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}${w ? `?width=${w}` : ''}`;
const clean = u => typeof u === 'string' && u.trim() ? u.split('?utm_')[0] : null;
const uniq = a => [...new Set(a.map(clean).filter(Boolean))];
const EXT = ['.svg', '.png', '.jpg', '.jpeg', '.webp'];
const b64url = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Имена файлов детерминированы скриптом fetch-assets.mjs — пробуем их независимо от JSON.
function localGuesses(spec) {
    if (spec.kind === 'flag' || spec.kind === 'coat') return EXT.map(e => `assets/media/${spec.key}-${spec.kind}${e}`);
    if (spec.kind === 'place') return EXT.map(e => `assets/media/place-${spec.key}${e}`);
    if (spec.kind === 'person') { const slug = 'person-' + b64url(spec.key || spec.title || '').slice(0, 14); return EXT.map(e => `assets/media/${slug}${e}`); }
    return [];
}

const WK = 'atlas:wiki';
const wcache = (() => { try { return JSON.parse(localStorage.getItem(WK)) || {}; } catch { return {}; } })();
const saveW = () => { try { localStorage.setItem(WK, JSON.stringify(wcache)); } catch { } };

export async function wiki(lang, title) {
    const key = lang + ':' + title, c = wcache[key];
    if (c && (c.v || Date.now() - c.at < 864e5)) { if (c.v) return c.v; throw new Error('кэш: нет данных'); }
    try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
        const r = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { headers: { Accept: 'application/json' }, signal: ctl.signal });
        clearTimeout(t);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const v = { thumb: j.thumbnail?.source || null, full: j.originalimage?.source || j.thumbnail?.source || null, extract: j.extract || '', page: j.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}` };
        wcache[key] = { at: Date.now(), v }; saveW(); return v;
    } catch (e) { wcache[key] = { at: Date.now(), v: null }; saveW(); throw e; }
}

export async function sourcesFor(spec) {
    const m = await loadMedia();
    const withGuess = (local, rest) => uniq([...local, ...(local.length ? [] : localGuesses(spec)), ...rest]);

    if (spec.kind === 'flag' || spec.kind === 'coat') {
        const r = m.countries?.[spec.key] || {}, k = spec.kind;
        const local = [spec.local, r[k + 'Local']].filter(Boolean);
        return {
            urls: withGuess(local, [r[k + 'Thumb'], r[k + 'Full'], ...(r[k] || []).map(f => commons(f, k === 'flag' ? 480 : 400))]),
            page: r[k + 'Page'] || null,
            license: [r[k + 'License'], r[k + 'Artist']].filter(Boolean).join(' · ') || 'Wikimedia Commons'
        };
    }

    if (spec.kind === 'place') {
        const p = PLACES.get(spec.key) || {};
        const local = [spec.local, p.local].filter(Boolean);
        const urls = withGuess(local, [spec.thumb, p.thumb, spec.img, p.img]);
        if (urls.length) return { urls, page: p.page || spec.page || null, extract: p.text || '', license: 'Wikimedia Commons' };
        const w = spec.wiki || p.wiki;
        if (!w) return { urls: [], page: null };
        try { const s = await wiki(w.lang || 'en', w.title); return { urls: uniq([...localGuesses(spec), s.thumb, s.full]), page: s.page, extract: s.extract, license: 'Wikimedia Commons / Wikipedia' }; }
        catch { return { urls: localGuesses(spec), page: null }; }
    }

    const r = m.people?.[spec.key] || m.people?.[spec.title] || {};
    const local = [spec.local, r.local].filter(Boolean);
    const urls = withGuess(local, [spec.thumb, r.thumb, spec.img, r.img]);
    if (urls.length) return { urls, page: r.page || spec.page || null, license: 'Wikimedia Commons' };
    const w = spec.wiki || r.wiki;
    if (!w) return { urls: localGuesses(spec), page: null };
    try { const s = await wiki(w.lang || 'en', w.title); return { urls: uniq([...localGuesses(spec), s.thumb, s.full]), page: s.page, extract: s.extract, license: 'Wikimedia Commons / Wikipedia' }; }
    catch { return { urls: localGuesses(spec), page: null }; }
}

function placeholder(spec) {
    const color = spec.color || '#12556f';
    const label = spec.kind === 'person' ? (spec.title || '?').trim().charAt(0).toUpperCase() : '';
    const glyph = spec.kind === 'place'
        ? '<path d="M8 44l14-18 10 12 8-9 16 15z" fill="currentColor" opacity=".55"/><circle cx="45" cy="18" r="6" fill="currentColor" opacity=".5"/>'
        : spec.kind === 'coat'
            ? '<path d="M32 8l20 7v18c0 13-9 21-20 25-11-4-20-12-20-25V15z" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".6"/>'
            : '<rect x="10" y="16" width="44" height="30" rx="3" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".6"/>';
    const inner = label ? `<text x="32" y="41" text-anchor="middle" font-family="Georgia,serif" font-size="28" fill="currentColor">${esc(label)}</text>` : glyph;
    return `<div class="ph" style="--pc:${color}" role="img" aria-label="${esc(spec.title || 'Изображение недоступно')}">
    <svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>
    <span>${spec.kind === 'person' ? 'Портрет не подобран' : 'Изображение недоступно'}</span></div>`;
}

const LOAD_TIMEOUT = 7000;

export function hydrateMedia(root = document) {
    const nodes = [...root.querySelectorAll('[data-media]')].filter(n => !n.dataset.hydrated);
    const run = async el => {
        el.dataset.hydrated = '1';
        const spec = {
            kind: el.dataset.media, key: el.dataset.key || '', title: el.dataset.title || '', color: el.dataset.color || '',
            wiki: el.dataset.wiki ? JSON.parse(el.dataset.wiki) : null,
            local: el.dataset.local || null, thumb: el.dataset.thumb || null, img: el.dataset.img || null
        };
        el.classList.add('skeleton');
        let res; try { res = await sourcesFor(spec); } catch (e) { res = { urls: localGuesses(spec), err: e.message }; }
        const tried = [];
        if (!res.urls.length) { el.classList.remove('skeleton'); el.classList.add('is-ph'); el.innerHTML = placeholder(spec); el.dataset.state = 'placeholder'; el.dataset.tried = 'цепочка пуста'; return; }

        let i = 0, settled = false, timer = null;
        const img = new Image();
        // loading="lazy" здесь недопустим: элемент отсоединён от документа и никогда не загрузится.
        // Ленивость обеспечивает IntersectionObserver выше.
        img.decoding = 'async'; img.alt = spec.title || '';
        const finish = ok => {
            settled = true; clearTimeout(timer);
            el.classList.remove('skeleton');
            el.dataset.tried = tried.join(' | ');
            if (ok) {
                el.classList.add('is-ready'); el.dataset.state = 'loaded'; el.dataset.srcUsed = res.urls[i];
                el.innerHTML = ''; el.append(img);
                if (res.page) { const a = document.createElement('a'); a.className = 'media-credit'; a.href = res.page; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Источник ↗'; a.title = res.license || ''; el.append(a); }
                if (el.dataset.zoom !== 'off') {
                    el.classList.add('zoomable');
                    el.onclick = ev => { if (ev.target.closest('a')) return; openLightbox([{ kind: spec.kind, key: spec.key, title: spec.title, src: res.urls[i], local: spec.local, thumb: spec.thumb, caption: res.extract || '', page: res.page, credit: res.license }], 0); };
                }
            } else { el.classList.add('is-ph'); el.dataset.state = 'placeholder'; el.innerHTML = placeholder(spec); }
        };
        const fail = () => { if (settled) return; clearTimeout(timer); tried.push(res.urls[i] + ' ✗'); i++; if (i < res.urls.length) { arm(); img.src = res.urls[i]; } else finish(false); };
        const arm = () => { clearTimeout(timer); timer = setTimeout(fail, LOAD_TIMEOUT); };
        img.onerror = fail;
        img.onload = () => { if (settled) return; tried.push(res.urls[i] + ' ✓'); finish(true); };
        arm(); img.src = res.urls[0];
    };
    if (!('IntersectionObserver' in window)) { nodes.forEach(run); return; }
    const io = new IntersectionObserver(en => en.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); run(e.target); } }), { rootMargin: '300px' });
    nodes.forEach(n => io.observe(n));
}

/* ---------- Лайтбокс ---------- */
let LB = { items: [], i: 0, el: null };
function ensureLB() {
    if (LB.el) return LB.el;
    const d = document.createElement('div');
    d.className = 'lightbox'; d.id = 'lightbox'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<button class="lb-x" aria-label="Закрыть">×</button>
    <button class="lb-nav prev" aria-label="Предыдущее">‹</button>
    <button class="lb-nav next" aria-label="Следующее">›</button>
    <figure class="lb-fig"><div class="lb-img skeleton"></div><figcaption><h3></h3><p></p><div class="lb-meta"></div></figcaption></figure>`;
    document.body.append(d);
    d.querySelector('.lb-x').onclick = closeLightbox;
    d.querySelector('.prev').onclick = () => stepLB(-1);
    d.querySelector('.next').onclick = () => stepLB(1);
    d.onclick = e => { if (e.target === d) closeLightbox(); };
    document.addEventListener('keydown', e => {
        if (!d.classList.contains('on')) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') stepLB(-1);
        if (e.key === 'ArrowRight') stepLB(1);
    });
    LB.el = d; return d;
}
async function paintLB() {
    const it = LB.items[LB.i]; if (!it) return;
    const d = LB.el, box = d.querySelector('.lb-img');
    d.querySelector('h3').textContent = it.title || '';
    d.querySelector('figcaption p').textContent = it.caption || '';
    d.querySelector('.lb-meta').innerHTML = `${it.credit ? esc(it.credit) + ' · ' : ''}${it.page ? `<a href="${esc(it.page)}" target="_blank" rel="noopener">Открыть источник ↗</a>` : ''} <span class="lb-count">${LB.i + 1} / ${LB.items.length}</span>`;
    d.querySelectorAll('.lb-nav').forEach(b => b.style.display = LB.items.length > 1 ? '' : 'none');
    box.className = 'lb-img skeleton'; box.innerHTML = '';
    let res; try { res = await sourcesFor(it); } catch { res = { urls: [] }; }
    const urls = uniq([it.local, it.src, ...res.urls]);
    if (!urls.length) { box.className = 'lb-img'; box.innerHTML = placeholder({ kind: it.kind, title: it.title }); return; }
    let i = 0, done = false, timer;
    const img = new Image();
    const next = () => { if (done) return; clearTimeout(timer); i++; if (i < urls.length) { arm(); img.src = urls[i]; } else { done = true; box.className = 'lb-img'; box.innerHTML = placeholder({ kind: it.kind, title: it.title }); } };
    const arm = () => { clearTimeout(timer); timer = setTimeout(next, LOAD_TIMEOUT); };
    img.onerror = next;
    img.onload = () => { if (done) return; done = true; clearTimeout(timer); box.className = 'lb-img'; box.innerHTML = ''; box.append(img); };
    arm(); img.src = urls[0];
}
export function openLightbox(items, i = 0) {
    LB.items = items.filter(Boolean); LB.i = Math.max(0, Math.min(i, LB.items.length - 1));
    ensureLB().classList.add('on'); document.body.style.overflow = 'hidden'; paintLB();
}
export function closeLightbox() { LB.el?.classList.remove('on'); document.body.style.overflow = ''; }
function stepLB(d) { LB.i = (LB.i + d + LB.items.length) % LB.items.length; paintLB(); }
export const mediaSlot = (kind, key, title, color, extra = '') =>
    `<div class="media" data-media="${kind}" data-key="${esc(key)}" data-title="${esc(title)}" data-color="${esc(color)}" ${extra}></div>`;