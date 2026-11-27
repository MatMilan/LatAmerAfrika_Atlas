// js/app.js — маршрутизация и страницы.
import * as D from './data.js';
import { mountMap } from './map.js';
import { hydrateMedia, loadMedia, mediaSlot } from './media.js';
import { bindTourism, bindTourismSection, pageTourism, tourismSection } from './tourism.js';
import * as U from './ui.js';

const main = document.getElementById('main');
const { esc, nf, flag, rc, badge, ruDate } = U;
let cleanup = null, newsPeriod = 'week', unmountMap = null;

const route = () => (location.hash || '#/').replace(/^#\/?/, '').split('/');
const go = h => { location.hash = h; };
const regionName = c => D.regionOf(c).name;

function head(kick, title, text) {
  return `<div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Атлас</a><span>›</span><span>${esc(kick)}</span></div><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p></div></div>`;
}
function sec(id, title, body, src = '') { return `<section class="sec rev" id="${id}"><h2>${title}</h2>${body}${src}</section>`; }

/* ---------- Главная ---------- */
function pageHome() {
  const cplp = D.state.countries.filter(c => c.cplp);
  const br = D.byId('br');
  const cad = [['Новости', D.CADENCE.news, D.state.news], ['Должностные лица', D.CADENCE.officials, D.state.officials], ['Показатели', D.CADENCE.indicators, D.state.indicators]];
  return `<section class="hero"><div class="wrap hero-grid">
    <div>
      <span class="kicker">Этап 9 · Восточная Африка</span>
      <h1>Атлас <em>Африки</em> и Латинской Америки</h1>
      <p class="lead">Девять блоков наполнения: лузофонный мир, испаноязычная Южная Америка, Мексика и Центральная Америка, Карибский бассейн, Северная и Южная Африка, Западная Африка, Центральная Африка, Восточная Африка. Остальные страны мира показаны контуром и получают цвет по мере наполнения.</p>
      <div class="row"><a class="btn btn-1" href="#/country/br">Начать с Бразилии →</a><a class="btn btn-2" href="#/map">Открыть карту</a><a class="btn btn-2" href="#/data">Регламент обновления</a></div>
      <div class="stats">
        <div class="stat"><b>${D.state.countries.length}</b><span>стран в текущем этапе</span></div>
        <div class="stat"><b>${cplp.length}</b><span>членов CPLP</span></div>
        <div class="stat"><b>${Object.keys(D.state.regions).length}</b><span>регионов</span></div>
        <div class="stat"><b>3</b><span>слоя автообновления</span></div>
      </div>
    </div>
    <div class="hero-art" aria-hidden="true"><div class="globe"></div><div class="chip-float a">🌍 Африка</div><div class="chip-float b">🌎 Америка</div></div>
  </div></section>
  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Ход работы</span><h2>Этапы наполнения</h2></div><p>Каждый этап — законченный географический блок с профилями, источниками и регламентом обновления. Разделы, требующие особой осторожности, оформлены заглушками с планом.</p></div>
    <div class="grid-4">${[
      { n: 1, t: 'Лузофонный мир', d: 'Девять стран CPLP на четырёх континентах, связанных португальским языком.', ids: D.state.countries.filter(c => c.cplp).map(c => c.id) },
      { n: 2, t: 'Испаноязычная Южная Америка', d: 'Девять государств от Карибского фасада до Ла-Платы и Огненной Земли.', ids: D.state.countries.filter(c => c.region === 'sam' && !c.cplp && !['gy','sr'].includes(c.id)).map(c => c.id) },
      { n: 3, t: 'Мексика и Центральная Америка', d: 'Мезоамерика и перешеек между двумя Америкками плюс Гайана и Суринам на Гвианском щите — наследие майя, вулканические нагорья, два океана и англо-нидерландское языковое наследие.', ids: D.state.countries.filter(c => c.region === 'mx' || ['gy','sr'].includes(c.id)).map(c => c.id) },
      { n: 4, t: 'Карибский бассейн', d: 'Островные государства и территории Больших и Малых Антильских островов и Багамского архипелага; правовые статусы указаны явно.', ids: D.state.countries.filter(c => c.region === 'cb').map(c => c.id) },
      { n: 5, t: 'Северная и Южная Африка', d: 'Одиннадцать стран от Средиземноморья и долины Нила до Калахари, Намиба и Капского региона.', ids: D.state.countries.filter(c => ['na','sa'].includes(c.region)).map(c => c.id) },
      { n: 6, t: 'Западная Африка', d: 'Четырнадцать стран от Сахеля до Гвинейского залива: империи Магриба и Сахеля, лесные массивы, дельта Нигера.', ids: D.state.countries.filter(c => c.region === 'wa').map(c => c.id) },
      { n: 7, t: 'Центральная Африка', d: 'Шесть стран бассейна Конго и озера Чад: экваториальные леса, вулканы Альбертинского рифта, сахельские плато. Регион закрыт полностью.', ids: D.state.countries.filter(c => c.region === 'ca').map(c => c.id) },
      { n: 8, t: 'Острова и Африканский Рог', d: 'Восемь стран: вулканические и коралловые острова Индийского океана, Мадагаскар с его эндемизмом, Джибути у Баб-эль-Мандеба, Эритрея и Эфиопия с нагорьями и наследием Аксума.', ids: D.state.countries.filter(c => ['km','dj','mg','mu','sc','so','er','et'].includes(c.id)).map(c => c.id) },
      { n: 9, t: 'Восточная Африка', d: 'Девять стран региона Великих озёр и Африканского Рога: озёра Виктория и Танганьика, Рифтовая долина, вулканы Вирунга, саванны Серенгети и Масаи-Мара.', ids: D.state.countries.filter(c => ['bi','ke','mw','rw','tz','ug','ss','zm','zw'].includes(c.id)).map(c => c.id) }
    ].map(s => `<a class="region-card rev" style="--rc:${['#1f6fb2','#1f8a5f','#2c6ca5','#7a4fa3','#d2691e','#d19a15','#c2542e','#12798a','#5f8d4e'][s.n-1]}" href="#/countries"><b>${s.ids.length}</b><span class="meta">Этап ${s.n}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></a>`).join('')}</div>
  </div></section>
  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Автообновление</span><h2>Три слоя, три расписания</h2></div><p>Каждый датасет хранит дату генерации и период актуальности. Просрочка показывается явно, а не маскируется.</p></div>
    <div class="grid-3">${cad.map(([n, c, ds]) => { const f = D.freshness(ds?.generatedAt, c); return `<article class="m-card rev"><div class="n">${c === 1 ? '24ч' : c === 7 ? '7д' : '1г'}</div><h3>${n}</h3><p>${badge(f.status)} ${esc(f.label)}</p><p style="margin-top:8px">Источник: ${n === 'Новости' ? 'RSS-ленты' : n === 'Должностные лица' ? 'Wikidata + официальная сверка' : 'World Bank API'}</p></article>`; }).join('')}</div>
  </div></section>

  <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Регионы</span><h2>География охвата</h2></div><a class="btn btn-2 btn-s" href="#/countries">Весь каталог →</a></div>
    <div class="grid-4">${Object.entries(D.state.regions).map(([id, r]) => `<a class="region-card rev" style="--rc:${r.color}" href="#/region/${id}"><b>${D.inRegion(id).length}</b><span class="dot"></span><span class="meta">Регион</span><h3>${esc(r.name)}</h3><p>${esc(r.note)}</p></a>`).join('')}</div>
  </div></section>

  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Лузофонный мир</span><h2>Девять стран одного языка</h2></div><p>Португальский язык объединяет Южную Америку, Африку, Европу и Юго-Восточную Азию. Карточки ведут к полным профилям.</p></div>
    <div class="grid-4">${cplp.map(U.countryCard).join('')}</div>
  </div></section>

  <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 2</span><h2>Испаноязычная Южная Америка</h2></div><p>Девять государств от Карибского фасада до Ла-Платы. Гайана и Суринам войдут в следующий блок вместе с Карибским бассейном.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => c.region === 'sam' && !c.cplp).map(U.countryCard).join('')}</div>
  </div></section>
 
  <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 3</span><h2>Мексика, Центральная Америка и Гвианский щит</h2></div><p>Десять стран: семь государств перешейка и Мексика, а также Гайана и Суринам — англо- и нидерландоязычные страны Южной Америки, культурно связанные с Карибским бассейном. Наследие майя, вулканические хребты, барьерные рифы и канал между океанами.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => c.region === 'mx' || ['gy','sr'].includes(c.id)).map(U.countryCard).join('')}</div>
  </div></section>

  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 4</span><h2>Карибский бассейн</h2></div><p>Островные государства и территории. Записи, не являющиеся суверенными государствами, помечены правовым статусом; разделы, требующие редакторской осторожности, оформлены заглушками.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => c.region === 'cb').map(U.countryCard).join('')}</div>
  </div></section>
  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 5</span><h2>Северная и Южная Африка</h2></div><p>Одиннадцать стран от Средиземноморья до Капского региона. Разделы, требующие особой редакторской осторожности, оформлены заглушками с планом наполнения.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => ['na','sa'].includes(c.region)).map(U.countryCard).join('')}</div>
  </div></section>
  <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 6</span><h2>Западная Африка</h2></div><p>Четырнадцать стран от Сахеля до Гвинейского залива. Империи Мали и Сонгай, лесные массивы Верхней Гвинеи, дельта Нигера и сахельские торговые пути.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => c.region === 'wa').map(U.countryCard).join('')}</div>
  </div></section>
  <section class="blk"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 7</span><h2>Центральная Африка</h2></div><p>Шесть стран бассейна Конго и озера Чад. Второй по площади массив экваториального леса в мире, вулканы Альбертинского рифта, сахельские плато и трансграничные охраняемые комплексы.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => c.region === 'ca').map(U.countryCard).join('')}</div>
  </div></section>
  <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 8</span><h2>Острова Индийского океана и Африканский Рог</h2></div><p>Восемь стран: Мадагаскар с четвертью континентального эндемизма, гранитные и коралловые Сейшелы, вулканические Коморы, Маврикий, Джибути у входа в Красное море, Эритрея и Эфиопия.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => ['km','dj','mg','mu','sc','so','er','et'].includes(c.id)).map(U.countryCard).join('')}</div>
  </div></section>
    <section class="blk" style="background:rgba(255,253,247,.5);border-block:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Этап 9</span><h2>Восточная Африка: Великие озёра и Африканский Рог</h2></div><p>Девять стран: регион Великих озёр с озёрами Виктория и Танганьика, Восточно-Африканская рифтовая долина с вулканами, саванны Серенгети и Масаи-Мара. Разделы, требующие особой редакторской осторожности, оформлены заглушками с планом наполнения.</p></div>
    <div class="grid-4">${D.state.countries.filter(c => ['bi','ke','mw','rw','tz','ug','ss','zm','zw'].includes(c.id)).map(U.countryCard).join('')}</div>
  </div></section>
  <section class="blk" style="border-top:1px solid var(--line)"><div class="wrap">
    <div class="head"><div><span class="kicker">Принципы</span><h2>Справка, а не сенсация</h2></div></div>
    <div class="grid-3">
      <article class="m-card rev"><div class="n">01</div><h3>Источник у факта</h3><p>Значение, ссылка, дата оценки и статус проверки. Неподтверждённое помечается, а не публикуется как истина.</p></article>
      <article class="m-card rev"><div class="n">02</div><h3>Новости отдельно</h3><p>Лента живёт своим слоем, машинный перевод помечается, чувствительные темы даются нейтральной сводкой.</p></article>
      <article class="m-card rev"><div class="n">03</div><h3>Пустое поле честнее</h3><p>Если сверка не выполнена, интерфейс показывает «требует проверки» и дату последней попытки.</p></article>
    </div>
  </div></section>`;
}

/* ---------- Каталог ---------- */
function pageCountries(rid) {
  const r = rid ? D.state.regions[rid] : null;
  const uniq = k => [...new Set(D.state.countries.map(c => c[k]))].sort((a, b) => String(a).localeCompare(String(b), 'ru'));
  const opt = a => a.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  return `${head(r ? 'Регион' : 'Каталог', r ? r.name : 'Страны', r ? r.note : 'Поиск по названию, столице и региону. Фильтры по региону, валюте, форме правления и членству в CPLP.')}
  <div class="wrap">
    <div class="toolbar">
      <div class="f"><label for="q">Поиск</label><input id="q" type="search" placeholder="Бразилия, Луанда, Африка…"></div>
      <div class="f"><label for="fr">Регион</label><select id="fr"><option value="">Все</option>${Object.entries(D.state.regions).map(([id, x]) => `<option value="${id}"${id === rid ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="fc">Валюта</label><select id="fc"><option value="">Любая</option>${opt(uniq('currency'))}</select></div>
      <div class="f"><label for="fg">Форма правления</label><select id="fg"><option value="">Любая</option>${opt(uniq('government'))}</select></div>
      <div class="f"><label for="fp">Сообщество</label><select id="fp"><option value="">Все</option><option value="cplp">Только CPLP</option></select></div>
      <div class="f"><label for="fs">Сортировка</label><select id="fs"><option value="name">По названию</option><option value="area">По площади</option><option value="capital">По столице</option></select></div>
    </div>
    <div class="res-line"><span id="cnt"></span><button class="btn btn-2 btn-s" id="reset">Сбросить</button></div>
    <div class="grid-4" id="res"></div>
  </div>`;
}
function bindCountries(rid) {
  const $ = id => document.getElementById(id);
  const apply = () => {
    const t = $('q').value.trim().toLowerCase();
    let l = D.state.countries.filter(c =>
      (!t || [c.name, c.official, c.capital, regionName(c), c.id, c.iso3].join(' ').toLowerCase().includes(t)) &&
      (!$('fr').value || c.region === $('fr').value) &&
      (!$('fc').value || c.currency === $('fc').value) &&
      (!$('fg').value || c.government === $('fg').value) &&
      ($('fp').value !== 'cplp' || c.cplp));
    const s = $('fs').value;
    l.sort((a, b) => s === 'name' ? a.name.localeCompare(b.name, 'ru') : s === 'capital' ? a.capital.localeCompare(b.capital, 'ru') : b.area - a.area);
    $('res').innerHTML = l.length ? l.map(U.countryCard).join('') : '<div class="empty" style="grid-column:1/-1"><div class="big">🧭</div><h3>Ничего не найдено</h3><p>Измените запрос или сбросьте фильтры.</p></div>';
    $('cnt').textContent = `Показано ${l.length} из ${D.state.countries.length}`;
    U.bindStars($('res'), render); U.reveal();
  };
  ['q', 'fr', 'fc', 'fg', 'fp', 'fs'].forEach(id => $(id).addEventListener('input', apply));
  $('reset').onclick = () => { $('q').value = ''; $('fr').value = rid || ''; $('fc').value = ''; $('fg').value = ''; $('fp').value = ''; $('fs').value = 'name'; apply(); };
  apply();
}

/* ---------- Страна ---------- */
function officialsTable(id) {
  const { rows, generatedAt } = D.officialsFor(id);
  const f = D.freshness(generatedAt, D.CADENCE.officials);
  if (!rows.length) return `<div class="note w">⚠ Карточки должностных лиц не заполнены. Еженедельный job <code>update:officials</code> сверяет главу государства и правительства по Wikidata; министр иностранных дел требует официальной сверки.</div>`;
  return `<div class="note ${f.status === 'verified' ? 'i' : 'w'}">${f.status === 'verified' ? '✓' : '⚠'} Слой обновляется еженедельно · ${esc(f.label)} · ${ruDate(generatedAt)}. Имена со статусом «требует проверки» не подтверждены автоматической сверкой.</div>
  <div class="tw"><table><thead><tr><th>Должность</th><th>Имя</th><th>Сведения на</th><th>Статус</th><th>Источник</th></tr></thead><tbody>
  ${rows.map(o => `<tr><td>${esc(o.role)}</td><td><b>${o.name ? esc(o.name) : '<span class="meta">не подтверждено</span>'}</b></td><td>${ruDate(o.asOf)}</td><td>${badge(o.status)}</td><td><a href="${esc(o.source.u)}" target="_blank" rel="noopener">${esc(o.source.t)} ↗</a></td></tr>`).join('')}
  </tbody></table></div>`;
}
function indicatorsBlock(c) {
  const { values, at, origin, notEconomy, noData } = D.indicatorsFor(c);
  const keys = Object.keys(D.WB);
  const has = Object.keys(values).length > 0;
  if (notEconomy) return `<div class="note i">ℹ Эта запись не выделена в отдельную экономику в базе Всемирного банка, поэтому сопоставимые показатели по ней не публикуются. Данные приводятся по государству, в состав которого она входит, либо по национальным статистическим службам.</div>
    <div class="src">${badge('info')}<span>Источник: <a href="https://data.worldbank.org/country" target="_blank" rel="noopener">перечень экономик Всемирного банка ↗</a></span><span>Национальная служба: <a href="${esc(D.state.sources.countries[c.id]?.stats || '#')}" target="_blank" rel="noopener">статистическое ведомство ↗</a></span></div>`;
  return `<div class="note ${has ? 'i' : 'w'}">${has ? `✓ Источник: Всемирный банк, API v2 · слой обновляется ежегодно · получено ${ruDate(at)} (${esc(origin)}).` : '⚠ Показатели ещё не загружены. Нажмите «Обновить показатели» — данные будут получены напрямую из Всемирного банка, либо дождитесь ежегодного workflow.'}</div>
  <div class="ind-grid">${keys.map(k => {
    const v = values[k], m = D.WB[k], absent = noData.includes(k);
    return `<div class="ind"><small>${esc(m.label)}</small><b>${v ? D.fmtIndicator(k, v.value) : '—'}</b><small>${v ? `${esc(m.unit)} · ${esc(v.year)}` : absent ? 'нет в базе по этой экономике' : 'ожидает загрузки'}</small>${v ? `<div class="src" style="border:0;padding:0;margin-top:6px"><a href="${esc(v.url)}" target="_blank" rel="noopener">World Bank ↗</a></div>` : absent ? `<div class="src" style="border:0;padding:0;margin-top:6px">${badge('info')}</div>` : ''}</div>`;
  }).join('')}</div>
  ${noData.length ? `<div class="note i" style="margin-top:12px">ℹ Показателей нет в базе: ${noData.map(k => esc(D.WB[k]?.label || k)).join(', ')}. Это пробел источника, а не ошибка загрузки.</div>` : ''}
  <div class="row"><button class="btn btn-2 btn-s" id="wbBtn">Обновить показатели</button><span class="meta" id="wbMsg"></span></div>`;
}
function newsBlock(id) {
  const { mode, generatedAt, items } = D.newsFor(id);
  const max = newsPeriod === 'today' ? 1 : newsPeriod === 'week' ? 7 : 30;
  const now = new Date();
  const fresh = items.filter(i => Math.floor((now - new Date(i.date)) / 864e5) <= max);
  const list = mode === 'live' ? fresh : items;
  const f = D.freshness(generatedAt, D.CADENCE.news);
  return `<div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center">
    <div><h2 style="margin:0">Новости страны</h2><p class="meta" style="margin:4px 0 0">Отдельный слой · ежедневное обновление · машинный перевод помечается</p></div>
    <div class="seg" id="nseg">${[['today', 'Сегодня'], ['week', 'Неделя'], ['month', 'Месяц']].map(([k, l]) => `<button data-p="${k}" class="${newsPeriod === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  </div>
  <div class="note ${mode === 'live' ? (f.status === 'verified' ? 'i' : 'w') : 'w'}">${mode === 'live' ? `${f.status === 'verified' ? '✓' : '⚠'} Лента активна · ${esc(f.label)}.` : '⚠ Лента не инициализирована: показан датированный архив событий, а не текущие новости. Запустите <code>npm run update:news</code> или дождитесь ежедневного workflow (06:00 UTC).'}</div>
  ${list.length ? list.map(n => `<article class="news-i">
      <span class="pill">${esc(n.category)}</span> ${mode === 'live' ? badge('verified') : '<span class="badge b-empty">архив</span>'}
      <h4>${esc(n.ru || n.original)}</h4>
      ${n.ru ? `<div class="orig">${esc(n.original)}</div>` : ''}
      <div class="news-m"><span>${esc(n.source)}</span><span>${ruDate(n.date)}</span><span>${n.translationStatus === 'ok' ? 'Машинный перевод · требует редакторской проверки' : 'Перевод ожидает проверки'}</span><a href="${esc(n.url)}" target="_blank" rel="noopener">Источник ↗</a></div>
    </article>`).join('')
      : '<div class="empty"><div class="big">📰</div><h3>За выбранный период материалов нет</h3><p>Расширьте период или дождитесь следующего обновления ленты.</p></div>'}`;
}
function deferredHtml(d) {
  return `<div class="note w"><b>Раздел отложен.</b> ${esc(d.reason)}</div>
  <div class="deferred">
    <div class="deferred-tag">Заглушка · ожидает редакторской подготовки</div>
    <p>${esc(d.placeholder || 'Материал будет добавлен после проверки по официальным источникам.')}</p>
    ${d.safe?.length ? `<h3>Нейтральная часть, доступная сейчас</h3>${U.facts(d.safe)}` : ''}
    ${d.plan?.length ? `<h3>План наполнения</h3><ol class="deferred-plan">${d.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
  </div>`;
}
async function pageCountry(id) {
  const c = D.byId(id);
  if (!c) return page404();
  let p = null;
  try { p = await D.loadProfile(id); } catch { p = null; }
  const color = rc(c);
  const quick = [['Столица', c.capital], ['Регион', regionName(c)], ['Площадь', nf(c.area) + ' км²'], ['Языки', c.languages], ['Валюта', c.currency], ['Часовой пояс', c.timezone], ['Телефонный код', c.phone], ['Домен', c.tld], ['Форма правления', c.government], [D.dateLabel(c), ruDate(c.independence)]];
  const toc = [['indicators', 'Показатели'], ['geography', 'География'], ['society', 'Население'], ['politics', 'Политическое устройство'], ['symbols', 'Символы'], ['figures', 'Видные деятели'], ['officials', 'Государственные служащие'], ['history', 'История'], ['economy', 'Экономика'], ['international', 'Международные связи'], ['security', 'Безопасность'], ['culture', 'Культура'], ['tourism', 'Туризм'], ['news', 'Новости'], ['notes', 'Заметки']];
  const S = p?.sections || {};
  const wrap = (key, title, inner, src) => {
    const d = D.deferredFor(c.id, key);
    if (d && d.mode === 'partial') return sec(key, title,
      `<div class="note w"><b>Раздел наполняется.</b> ${esc(d.reason)}</div>${inner}
       <div class="deferred" style="margin-top:14px"><div class="deferred-tag">Что ещё предстоит добавить</div>
       ${d.plan?.length ? `<ol class="deferred-plan">${d.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '<p>План уточняется редактором.</p>'}</div>`,
      U.srcLine([...(p?.sources || []), ...(d.sources || [])], p?.updated, 'review'));
    if (d) return sec(key, title, deferredHtml(d), U.srcLine(d.sources || [], p?.updated, 'review'));
    return inner ? sec(key, title, inner, src) : '';
  };
  const block = (key, title) => wrap(key, title, S[key] ? `<p>${esc(S[key].text)}</p>${U.facts(S[key].facts || [])}` : '', U.srcLine(p?.sources, p?.updated, p?.status));
  return `<div class="wrap" style="padding-top:26px">
    <div class="crumbs"><a href="#/">Атлас</a><span>›</span><a href="#/region/${c.region}">${esc(regionName(c))}</a><span>›</span><span>${esc(c.name)}</span></div>
    <div class="c-hero" style="--rc:${color};margin-top:16px"><div class="c-hero-g">
      <div class="hero-media">${mediaSlot('flag', c.id, 'Флаг: ' + c.name, '#e8b23a', 'data-zoom="off"')}</div>
      <div><span class="kicker">${esc(regionName(c))} · ${esc(c.capital)}${c.cplp ? ' · CPLP' : ''}</span><h1>${esc(c.name)}</h1><p class="lead">${esc(p?.lead || c.official)}</p></div>
      <div class="row"><button class="btn" data-fav="${c.id}">${U.favs.has(c.id) ? '★ В избранном' : '☆ В избранное'}</button><button class="btn" id="cmpBtn">⇄ Сравнить</button><a class="btn" href="#/map/${c.id}">На карте</a></div>
    </div></div>
    ${D.statusOf(c.id) ? `<div class="note i"><b>${esc(D.statusOf(c.id).label)}.</b> ${esc(D.statusOf(c.id).text)}${D.statusOf(c.id).sources?.[0] ? ` <a href="${esc(D.statusOf(c.id).sources[0].u)}" target="_blank" rel="noopener">Источник ↗</a>` : ''}</div>${U.facts(D.statusOf(c.id).facts || [])}` : ''}
    <div class="quick">${quick.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
    ${!p ? '<div class="note w">⚠ Развёрнутый профиль этой страны ещё не подготовлен. Базовая карточка заполнена; остальные разделы не выдумываются.</div>' : ''}
    <div class="c-layout">
      <aside class="toc">${toc.map(([k, t]) => `<a href="#${k}" data-a="${k}">${t}</a>`).join('')}</aside>
      <div>
        ${sec('indicators', 'Население и экономика', indicatorsBlock(c))}
        ${block('geography', 'География')}
        ${block('society', 'Население и общество')}
        ${block('politics', 'Политическое устройство')}
        ${S.symbols ? sec('symbols', 'Государственные символы', `<div class="symbols-media">${mediaSlot('flag', c.id, 'Флаг ' + c.name, color)}${mediaSlot('coat', c.id, 'Герб ' + c.name, color)}</div><p>${esc(S.symbols.text)}</p>${U.facts(S.symbols.facts)}`, U.srcLine(p.sources, p.updated, p.status)) : ''}
        ${S.figures ? sec('figures', 'Видные деятели', U.people(S.figures, color), U.srcLine(p.sources, p.updated, p.status)) : ''}
        ${sec('officials', 'Текущие государственные служащие', officialsTable(c.id))}
        ${S.history ? sec('history', 'История', U.timeline(S.history), U.srcLine(p.sources, p.updated, p.status)) : ''}
        ${block('economy', 'Экономика')}
        ${S.international ? sec('international', 'Международные связи', `<p>${esc(S.international.text)}</p><h3>Связи с Россией</h3>${U.facts(S.international.russia || [])}`, U.srcLine(p.sources, p.updated, p.status)) : ''}
        ${wrap('security', 'Безопасность и текущие вызовы', S.security ? `<div class="note i">ℹ Нейтральная справочная сводка. Не заменяет официальные рекомендации для путешественников.</div><p>${esc(S.security.text)}</p>${U.facts(S.security.facts || [])}` : '', U.srcLine(p?.sources, p?.updated, 'review'))}
        ${block('culture', 'Культура и повседневная жизнь')}
        ${await tourismSection(c.id)}
        <section class="sec rev" id="news">${newsBlock(c.id)}</section>
        ${sec('notes', 'Источники и личные заметки', `<p>Профиль имеет статус ${badge(p?.status || 'review')} и дату среза ${ruDate(p?.updated)}.</p>${U.facts([['Официальное название', c.official], ['ISO 3166-1', c.id.toUpperCase() + ' / ' + c.iso3], ['Wikidata', D.state.sources.countries[c.id]?.qid || '—']])}<h3>Моя заметка</h3><textarea id="note" rows="5" placeholder="Что важно запомнить об этой стране?">${esc(U.notes[c.id] || '')}</textarea><div class="meta" id="noteMsg" style="margin-top:7px">Автосохранение в этом браузере</div>`, U.srcLine(p?.sources || [], p?.updated, p?.status || 'review'))}
      </div>
    </div></div>`;
}
function bindCountry(c) {
  U.bindStars(document, render);
  document.getElementById('cmpBtn').onclick = () => { const p = U.ls.get('cmp', ['br', 'ao']); U.ls.set('cmp', [c.id, p[0] === c.id ? p[1] : p[0]]); go('#/compare'); };
  const note = document.getElementById('note'), msg = document.getElementById('noteMsg');
  let t; note.oninput = () => { clearTimeout(t); msg.textContent = 'Сохраняем…'; t = setTimeout(() => { U.notes[c.id] = note.value; U.saveNotes(); msg.textContent = 'Сохранено · ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); }, 400); };
  document.querySelectorAll('.toc a').forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.a)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const seg = document.getElementById('nseg');
  seg?.querySelectorAll('button').forEach(b => b.onclick = () => { newsPeriod = b.dataset.p; render(false); });
  const wb = document.getElementById('wbBtn'), wm = document.getElementById('wbMsg');
  const runWB = async () => {
    wb.disabled = true; wm.textContent = 'Запрашиваем Всемирный банк…';
    try { const r = await D.wbFetch(c.iso3); wm.textContent = r.ok ? 'Показатели получены' : 'Источник недоступен'; if (r.ok) { U.toast('Показатели обновлены из Всемирного банка'); render(false); return; } }
    catch { wm.textContent = 'Источник недоступен — попробуйте позже'; }
    wb.disabled = false;
  };
  wb.onclick = runWB;
  if (!Object.keys(D.indicatorsFor(c).values).length && navigator.onLine) runWB();
  const io = new IntersectionObserver(en => en.forEach(e => { if (e.isIntersecting) document.querySelectorAll('.toc a').forEach(a => a.classList.toggle('on', a.dataset.a === e.target.id)); }), { rootMargin: '-90px 0px -70% 0px' });
  document.querySelectorAll('.sec').forEach(s => io.observe(s));
  cleanup = () => io.disconnect();
  bindTourismSection(c.id);
}

/* ---------- Сравнение ---------- */
function pageCompare() {
  const o = D.state.countries.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  return `${head('Сравнение', 'Две страны рядом', 'Сопоставление базовых характеристик и загруженных показателей Всемирного банка.')}
  <div class="wrap"><div class="cmp-ctl">
    <div class="f"><label for="ca">Первая страна</label><select id="ca">${o}</select></div>
    <button class="ib" id="swap" title="Поменять местами">⇄</button>
    <div class="f"><label for="cb">Вторая страна</label><select id="cb">${o}</select></div>
  </div><div id="cmpOut"></div></div>`;
}
function bindCompare() {
  const a = document.getElementById('ca'), b = document.getElementById('cb');
  const p = U.ls.get('cmp', ['br', 'ao']);
  a.value = D.byId(p[0]) ? p[0] : 'br'; b.value = D.byId(p[1]) ? p[1] : 'ao';
  const draw = () => {
    const x = D.byId(a.value), y = D.byId(b.value);
    U.ls.set('cmp', [x.id, y.id]);
    const ix = D.indicatorsFor(x).values, iy = D.indicatorsFor(y).values;
    const card = c => `<article class="card" style="--rc:${rc(c)}"><div class="cmp-top"><span style="font-size:42px">${flag(c.id)}</span><h2>${esc(c.name)}</h2><div>${esc(c.capital)} · ${esc(regionName(c))}</div></div>
      <div style="padding:18px">${U.facts([['Площадь', nf(c.area) + ' км²'], ['Языки', c.languages], ['Валюта', c.currency], ['Форма правления', c.government], ['Независимость', ruDate(c.independence)]])}
      <div style="margin-top:16px"><small class="meta">Площадь относительно пары</small><div class="bar"><i style="width:${c.area / Math.max(x.area, y.area) * 100}%"></i></div></div>
      <a class="btn btn-1 btn-s" style="margin-top:16px" href="#/country/${c.id}">Открыть профиль →</a></div></article>`;
    const rows = [['Столица', c => c.capital], ['Регион', c => regionName(c)], ['Площадь, км²', c => nf(c.area)], ['Официальные языки', c => c.languages], ['Валюта', c => c.currency], ['Часовой пояс', c => c.timezone], ['Форма правления', c => c.government], ['CPLP', c => c.cplp ? 'да' : 'нет'], [D.dateLabel(x) === 'Ключевая дата' || D.dateLabel(y) === 'Ключевая дата' ? 'Ключевая дата' : 'Независимость', c => ruDate(c.independence)],
    ...Object.keys(D.WB).map(k => [D.WB[k].label, (c, i) => { const v = (i ? iy : ix)[k]; return v ? D.fmtIndicator(k, v.value) + ' (' + v.year + ')' : '—'; }])];
    document.getElementById('cmpOut').innerHTML = `<div class="cmp-grid">${card(x)}${card(y)}</div>
      <div class="sec" style="margin-top:16px"><div class="tw"><table><thead><tr><th>Показатель</th><th>${esc(x.name)}</th><th>${esc(y.name)}</th></tr></thead>
      <tbody>${rows.map(([l, fn]) => `<tr><td><b>${esc(l)}</b></td><td>${esc(fn(x, 0))}</td><td>${esc(fn(y, 1))}</td></tr>`).join('')}</tbody></table></div></div>`;
  };
  a.onchange = b.onchange = draw;
  document.getElementById('swap').onclick = () => { [a.value, b.value] = [b.value, a.value]; draw(); };
  draw();
}

/* ---------- Избранное ---------- */
function pageFavorites() {
  const l = [...U.favs].map(D.byId).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return `${head('Личное', 'Избранные страны', 'Хранится локально в браузере. Регистрация и сервер не нужны.')}
  <div class="wrap">${l.length ? `<div class="res-line"><span>Сохранено: ${l.length}</span><button class="btn btn-2 btn-s" id="cmpFav" ${l.length < 2 ? 'disabled' : ''}>Сравнить первые две</button></div><div class="grid-4">${l.map(U.countryCard).join('')}</div>`
      : '<div class="empty"><div class="big">☆</div><h2>Список пуст</h2><p>Нажмите звезду на карточке страны.</p><a class="btn btn-1" href="#/countries">Выбрать страну</a></div>'}</div>`;
}

/* ---------- Методология ---------- */
function pageMethodology() {
  const s = D.state.sources;
  return `${head('Редакционная политика', 'Источники и методология', 'Как проект отделяет справочные сведения от новостей, фиксирует даты и обращается с непроверенными данными.')}
  <div class="wrap">
    <div class="m-grid">${(s.hierarchy || []).map((h, i) => `<article class="m-card rev"><div class="n">${i + 1}</div><h3>${esc(h.t)}</h3><p>${esc(h.d)}</p></article>`).join('')}</div>
    ${sec('st', 'Статусы данных', `<div class="facts">
      <div class="fact"><small>Подтверждено</small><b>${badge('verified')}</b><p class="meta">Есть источник, дата и выполненная сверка.</p></div>
      <div class="fact"><small>Требует проверки</small><b>${badge('review')}</b><p class="meta">Значение — заготовка либо сверка не выполнялась.</p></div>
      <div class="fact"><small>Устарело</small><b>${badge('stale')}</b><p class="meta">Превышен период актуальности слоя.</p></div>
      <div class="fact"><small>Нет данных</small><b>${badge('empty')}</b><p class="meta">Поле не заполняется догадками.</p></div></div>`)}
    ${sec('nw', 'Новости — отдельный слой', `<p>Заголовок, перевод, источник, дата и ссылка хранятся отдельно от справочной статьи. Машинный перевод помечается всегда. Материалы с графическим насилием, шокирующими подробностями и непроверенными обвинениями не публикуются; чувствительные темы передаются нейтральной фактической сводкой со ссылками.</p><div class="note w">⚠ До первого запуска ежедневного job лента находится в режиме архива и явно помечается в интерфейсе.</div>`)}
    ${sec('geo', 'Картографические данные', `<p>Границы хранятся в GeoJSON. В репозитории — генерализованный обзорный контур; команда <code>npm run update:geo</code> заменяет его точными границами Natural Earth 110m с упрощением Дугласа–Пекера. Карта не является юридически точным источником границ.</p>`)}
    ${sec('chk', 'Что проверяется перед публикацией', `<ol><li>Официальное название, столица, регион, ISO-коды.</li><li>Актуальность статистики и дата оценки.</li><li>Конституционная основа и административное деление.</li><li>Персональный состав высших должностей по официальным источникам.</li><li>Даты дипломатических отношений и наличие представительств.</li><li>Лицензии изображений и корректность ссылок.</li><li>Отсутствие эмоционально окрашенных и недостоверных формулировок.</li></ol>`)}
  </div>`;
}

/* ---------- Данные ---------- */
function pageData() {
  const v = D.validate();
  const layers = [
    ['Новости', 'news', D.CADENCE.news, 'ежедневно, 06:00 UTC', 'RSS → data/news.json', 'npm run update:news'],
    ['Должностные лица', 'officials', D.CADENCE.officials, 'еженедельно, пн 07:00 UTC', 'Wikidata SPARQL → data/officials.json', 'npm run update:officials'],
    ['Население и экономика', 'indicators', D.CADENCE.indicators, 'ежегодно, 15 января', 'World Bank API → data/indicators.json', 'npm run update:indicators']
  ];
  return `${head('Служебное', 'Данные и автообновление', 'Структурная проверка, статус слоёв, экспорт каталога и регламент наполнения.')}
  <div class="wrap">
    <div class="audit"><h2>Структурная проверка</h2><p>Проверяется целостность данных, а не истинность каждого факта: содержательная сверка выполняется по источникам.</p>
      <div class="audit-g"><div class="audit-b"><b>${D.state.countries.length}</b><span>стран</span></div><div class="audit-b"><b>${Object.keys(D.state.regions).length}</b><span>регионов</span></div><div class="audit-b"><b>${v.errors.length}</b><span>ошибок</span></div><div class="audit-b"><b>${v.warnings.length}</b><span>предупреждений</span></div></div></div>
    ${sec('layers', 'Слои и расписания', `<div class="tw"><table><thead><tr><th>Слой</th><th>Период</th><th>Расписание</th><th>Последняя генерация</th><th>Статус</th><th>Команда</th></tr></thead><tbody>
      ${layers.map(([n, k, c, sch, pipe, cmd]) => { const f = D.freshness(D.state[k]?.generatedAt, c); return `<tr><td><b>${n}</b><div class="meta">${esc(pipe)}</div></td><td>${c} дн.</td><td>${esc(sch)}</td><td>${ruDate(D.state[k]?.generatedAt)}</td><td>${badge(f.status)}<div class="meta">${esc(f.label)}</div></td><td><code>${esc(cmd)}</code></td></tr>`; }).join('')}
      </tbody></table></div><div class="row"><button class="btn btn-1 btn-s" id="refresh">Перечитать данные из репозитория</button><span class="meta" id="refreshMsg"></span></div>`)}
    ${sec('act', 'Экспорт и импорт', `<div class="row"><button class="btn btn-1" id="exp">Экспорт countries.json</button><label class="btn btn-2" style="cursor:pointer">Импорт JSON<input type="file" id="imp" accept=".json" hidden></label><button class="btn btn-2" id="expAll">Экспорт полного среза</button></div><div class="note i">ℹ Импорт проверяет структуру и сохраняется только в localStorage этого браузера — файлы репозитория не изменяются.</div>`)}
    ${sec('deferred', 'Отложенные разделы', `<p class="meta">Разделы из реестра <code>data/deferred.json</code> не публикуются: вместо них показывается заглушка с причиной, нейтральной частью и планом наполнения.</p>${D.deferredList().length ? `<div class="tw"><table><thead><tr><th>Страна</th><th>Раздел</th><th>Причина</th></tr></thead><tbody>${D.deferredList().map(x => `<tr><td><a href="#/country/${x.id}">${esc(D.byId(x.id)?.name || x.id)}</a></td><td>${esc(x.key)}</td><td>${esc(x.reason)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="note i">✓ Отложенных разделов нет.</div>'}`)}
    ${sec('excluded', 'Исключённые записи', `<p class="meta">Записи, не включённые в каталог по методологическим причинам. На карте они показываются контуром без карточки.</p>${(D.state.deferred?.excluded || []).length ? `<div class="tw"><table><thead><tr><th>Запись</th><th>Причина</th><th>Источники</th></tr></thead><tbody>${D.state.deferred.excluded.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.reason)}</td><td>${(x.sources || []).map(s => `<a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)} ↗</a>`).join('<br>')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="note i">✓ Исключённых записей нет.</div>'}`)}
    ${sec('repo', 'Структура проекта', `<pre class="repo">index.html
css/styles.css
js/{data,ui,map,app}.js
data/
  regions.json  countries.json  sources.json
  officials.json  indicators.json  news.json
  geo/{countries,context}.json
  profiles/{br,pt,ao,mz,cv,gw,st,gq,tl}.json
scripts/{serve,update,validate}.mjs
.github/workflows/{update,validate}.yml</pre>`)}
    ${sec('res', 'Результаты проверки', (v.errors.length ? `<div class="note e">${v.errors.map(esc).join('<br>')}</div>` : '<div class="note i">✓ Структурных ошибок не обнаружено.</div>') + (v.warnings.length ? `<div class="note w">${v.warnings.map(esc).join('<br>')}</div>` : ''))}
  </div>`;
}
function bindData() {
  document.getElementById('exp').onclick = () => { U.download('countries.json', JSON.stringify({ schema: D.state.countriesMeta.schema || Object.keys(D.state.countries[0]), generatedAt: new Date().toISOString(), rows: D.state.countries.map(c => Object.values(c)) }, null, 2)); U.toast('countries.json выгружен'); };
  document.getElementById('expAll').onclick = () => { U.download('atlas-snapshot.json', JSON.stringify({ countries: D.state.countries, regions: D.state.regions, officials: D.state.officials, indicators: D.state.indicators, news: D.state.news }, null, 2)); U.toast('Полный срез выгружен'); };
  document.getElementById('refresh').onclick = async e => {
    const m = document.getElementById('refreshMsg'); e.target.disabled = true; m.textContent = 'Перечитываем…';
    try { await Promise.all(['officials.json', 'indicators.json', 'news.json'].map(p => D.jget(p, { fresh: true }))); await D.loadCore(); U.toast('Данные перечитаны'); render(false); }
    catch (err) { m.textContent = 'Ошибка: ' + err.message; e.target.disabled = false; }
  };
  document.getElementById('imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const rows = Array.isArray(j) ? j : j.rows;
      if (!Array.isArray(rows) || !rows.length) throw new Error('нет массива rows');
      const schema = j.schema || Object.keys(D.state.countries[0]);
      const next = rows.map(r => Array.isArray(r) ? Object.fromEntries(schema.map((k, i) => [k, r[i]])) : r);
      const prev = D.state.countries; D.state.countries = next;
      const v = D.validate();
      if (v.errors.length) { D.state.countries = prev; throw new Error(v.errors.slice(0, 3).join('; ')); }
      U.toast(`Импортировано стран: ${next.length}`, () => { D.state.countries = prev; render(false); });
      render(false);
    } catch (err) { U.toast('Импорт отклонён: ' + err.message); }
    e.target.value = '';
  };
}

function page404() { return `<div class="wrap" style="padding-top:80px"><div class="empty"><div class="big">🧭</div><h1>Страница не найдена</h1><a class="btn btn-1" href="#/countries">Открыть каталог</a></div></div>`; }

/* ---------- Рендер ---------- */
async function render(scroll = true) {
  cleanup?.(); cleanup = null; unmountMap?.(); unmountMap = null;
  const [r, id] = route();
  let html = '';
  if (!r || r === 'home') html = pageHome();
  else if (r === 'map') { html = head('Карта', 'Карта мира', 'Все страны мира контуром. Государства с готовой карточкой залиты цветом региона и открываются по клику.') + '<div class="wrap" id="mapHost"></div>'; }
  else if (r === 'countries') html = pageCountries();
  else if (r === 'region') html = pageCountries(id);
  else if (r === 'country') html = await pageCountry(id);
  else if (r === 'compare') html = pageCompare();
  else if (r === 'favorites') html = pageFavorites();
  else if (r === 'methodology') html = pageMethodology();
  else if (r === 'data') html = pageData();
  else if (r === 'tourism') html = await pageTourism();

  else html = page404();
  main.innerHTML = html;

  if (r === 'map') unmountMap = await mountMap(document.getElementById('mapHost'), { selected: id || null });
  else if (r === 'countries') bindCountries();
  else if (r === 'region') bindCountries(id);
  else if (r === 'country' && D.byId(id)) bindCountry(D.byId(id));
  else if (r === 'compare') bindCompare();
  else if (r === 'favorites') { U.bindStars(document, render); const b = document.getElementById('cmpFav'); if (b) b.onclick = () => { const l = [...U.favs].map(D.byId).filter(Boolean); U.ls.set('cmp', [l[0].id, l[1].id]); go('#/compare'); }; }
  else if (r === 'data') bindData();
  else if (r === 'tourism') bindTourism();
  else U.bindStars(document, render);

  document.querySelectorAll('.nav-links a').forEach(a => a.classList.toggle('on', a.dataset.r === (r || 'home') || (a.dataset.r === 'countries' && ['region', 'country'].includes(r))));
  document.getElementById('navLinks').classList.remove('on');
  document.getElementById('btnMenu').setAttribute('aria-expanded', 'false');
  await loadMedia();
  hydrateMedia(main);
  U.reveal();
  if (scroll) scrollTo({ top: 0, behavior: 'instant' });
}

async function bootError(err) {
  const isFile = location.protocol === 'file:';
  const files = ['countries.json', 'regions.json', 'sources.json', 'officials.json', 'indicators.json', 'news.json', 'media.json', 'tourism.json'];
  const rows = [];
  for (const f of files) {
    try {
      const r = await fetch('data/' + f, { cache: 'no-store' });
      if (!r.ok) { rows.push([f, 'HTTP ' + r.status, 'файл не найден сервером']); continue; }
      const t = await r.text();
      try { JSON.parse(t); rows.push([f, 'OK', (t.length / 1024).toFixed(0) + ' КБ']); }
      catch (e) { rows.push([f, 'JSON', e.message]); }
    } catch (e) { rows.push([f, 'СЕТЬ', e.message]); }
  }
  const broken = rows.filter(r => r[1] !== 'OK');
  main.innerHTML = `<div class="wrap" style="padding:8vh 0"><div class="empty" style="text-align:left">
    <div class="big" style="text-align:center">${isFile ? '🖥' : '⚠'}</div>
    <h1 style="text-align:center;font-size:34px">${isFile ? 'Открыто как файл, нужен сервер' : 'Проект не запустился'}</h1>
    <p class="lead" style="margin-inline:auto;text-align:center">${isFile
      ? 'Адрес начинается с file:// — браузер блокирует загрузку данных. Запустите сервер.'
      : 'Сервер работает, но часть данных или модулей не загрузилась. Ниже — точная причина.'}</p>
    <div class="note e" style="margin-top:18px"><b>Ошибка:</b> ${esc(err && err.message || String(err))}</div>
    <div class="note i"><b>Адрес страницы:</b> <code>${esc(location.href)}</code><br><b>Протокол:</b> <code>${esc(location.protocol)}</code> — должен быть <code>http:</code></div>
    <h3 style="margin-top:20px">Проверка данных</h3>
    <div class="tw"><table><thead><tr><th>Файл</th><th>Статус</th><th>Подробность</th></tr></thead><tbody>
      ${rows.map(([f, s, d]) => `<tr><td><code>data/${esc(f)}</code></td><td style="color:${s === 'OK' ? 'var(--ok)' : 'var(--bad)'}"><b>${esc(s)}</b></td><td>${esc(d)}</td></tr>`).join('')}
    </tbody></table></div>
    ${broken.length ? `<div class="note w" style="margin-top:14px">Проблемные файлы: <b>${broken.map(b => b[0]).join(', ')}</b>. Откройте их в VS Code — красная подсветка покажет место синтаксической ошибки. Чаще всего это лишняя или пропущенная запятая.</div>` : '<div class="note i" style="margin-top:14px">Все JSON загружаются и парсятся. Значит ошибка в JS-модуле — выполните <code>npm run doctor</code>, он проверит синтаксис и импорты.</div>'}
    <pre class="repo" style="margin-top:16px">npm run doctor      # точная диагностика
npm run dev         # сервер на http://localhost:5173</pre>
    <div class="row"><button class="btn btn-1" id="retry">Повторить загрузку</button><a class="btn btn-2" href="media-debug.html">Диагностика медиа</a><button class="btn btn-2" id="copyErr">Скопировать ошибку</button></div>
  </div></div>`;
  document.getElementById('retry').onclick = boot;
  document.getElementById('copyErr').onclick = async () => {
    const text = `URL: ${location.href}\nОшибка: ${err && err.stack || err}\n\n` + rows.map(r => r.join(' | ')).join('\n');
    try { await navigator.clipboard.writeText(text); } catch {}
  };
}
async function boot() {
  try {
    await D.loadCore();
    (D.state.warnings || []).forEach(w => U.toast('Слой данных повреждён: ' + w));
    U.initPalette();
    document.getElementById('btnMenu').onclick = e => { const on = document.getElementById('navLinks').classList.toggle('on'); e.currentTarget.setAttribute('aria-expanded', String(on)); };
    document.getElementById('footStamp').textContent = `Каталог: ${ruDate(D.state.countriesMeta.generatedAt)} · Новости: ${ruDate(D.state.news?.generatedAt)}`;
    addEventListener('hashchange', () => render(true));
    await render(true);
  } catch (err) { bootError(err); }
}
boot();
