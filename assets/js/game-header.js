/* ============================================================
   MaktabaPlay — Game Header
   يبني هيدرًا واحدًا لكل الألعاب: الشعار، المسار، التنقّل، عنوان
   اللعبة وأيقونتها، شارة المستوى، وزر الرجوع.
   الاستخدام: MPHeader.render({ title, icon, tagline, level, field })
   ============================================================ */
(function () {
  'use strict';

  /* شعار الماركة الأصلي (pics/Brand Identity) — صورة كاملة بلا إعادة رسم */
  function logoSrc() {
    const root = location.pathname.includes('/games/') ? '../../' : '';
    return root + 'pics/Brand Identity/maktabaplay_logo.png';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function icon(name, className) {
    return window.MPIcons ? window.MPIcons.svg(name, { className: className || 'mp-icon' }) : '';
  }

  function render(config) {
    const cfg = config || {};
    const root = location.pathname.includes('/games/') ? '../../' : '';
    const home = `${root}index.html`;
    const learning = `${root}my-learning.html`;
    let host = document.getElementById('mpHeader');
    if (!host) {
      host = document.createElement('header');
      host.id = 'mpHeader';
      document.body.insertBefore(host, document.body.firstChild);
    }
    host.className = 'mp-header';
    host.setAttribute('role', 'banner');

    const title = esc(cfg.title || 'لعبة مكتبية');
    const tagline = esc(cfg.tagline || '');
    const levelText = esc(cfg.levelLabel || 'مستوى مبتدئ');
    const level = cfg.level || 1;
    const active = cfg.active || 'games';

    host.innerHTML = `
      <div class="mp-header__bar">
        <a class="mp-brand" href="${home}" aria-label="MaktabaPlay — الصفحة الرئيسية">
          <span class="mp-brand__mark"><img src="${logoSrc()}" alt="" width="44" height="44" decoding="async"></span>
          <span class="mp-brand__text"><b>MaktabaPlay</b><small>العب • اتعلم • اتطور</small></span>
        </a>

        <div class="mp-crumbs" aria-label="مسار التنقّل">
          <a href="${home}">مكتبة الألعاب</a>
          <span>›</span>
          <strong>${title}</strong>
        </div>

        <nav class="mp-nav" id="mpNav" aria-label="التنقّل الرئيسي">
          <a href="${home}#games" class="${active === 'games' ? 'is-active' : ''}"${active === 'games' ? ' aria-current="page"' : ''}>الألعاب</a>
          <a href="${home}#fields" class="${active === 'fields' ? 'is-active' : ''}"${active === 'fields' ? ' aria-current="page"' : ''}>المجالات</a>
          <a href="${learning}" class="${active === 'achievements' ? 'is-active' : ''}"${active === 'achievements' ? ' aria-current="page"' : ''}>تقدّمي</a>
        </nav>

        <div class="mp-header__actions">
          <div id="authLinks"></div>
          <button class="mp-icon-btn mp-menu-btn" id="mpMenuBtn" aria-label="فتح القائمة" aria-controls="mpNav" aria-expanded="false">${icon('menu')}</button>
          <a class="mp-back" href="${home}" title="العودة إلى مكتبة الألعاب">
            ${icon('back')}<b>رجوع</b>
          </a>
        </div>
      </div>

      <div class="mp-game-strip">
        <div class="mp-game-strip__icon" aria-hidden="true">${cfg.art ? `<img src="${esc(cfg.art)}" alt="" loading="lazy" decoding="async">` : icon('library-building')}</div>
        <div class="mp-game-strip__text">
          <div class="mp-game-strip__title">${title}
            <span class="mp-badge-level" data-level="${level}" id="mpLevelBadge">${levelText}</span>
          </div>
          ${tagline ? `<div class="mp-game-strip__tagline">${tagline}</div>` : ''}
        </div>
        <div class="mp-game-strip__spacer"></div>
        <div class="mp-game-strip__meta">
          ${cfg.field ? `<span class="mp-chip mp-chip--violet">${icon('catalog-record')} ${esc(cfg.field)}</span>` : ''}
          <a class="mp-chip mp-chip--gold mp-xp-chip" id="mpXpChip" href="${learning}" hidden title="نقاط الخبرة على المنصة — تعلّمي">
            ${icon('xp')} <b id="mpXpValue">0</b> XP · <span id="mpXpLevel">مستكشف مبتدئ</span>
          </a>
          <span class="mp-chip mp-chip--cyan" id="mpBestChip" hidden>${icon('trophy')} أفضل نتيجة: <b id="mpBestValue">0</b></span>
        </div>
      </div>`;

    const menu = host.querySelector('#mpMenuBtn');
    const nav = host.querySelector('#mpNav');
    if (menu && nav) {
      const setMenu = (open) => {
        nav.classList.toggle('is-open', open);
        menu.setAttribute('aria-expanded', open ? 'true' : 'false');
        menu.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
        menu.innerHTML = icon(open ? 'close' : 'menu');
      };
      menu.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
      nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
      window.addEventListener('resize', () => { if (window.innerWidth > 900) setMenu(false); });
    }

    document.body.classList.add('mp-has-header');
    window.MPHeader.current = cfg;
    if (window.MPProgress) { try { setXP(window.MPProgress.summary().level); } catch (e) { } }
    return host;
  }

  function setLevel(label, level) {
    const badge = document.getElementById('mpLevelBadge');
    if (!badge) return;
    badge.textContent = label || 'مستوى مبتدئ';
    badge.setAttribute('data-level', String(level || 1));
  }

  function setBest(value) {
    const chip = document.getElementById('mpBestChip');
    const val = document.getElementById('mpBestValue');
    if (!chip || !val) return;
    if (!value) { chip.hidden = true; return; }
    val.textContent = Number(value).toLocaleString('ar-EG');
    chip.hidden = false;
  }

  function setXP(level) {
    const chip = document.getElementById('mpXpChip');
    const value = document.getElementById('mpXpValue');
    const name = document.getElementById('mpXpLevel');
    if (!chip || !value || !level) return;
    if (!level.xp) { chip.hidden = true; return; }
    value.textContent = Number(level.xp).toLocaleString('ar-EG');
    if (name) name.textContent = level.name + ' · م' + Number(level.level).toLocaleString('ar-EG');
    chip.hidden = false;
  }

  window.MPHeader = { render, setLevel, setBest, setXP };
})();
