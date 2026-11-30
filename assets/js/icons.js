(function () {
  'use strict';

  const names = new Set([
    'home', 'back', 'next', 'menu', 'close', 'play', 'pause', 'settings', 'help', 'info',
    'music', 'volume', 'volume-muted', 'book', 'open-book', 'catalog-record', 'classification',
    'shelf', 'tree', 'search', 'reference-desk', 'circulation', 'digital-library', 'manuscript',
    'thesaurus', 'archive', 'collection', 'library-building', 'staff', 'visitor', 'budget',
    'analytics', 'satisfaction', 'quality', 'calendar', 'map', 'acquisition', 'xp', 'level',
    'badge', 'streak', 'star', 'heart', 'timer', 'lock', 'trophy', 'success', 'error',
    'warning', 'check', 'alert', 'loading', 'dice',
    'star-filled', 'star-outline', 'fire', 'ladder', 'flag', 'gamepad', 'bulb', 'hourglass', 'smile', 'frown', 'angry', 'shield', 'gift', 'trash', 'edit', 'download', 'save', 'coin', 'crown', 'target', 'point', 'bell',
    'pin', 'logout'
  ]);
  const emojiAliases = new Map([
    ['📖', 'open-book'], ['📚', 'book'], ['🎮', 'gamepad'], ['🪜', 'ladder'],
    ['🔎', 'search'], ['🔍', 'search'], ['🧠', 'analytics'], ['🌳', 'tree'],
    ['📜', 'manuscript'], ['🏛️', 'library-building'], ['🏛', 'library-building'],
    ['💰', 'coin'], ['💵', 'coin'], ['👥', 'staff'], ['👤', 'visitor'],
    ['📦', 'acquisition'], ['📊', 'analytics'], ['📅', 'calendar'], ['🏆', 'trophy'],
    ['🎖️', 'badge'], ['💡', 'bulb'], ['✅', 'check'], ['⚠️', 'warning'],
    ['🚨', 'alert'], ['🔒', 'lock'], ['🗺️', 'map'], ['📈', 'analytics'],
    ['⏱️', 'timer'], ['⭐', 'star-filled'], ['❤️', 'heart'], ['🔁', 'circulation'],
    ['🔄', 'circulation'], ['💻', 'digital-library'], ['🖥️', 'digital-library'],
    ['🗄️', 'archive'], ['🗂️', 'catalog-record'], ['📤', 'circulation'],
    ['📥', 'circulation'], ['⚡', 'xp'], ['🤫', 'info'], ['🪪', 'catalog-record'],
    ['🚪', 'library-building'], ['🎓', 'level'], ['🛡️', 'shield'], ['📰', 'book'],
    ['🕯️', 'info'], ['🏗️', 'library-building'], ['😊', 'smile'],
    ['😍', 'satisfaction'], ['🎯', 'target'], ['📋', 'catalog-record'],
    ['🏅', 'badge'], ['🗃️', 'archive'], ['🧭', 'map'], ['⏸', 'pause'],
    ['✕', 'close'], ['✖', 'close'], ['❌', 'error'], ['✓', 'check'],
    ['⬇️', 'download'], ['⬆️', 'next'],
    ['⏰', 'timer'], ['⏳', 'hourglass'], ['🕐', 'timer'], ['☁️', 'digital-library'],
    ['✨', 'quality'], ['🌟', 'star-filled'], ['🎁', 'gift'], ['🎉', 'trophy'],
    ['🎊', 'trophy'], ['🏢', 'library-building'], ['👣', 'visitor'], ['👨', 'visitor'],
    ['👩', 'visitor'], ['👨‍🎓', 'visitor'], ['👩‍🎓', 'visitor'], ['🧑', 'visitor'],
    ['🧑‍🎓', 'visitor'], ['🧑‍💼', 'staff'], ['🧙', 'staff'], ['🧝', 'staff'],
    ['🧝‍♀️', 'staff'], ['💔', 'heart'], ['💧', 'warning'], ['💸', 'budget'],
    ['💼', 'acquisition'], ['📂', 'archive'], ['📉', 'analytics'], ['📔', 'open-book'],
    ['🕹️', 'play'], ['🖨️', 'digital-library'], ['🗓️', 'calendar'], ['🪴', 'quality'],
    ['😐', 'smile'], ['😕', 'frown'], ['😞', 'frown'],
    ['😟', 'frown'], ['😡', 'angry'], ['😤', 'angry'], ['🚀', 'xp'],
    ['🚫', 'lock'], ['🆓', 'success'], ['⌨️', 'settings'], ['🌡️', 'analytics'],
    ['👮', 'staff'], ['📍', 'map'], ['📐', 'analytics'], ['👏', 'success'],
    ['😠', 'angry'], ['ℹ️', 'info'], ['▶', 'play'], ['☁', 'digital-library'],
    ['🔗', 'thesaurus'],
    ['🟫', 'archive'], ['🆕', 'success']
  , ['☆', 'star-outline'], ['🔥', 'fire'], ['🏁', 'flag'], ['⌛', 'hourglass'], ['🗑️', 'trash'], ['✏️', 'edit'], ['💾', 'save'], ['👑', 'crown'], ['👈', 'point'], ['🔔', 'bell'], ['🧩', 'collection'], ['📕', 'book'], ['🌿', 'tree'], ['🥇', 'trophy'], ['🎨', 'quality'], ['📝', 'edit'], ['📢', 'alert'], ['📧', 'mail'], ['📞', 'phone']]);
  const root = location.pathname.includes('/games/') ? '../../' : '';

  /* اسم الرمز ← الإيموجي الأصلي قبل استبداله، ليعمل وضع Emoji المركزي */
  const emojiFor = new Map();
  emojiAliases.forEach((name, emoji) => { if (!emojiFor.has(name)) emojiFor.set(name, emoji); });

  let mode = 'svg';

  function svg(name, options) {
    if (!names.has(name)) throw new Error(`Unknown MaktabaPlay icon: ${name}`);
    const opts = options || {};
    const cls = opts.className ? ` class="${escapeAttribute(opts.className)}"` : ' class="mp-icon"';
    if (mode === 'emoji') {
      const char = emojiFor.get(name) || '';
      const spanCls = opts.className ? cls : ' class="mp-emoji"';
      return `<span${spanCls} aria-hidden="true">${char}</span>`;
    }
    const label = opts.label ? ` role="img" aria-label="${escapeAttribute(opts.label)}"` : ' aria-hidden="true"';
    return `<svg${cls}${label} focusable="false" width="1em" height="1em" viewBox="0 0 24 24"><use href="${root}assets/icons/sprite.svg#${name}"></use></svg>`;
  }

  /* تبديل مركزي: 'svg' أو 'emoji' — يعيد تركيب الأيقونات المركّبة عبر data-mp-icon */
  function setMode(next) {
    mode = next === 'emoji' ? 'emoji' : 'svg';
    mount();
    return mode;
  }

  function escapeAttribute(value) {
    return String(value).replace(/[&<>"]/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
    })[char]);
  }

  function mount(container) {
    const scope = container || document;
    scope.querySelectorAll('[data-mp-icon]').forEach(node => {
      const name = node.getAttribute('data-mp-icon');
      const label = node.getAttribute('aria-label');
      node.innerHTML = svg(name, { label });
    });
  }

  /* Emoji فقط — لا تحوّل أي كلمة عادية إلى أيقونة */
  function fromEmoji(value, className) {
    const name = emojiAliases.get(String(value == null ? '' : value).trim());
    return name ? svg(name, { className }) : String(value);
  }

  /* لبيانات الألعاب التي تحمل اسم الرمز أو Emoji، وإلا يبقى النص */
  function resolve(value, className) {
    const key = String(value == null ? '' : value).trim();
    if (names.has(key)) return svg(key, { className });
    return fromEmoji(key, className);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mount(), { once: true });
  } else {
    mount();
  }

  window.MPIcons = Object.freeze({
    svg, mount, fromEmoji, resolve, setMode,
    get mode() { return mode; },
    names: Object.freeze([...names])
  });
})();
