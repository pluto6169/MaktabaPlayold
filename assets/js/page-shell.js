/* ============================================================
   MaktabaPlay — Page Shell
   غلاف واحد لصفحات المحتوى: هيدر mp-header + تذييل موحّد.

   يعيد استخدام مكوّن mp-header وأنماطه في assets/css/game-header.css
   وتوكنز assets/css/brand-tokens.css، ولا يعرّف هوية بصرية جديدة.
   لا يلمس محرّكات الألعاب ولا محتوى الصفحات.

   التنقّل الرئيسي ثلاثة مقاصد فقط (الألعاب، المجالات، تقدّمي)؛
   الشعار يعود إلى الصفحة الرئيسية. بقية الروابط في التذييل.

   الاستخدام: MPPageShell.init({ active: 'games' })
   القيم المتاحة لـ active: games | fields | learning
   ============================================================ */
(function () {
  'use strict';

  var LOGO = 'pics/Brand Identity/maktabaplay_logo.png';
  var PORTFOLIO = 'https://pluto6169.github.io/Mohammed_Tarek_Portfolio/';

  /* بنود التنقّل الرئيسي — ثلاثة مقاصد تعلّمية فقط */
  var NAV = [
    { key: 'games', label: 'الألعاب', href: 'index.html#games' },
    { key: 'fields', label: 'المجالات', href: 'index.html#fields' },
    { key: 'learning', label: 'تقدّمي', href: 'my-learning.html' }
  ];

  var FOOTER_NAV = [
    { label: 'الألعاب', href: 'index.html#games' },
    { label: 'المجالات', href: 'index.html#fields' },
    { label: 'المسارات التعليمية', href: 'index.html#paths' },
    { label: 'تقدّمي', href: 'my-learning.html' },
    { label: 'عن المشروع', href: 'about.html' },
    { label: 'الخصوصية', href: 'privacy.html' },
    { label: 'شروط الاستخدام', href: 'terms.html' },
    { label: 'تواصل', href: 'contact.html' }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function icon(name) {
    return window.MPIcons ? window.MPIcons.svg(name) : '';
  }

  /* على الصفحة الرئيسية نصِل إلى الأقسام بمرساة محلية (انتقال داخل الصفحة)،
     ومن أي صفحة أخرى نعود إلى الصفحة الرئيسية ثم إلى المرساة. */
  function isHome() {
    var p = location.pathname.split('/').pop();
    return p === '' || p === 'index.html';
  }

  function navHref(item) {
    var hash = item.href.indexOf('#') >= 0 ? item.href.slice(item.href.indexOf('#')) : '';
    var base = item.href.split('#')[0];
    if (base === 'index.html' && hash && isHome()) return hash;
    return item.href;
  }

  function renderHeader(active) {
    var host = document.getElementById('mpHeader');
    if (!host) {
      host = document.createElement('header');
      host.id = 'mpHeader';
      document.body.insertBefore(host, document.body.firstChild);
    }
    host.className = 'mp-header';
    host.setAttribute('role', 'banner');

    host.innerHTML = `
      <div class="mp-header__bar">
        <a class="mp-brand" href="index.html" aria-label="MaktabaPlay — الصفحة الرئيسية">
          <span class="mp-brand__mark"><img src="${LOGO}" alt="" width="44" height="44" decoding="async"></span>
          <span class="mp-brand__text"><b>MaktabaPlay</b><small>العب • اتعلم • اتطور</small></span>
        </a>

        <nav class="mp-nav" id="mpNav" aria-label="التنقّل الرئيسي">
          ${NAV.map(function (item) {
            var on = item.key === active;
            return `<a href="${esc(navHref(item))}"${on ? ' class="is-active" aria-current="page"' : ''}>${esc(item.label)}</a>`;
          }).join('')}
        </nav>

        <div class="mp-header__actions">
          <div id="authLinks"></div>
          <button class="mp-icon-btn mp-menu-btn" id="mpMenuBtn" type="button" aria-label="فتح القائمة" aria-controls="mpNav" aria-expanded="false">${icon('menu')}</button>
        </div>
      </div>`;

    var menu = host.querySelector('#mpMenuBtn');
    var nav = host.querySelector('#mpNav');
    if (menu && nav) {
      var set = function (open) {
        nav.classList.toggle('is-open', open);
        menu.setAttribute('aria-expanded', open ? 'true' : 'false');
        menu.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
        menu.innerHTML = icon(open ? 'close' : 'menu');
      };
      menu.addEventListener('click', function () { set(!nav.classList.contains('is-open')); });
      nav.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
      window.addEventListener('resize', function () { if (window.innerWidth > 900) set(false); });
    }

    return host;
  }

  function renderFooter() {
    var host = document.querySelector('footer.mp-footer');
    if (!host) {
      /* لا نكرّر تذييلًا قائمًا: نتبنّاه بدل إضافة ثانٍ يصنع تذييلين في الصفحة */
      host = document.querySelector('footer');
      if (host) {
        host.classList.add('mp-footer');
      } else {
        host = document.createElement('footer');
        host.className = 'mp-footer';
        document.body.appendChild(host);
      }
    }

    var year = new Date().getFullYear();

    host.innerHTML = `
      <div class="mp-footer__inner">
        <div class="mp-footer__brand">
          <img src="${LOGO}" alt="" width="34" height="34" loading="lazy" decoding="async">
          <span class="mp-footer__brandtext">
            <b>MaktabaPlay</b>
            <small>العب • اتعلم • اتطور</small>
          </span>
        </div>

        <nav class="mp-footer__nav" aria-label="روابط التذييل">
          ${FOOTER_NAV.map(function (item) {
            return `<a href="${esc(item.href)}">${esc(item.label)}</a>`;
          }).join('')}
        </nav>

        <div class="mp-footer__meta">
          <p>مشروع مستقل من تطوير محمد طارق</p>
          <p class="mp-footer__copy">© ${year} MaktabaPlay · جميع الحقوق محفوظة ·
            <a href="${PORTFOLIO}" target="_blank" rel="noopener noreferrer">Portfolio</a>
          </p>
        </div>
      </div>`;
    return host;
  }

  function init(config) {
    var cfg = config || {};
    if (!document.body) return null;
    var header = renderHeader(cfg.active || '');
    renderFooter();
    document.body.classList.add('mp-has-page-shell');
    window.MPPageShell.current = cfg;
    return header;
  }

  window.MPPageShell = {
    init: init,
    renderHeader: renderHeader,
    renderFooter: renderFooter,
    NAV: NAV,
    FOOTER_NAV: FOOTER_NAV,
    PORTFOLIO_URL: PORTFOLIO
  };
})();
