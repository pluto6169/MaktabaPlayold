/* ============================================================
   MaktabaPlay — Page Shell
   غلاف واحد لصفحات المحتوى الست (الرئيسية، من نحن، تواصل، شركاء،
   الملف الشخصي، وصّل المفاهيم): هيدر mp-header + تذييل موحّد.

   يعيد استخدام مكوّن mp-header وأنماطه في assets/css/game-header.css
   وتوكنز assets/css/brand-tokens.css، ولا يعرّف هوية بصرية جديدة.
   لا يلمس محرّكات الألعاب ولا محتوى الصفحات.

   الاستخدام: MPPageShell.init({ active: 'about' })
   القيم المتاحة لـ active: home | games | learning | about | contact | partners
   ============================================================ */
(function () {
  'use strict';

  var LOGO = 'pics/Brand Identity/maktabaplay_logo.png';

  /* بنود التنقّل: كل صفحة من الصفحات الست تعرض هذه البنود نفسها */
  var NAV = [
    { key: 'home', label: 'الرئيسية', href: 'index.html' },
    { key: 'games', label: 'الألعاب', href: 'index.html#games' },
    { key: 'fields', label: 'المجالات', href: 'index.html#fields' },
    { key: 'paths', label: 'المسارات', href: 'index.html#paths' },
    { key: 'learning', label: 'تقدّمي', href: 'my-learning.html' }
  ];

  var FOOTER_NAV = [
    { label: 'الألعاب', href: 'index.html#games' },
    { label: 'المجالات', href: 'index.html#fields' },
    { label: 'المسارات', href: 'index.html#paths' },
    { label: 'تقدّمي', href: 'my-learning.html' },
    { label: 'من نحن', href: 'about.html' },
    { label: 'تواصل', href: 'contact.html' },
    { label: 'شراكات', href: 'partners.html' }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function icon(name) {
    return window.MPIcons ? window.MPIcons.svg(name) : '';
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
            return `<a href="${esc(item.href)}"${item.key === active ? ' class="is-active" aria-current="page"' : ''}>${esc(item.label)}</a>`;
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
      host = document.createElement('footer');
      host.className = 'mp-footer';
      document.body.appendChild(host);
    }
    host.innerHTML = `
      <div class="mp-footer__inner">
        <div class="mp-footer__brand">
          <img src="${LOGO}" alt="" width="34" height="34" loading="lazy" decoding="async">
          <span><b>MaktabaPlay</b> · © 2026 – مشروع فردي بالكامل بواسطة محمد طارق عبدالمنعم</span>
        </div>
        <nav class="mp-footer__nav" aria-label="روابط التذييل">
          ${FOOTER_NAV.map(function (item) {
            return `<a href="${esc(item.href)}">${esc(item.label)}</a>`;
          }).join('')}
        </nav>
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

  window.MPPageShell = { init: init, renderHeader: renderHeader, renderFooter: renderFooter };
})();
