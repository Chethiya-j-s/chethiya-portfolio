let loadedItems = [];
let currentPostId = null;
let currentProfile = {};
let activeContainerId = 'highlights-grid';
let activeCategoryFilter = 'all';
let activeLimit = 6;
let activeItemDateMode = 'exact';
const registeredGrids = new Map();
const uploadingAvatarSlots = new Set();

let lightboxImages = [];
let lightboxIndex = 0;
let lightboxTouchStartX = 0;

const ARROW_UP_RIGHT_SVG = `<svg class="inline-block w-[0.95em] h-[0.95em] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`;

const THEME_STORAGE_KEY = 'cjs_theme';

function applySiteTheme(theme, animate = false) {
  const root = document.documentElement;
  const isLight = theme === 'light';
  if (animate) {
    root.classList.add('theme-transition');
    clearTimeout(root._themeTimer);
    root._themeTimer = setTimeout(() => root.classList.remove('theme-transition'), 320);
  }
  root.classList.toggle('light', isLight);
  root.classList.toggle('dark', !isLight);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isLight ? 'light' : 'dark');
  } catch {}
}

function toggleSiteTheme() {
  const next = document.documentElement.classList.contains('light') ? 'dark' : 'light';
  applySiteTheme(next, true);
}

const DEFAULT_HERO_AVATAR = 'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png';
const HERO_HUD_STORAGE_KEY = 'cjs_hero_hud_v1';
const PROFILE_CACHE_KEY = 'cjs_profile_swr_v1';
const ITEMS_CACHE_KEY = 'cjs_items_swr_v1';
const ITEMS_MEM_TTL_MS = 30000;
let itemsMemoryCache = null;
const itemsFetchInflight = new Map();
let lastAppliedProfileJson = '';
let profileAppliedOnce = false;

function readSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionCache(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function clearItemsCache() {
  itemsMemoryCache = null;
  itemsFetchInflight.clear();
  try {
    sessionStorage.removeItem(ITEMS_CACHE_KEY);
  } catch {}
}

async function fetchItemsCached(fetchLimit, forceRefresh = false) {
  if (!forceRefresh && itemsMemoryCache && itemsMemoryCache.limit >= fetchLimit && (Date.now() - itemsMemoryCache.ts) < ITEMS_MEM_TTL_MS) {
    return itemsMemoryCache.items;
  }

  if (!forceRefresh) {
    for (const [inflightLimit, promise] of itemsFetchInflight.entries()) {
      if (inflightLimit >= fetchLimit) return promise;
    }
  }

  const token = getAdminToken();
  const requestLimit = forceRefresh ? fetchLimit : Math.max(fetchLimit, 150);
  const reqPromise = fetch(`/api/items?limit=${requestLimit}`, {
    ...(forceRefresh ? { cache: 'no-store' } : {}),
    ...(token ? { headers: { 'Authorization': `Bearer ${token}` } } : {})
  })
    .then(async (res) => {
      if (!res.ok) throw new Error('API error');
      const data = await res.json();
      const list = Array.isArray(data.items) ? data.items : [];
      itemsMemoryCache = { limit: requestLimit, ts: Date.now(), items: list };
      writeSessionCache(ITEMS_CACHE_KEY, { limit: requestLimit, ts: Date.now(), items: list });
      return list;
    })
    .finally(() => {
      itemsFetchInflight.delete(requestLimit);
    });

  itemsFetchInflight.set(requestLimit, reqPromise);
  return reqPromise;
}
const PREFERS_REDUCED_MOTION = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULT_HERO_HUD = {
  greeting: "Hi, I'm",
  cvLabel: '↓ CV',
  whatDo: [
    'Embedded Systems & IoT',
    'Volleyball Spiker',
    'Music & Live Audio'
  ]
};

const AVATAR_META = {
  v2_hero: {
    label: 'Hero Portrait (v2)',
    sub: 'Main landing visual',
    theme: 'rose',
    number: '00',
    defaultUrl: DEFAULT_HERO_AVATAR,
    hint: 'Transparent cutout PNG or looping MP4/WebM',
    allowDelete: false
  },
  v2_academics: {
    label: 'Academics Avatar (v2)',
    sub: 'Engineering & Projects',
    theme: 'rose',
    number: '01',
    defaultUrl: '',
    hint: 'Degree coat, blazer, or tech visual',
    allowDelete: true
  },
  v2_sports: {
    label: 'Sports Avatar (v2)',
    sub: 'Volleyball & Athletics',
    theme: 'cyan',
    number: '02',
    defaultUrl: '',
    hint: 'Jersey portrait or volleyball loop',
    allowDelete: true
  },
  v2_creative: {
    label: 'Creative Avatar (v2)',
    sub: 'Singing, Music & Stage',
    theme: 'amber',
    number: '03',
    defaultUrl: '',
    hint: 'Vocal, acoustic, or stage visual',
    allowDelete: true
  },
  v2_community: {
    label: 'Community Avatar (v2)',
    sub: 'Volunteering & Contributions',
    theme: 'emerald',
    number: '04',
    defaultUrl: '',
    hint: 'Outreach, event, or team visual',
    allowDelete: true
  }
};

const defaultPerspectives = [
  {
    badge: '01 • Engineering & Tech',
    title: 'Academics & Projects',
    desc: 'Embedded hardware, smart energy builds & UoM ENTC.',
    link: '#section-academics',
    color: 'rose'
  },
  {
    badge: '02 • Athletics',
    title: 'Sports & Volleyball',
    desc: 'Indoor & beach volleyball court highlights.',
    link: '#section-sports',
    color: 'cyan'
  },
  {
    badge: '03 • Music & Stage',
    title: 'Music, Singing & Stage',
    desc: 'Vocals, acoustic covers, live audio & stage drama.',
    link: '#section-creative',
    color: 'amber'
  },
  {
    badge: '04 • Service & Impact',
    title: 'Community & Volunteering',
    desc: 'Volunteering, outreach, leadership & contributions.',
    link: '#section-community',
    color: 'emerald'
  }
];

const colorStyles = {
  blue:    { badge: 'text-sky-300',     dot: 'bg-sky-400',     themeClass: 'theme-cyan',    pill: 'bg-sky-500/15 text-sky-300 border-sky-400/25',       text: 'text-sky-300',     hoverText: 'group-hover:text-sky-300',     btn: 'bg-sky-500 hover:bg-sky-400 text-slate-950' },
  cyan:    { badge: 'text-cyan-300',    dot: 'bg-cyan-400',    themeClass: 'theme-cyan',    pill: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25',    text: 'text-cyan-300',    hoverText: 'group-hover:text-cyan-300',    btn: 'bg-cyan-400 hover:bg-cyan-300 text-slate-950' },
  amber:   { badge: 'text-amber-300',   dot: 'bg-amber-400',   themeClass: 'theme-amber',   pill: 'bg-amber-500/15 text-amber-300 border-amber-400/25', text: 'text-amber-300',   hoverText: 'group-hover:text-amber-300',   btn: 'bg-amber-400 hover:bg-amber-300 text-slate-950' },
  purple:  { badge: 'text-purple-300',  dot: 'bg-purple-400',  themeClass: 'theme-rose',    pill: 'bg-purple-500/15 text-purple-300 border-purple-400/25', text: 'text-purple-300', hoverText: 'group-hover:text-purple-300', btn: 'bg-purple-600 hover:bg-purple-500 text-white' },
  emerald: { badge: 'text-emerald-300', dot: 'bg-emerald-400', themeClass: 'theme-emerald', pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25', text: 'text-emerald-300', hoverText: 'group-hover:text-emerald-300', btn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950' },
  rose:    { badge: 'text-rose-300',    dot: 'bg-rose-500',    themeClass: 'theme-rose',    pill: 'bg-rose-500/15 text-rose-300 border-rose-400/25',    text: 'text-rose-300',    hoverText: 'group-hover:text-rose-300',    btn: 'bg-rose-600 hover:bg-rose-500 text-white' }
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeUrl(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  return /^(https?:\/\/|mailto:|#|[a-z0-9._/-]+\.html(?:[?#].*)?$)/i.test(trimmed);
}

const OBJECT_POSITION_OPTIONS = [
  { value: 'center center', label: 'Center' },
  { value: 'center top', label: 'Top (Faces)' },
  { value: 'center 25%', label: 'Upper Mid' },
  { value: 'center 75%', label: 'Lower Mid' },
  { value: 'center bottom', label: 'Bottom' },
  { value: 'left center', label: 'Left' },
  { value: 'right center', label: 'Right' }
];

function isSafeObjectPosition(pos = '') {
  const val = String(pos || '').trim().toLowerCase();
  const allowed = new Set(OBJECT_POSITION_OPTIONS.map(o => o.value));
  return allowed.has(val) ? val : 'center center';
}

function parsePhotoPositions(raw, count = 0) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw.map(isSafeObjectPosition);
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed.map(isSafeObjectPosition);
      } catch {}
    } else if (trimmed) {
      list = [isSafeObjectPosition(trimmed)];
    }
  }
  if (count <= 0) return list.length ? list : ['center center'];
  return Array.from({ length: count }, (_, idx) => list[idx] || 'center center');
}

function serializeCoverPositions(positions = []) {
  const normalized = positions.map(isSafeObjectPosition);
  if (normalized.length === 0) return 'center center';
  const hasGalleryOverride = normalized.slice(1).some(p => p !== 'center center');
  if (!hasGalleryOverride) return normalized[0] || 'center center';
  while (normalized.length > 1 && normalized[normalized.length - 1] === 'center center') {
    normalized.pop();
  }
  return JSON.stringify(normalized);
}

function isVideoUrl(url = '') {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  return /\/video\/upload\//i.test(trimmed) || /\.(mp4|webm)(?:[?#].*)?$/i.test(trimmed);
}

function getOptimizedImageUrl(url = '', width = 800) {
  const safe = String(url || '').trim();
  if (!safe || !safe.includes('res.cloudinary.com') || !safe.includes('/image/upload/')) {
    return safe;
  }
  if (/\/image\/upload\/[^/]*(?:w_|q_auto|f_auto)/.test(safe)) {
    return safe;
  }
  return safe.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`);
}

function getHeroAvatarEl() {
  return document.getElementById('hero-portrait') || document.getElementById('hero-avatar');
}

function getCategoryAccent(category = '', fallbackAccent = '') {
  if (fallbackAccent && colorStyles[fallbackAccent]) return fallbackAccent;
  const key = String(category || '').toLowerCase();
  if (key.includes('sport')) return 'cyan';
  if (key.includes('creative')) return 'amber';
  if (key.includes('community') || key.includes('volunteer') || key.includes('contribution')) return 'emerald';
  if (key.includes('blog')) return 'purple';
  return 'rose';
}

function getDefaultLinkLabel(category = '') {
  const key = String(category || '').toLowerCase();
  if (key.includes('sport')) return 'View Highlight';
  if (key.includes('creative')) return 'View Link';
  if (key.includes('community') || key.includes('volunteer') || key.includes('contribution')) return 'View Contribution';
  return 'View Project / Certificate';
}

// --- Multi-Link Helpers ---
function parseItemLinks(item) {
  const raw = item?.links_json ?? item?.links ?? '';
  if (Array.isArray(raw)) {
    return raw
      .map(l => ({ label: String(l?.label || '').trim(), url: String(l?.url || '').trim() }))
      .filter(l => l.url);
  }
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return arr
          .map(l => ({ label: String(l?.label || '').trim(), url: String(l?.url || '').trim() }))
          .filter(l => l.url);
      }
    } catch {}
  }
  if (item?.link) {
    return [{ label: String(item.link_label || '').trim(), url: String(item.link).trim() }];
  }
  return [];
}

function renderItemLinksEditorList(linksList = []) {
  const container = document.getElementById('item-links-editor-list');
  if (!container) return;
  const rows = linksList.length ? linksList : [{ label: '', url: '' }];
  container.innerHTML = rows.map(l => `
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 item-link-row">
      <input type="text" placeholder="Button text (optional)" value="${escapeHtml(l.label || '')}" class="il-label sm:col-span-4 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" />
      <input type="url" placeholder="https://..." value="${escapeHtml(l.url || '')}" class="il-url sm:col-span-7 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" />
      <button type="button" onclick="removeItemLinkField(this)" class="sm:col-span-1 px-2.5 py-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs">✕</button>
    </div>
  `).join('');
}

function addItemLinkField() {
  const current = collectItemLinksFromEditor(false);
  current.push({ label: '', url: '' });
  renderItemLinksEditorList(current);
}

function removeItemLinkField(btn) {
  const rows = document.querySelectorAll('.item-link-row');
  if (rows.length <= 1) {
    rows[0].querySelector('.il-label').value = '';
    rows[0].querySelector('.il-url').value = '';
    return;
  }
  btn.closest('.item-link-row')?.remove();
}

function collectItemLinksFromEditor(onlyValid = true) {
  return Array.from(document.querySelectorAll('.item-link-row'))
    .map(row => ({
      label: (row.querySelector('.il-label')?.value || '').trim(),
      url: (row.querySelector('.il-url')?.value || '').trim()
    }))
    .filter(l => (onlyValid ? isSafeUrl(l.url) : (l.label || l.url)));
}

// --- Date Picker, Formatting & Sorting Helpers ---
function detectDateModeFromValue(val = '') {
  const raw = String(val || '').trim();
  if (/^\d{4}$/.test(raw)) return 'year';
  if (/^\d{4}-\d{2}$/.test(raw)) return 'month';
  if (/^\d{4}-\d{2}-01$/.test(raw)) return 'month';
  return 'exact';
}

function getActiveDateBtnClasses() {
  if (document.body.classList.contains('theme-cyan')) {
    return 'py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold transition';
  }
  if (document.body.classList.contains('theme-amber')) {
    return 'py-1.5 rounded-lg bg-amber-400 text-slate-950 font-semibold transition';
  }
  if (document.body.classList.contains('theme-emerald')) {
    return 'py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold transition';
  }
  return 'py-1.5 rounded-lg bg-rose-600 text-white font-semibold transition';
}

function setItemDateMode(mode, presetValue = '') {
  activeItemDateMode = ['exact', 'month', 'year'].includes(mode) ? mode : 'exact';

  const exactEl = document.getElementById('item-date-exact');
  const monthEl = document.getElementById('item-date-month');
  const yearEl = document.getElementById('item-date-year');
  const hiddenEl = document.getElementById('item-date');

  const modes = {
    exact: document.getElementById('date-mode-exact'),
    month: document.getElementById('date-mode-month'),
    year: document.getElementById('date-mode-year')
  };

  const activeClasses = getActiveDateBtnClasses();
  Object.entries(modes).forEach(([key, btn]) => {
    if (!btn) return;
    const active = key === activeItemDateMode;
    btn.className = active
      ? activeClasses
      : 'py-1.5 rounded-lg text-slate-300 hover:text-white transition';
  });

  exactEl?.classList.toggle('hidden', activeItemDateMode !== 'exact');
  monthEl?.classList.toggle('hidden', activeItemDateMode !== 'month');
  yearEl?.classList.toggle('hidden', activeItemDateMode !== 'year');

  const raw = String(presetValue || hiddenEl?.value || '').trim();
  if (activeItemDateMode === 'exact' && exactEl) {
    exactEl.value = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
  } else if (activeItemDateMode === 'month' && monthEl) {
    const m = raw.match(/^(\d{4}-\d{2})/);
    monthEl.value = m ? m[1] : '';
  } else if (activeItemDateMode === 'year' && yearEl) {
    const y = raw.match(/^(\d{4})/);
    yearEl.value = y ? y[1] : '';
  }

  syncItemDateFromPicker();
}

function syncItemDateFromPicker() {
  const exactEl = document.getElementById('item-date-exact');
  const monthEl = document.getElementById('item-date-month');
  const yearEl = document.getElementById('item-date-year');
  const hiddenEl = document.getElementById('item-date');
  if (!hiddenEl) return;

  if (activeItemDateMode === 'exact') {
    hiddenEl.value = (exactEl?.value || '').trim();
  } else if (activeItemDateMode === 'month') {
    const ym = (monthEl?.value || '').trim();
    hiddenEl.value = ym ? `${ym}-01` : '';
  } else {
    const yr = (yearEl?.value || '').trim();
    hiddenEl.value = /^\d{4}$/.test(yr) ? `${yr}-01-01` : '';
  }
}

function formatEntryDateLabel(dateStr = '') {
  const raw = String(dateStr || '').trim();
  if (!raw) return '';
  if (/^\d{4}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-01$/.test(raw)) {
    const [y, m] = raw.split('-');
    const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00Z`);
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  return raw;
}

const MONTH_INDEX = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

function parseSingleEntryDate(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/(\d+)(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;

  if (/^\d{4}$/.test(cleaned)) {
    return Date.UTC(Number(cleaned), 0, 1);
  }

  let m = cleaned.match(/^(\d{4})[/-](\d{1,2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month >= 1 && month <= 12) return Date.UTC(year, month - 1, 1);
  }

  m = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Date.UTC(year, month - 1, day);
    }
  }

  m = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = Number(m[3]);
    const [day, month] = b > 12 && a <= 12 ? [b, a] : [a, b];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Date.UTC(year, month - 1, day);
    }
  }

  m = cleaned.match(/^([a-zA-Z]+)\.?\s+(\d{4})$/);
  if (m && MONTH_INDEX[m[1].toLowerCase()] !== undefined) {
    return Date.UTC(Number(m[2]), MONTH_INDEX[m[1].toLowerCase()], 1);
  }

  m = cleaned.match(/^(\d{1,2})\s+([a-zA-Z]+)\.?\s+(\d{4})$/);
  if (m && MONTH_INDEX[m[2].toLowerCase()] !== undefined) {
    const day = Number(m[1]);
    if (day >= 1 && day <= 31) {
      return Date.UTC(Number(m[3]), MONTH_INDEX[m[2].toLowerCase()], day);
    }
  }

  m = cleaned.match(/^([a-zA-Z]+)\.?\s+(\d{1,2})\s+(\d{4})$/);
  if (m && MONTH_INDEX[m[1].toLowerCase()] !== undefined) {
    const day = Number(m[2]);
    if (day >= 1 && day <= 31) {
      return Date.UTC(Number(m[3]), MONTH_INDEX[m[1].toLowerCase()], day);
    }
  }

  const nativeTs = Date.parse(cleaned);
  if (!Number.isNaN(nativeTs)) return nativeTs;

  return null;
}

function parseEntryDateValue(dateStr = '') {
  const raw = String(dateStr || '').trim();
  if (!raw) return null;

  const single = parseSingleEntryDate(raw);
  if (single !== null) return single;

  const rangeParts = raw.split(/\s*(?:[–—]|(?:\s-\s)|\bto\b)\s*/i).filter(Boolean);
  if (rangeParts.length > 1) {
    const endTs = parseSingleEntryDate(rangeParts[rangeParts.length - 1]);
    if (endTs !== null) return endTs;
  }

  const yearMatches = raw.match(/\b(19|20)\d{2}\b/g);
  if (yearMatches && yearMatches.length > 0) {
    return Date.UTC(Number(yearMatches[yearMatches.length - 1]), 0, 1);
  }

  return null;
}

function parseCreatedAtValue(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const raw = String(val ?? '').trim();
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? 0 : ts;
}

function sortItemsByEntryDate(items = [], direction = 'desc') {
  const dir = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const ta = parseEntryDateValue(a.date);
    const tb = parseEntryDateValue(b.date);

    if (ta !== null && tb !== null && ta !== tb) {
      return (ta - tb) * dir;
    }
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;

    const ca = parseCreatedAtValue(a.created_at);
    const cb = parseCreatedAtValue(b.created_at);
    if (ca !== cb) return (ca - cb) * dir;

    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

function getAdminToken() {
  return localStorage.getItem('cs_admin_token');
}

function checkAdminState() {
  const token = getAdminToken();
  const toolbar = document.getElementById('admin-toolbar');
  if (token) {
    document.body.classList.add('admin-active');
    if (toolbar) toolbar.classList.remove('hidden');
  } else {
    document.body.classList.remove('admin-active');
    if (toolbar) toolbar.classList.add('hidden');
  }
}

function openAdminLogin() {
  const modal = document.getElementById('admin-login-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('admin-password-input')?.focus();
}

function closeAdminLogin() {
  const modal = document.getElementById('admin-login-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  if (window.location.search.includes('admin')) {
    history.replaceState({}, '', window.location.pathname);
  }
}

async function submitAdminLogin(e) {
  e.preventDefault();
  const password = document.getElementById('admin-password-input').value;
  const errEl = document.getElementById('admin-login-error');
  errEl.classList.add('hidden');

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invalid password');

    localStorage.setItem('cs_admin_token', data.token);
    closeAdminLogin();
    checkAdminState();
    clearItemsCache();
    renderAllAvatarSlots();
    await reloadAllGrids(true);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

function adminLogout() {
  localStorage.removeItem('cs_admin_token');
  checkAdminState();
  clearItemsCache();
  renderAllAvatarSlots();
  reloadAllGrids(true);
}

window.addEventListener('keydown', (e) => {
  const lbOverlay = document.getElementById('portfolio-lightbox');
  if (lbOverlay && !lbOverlay.classList.contains('hidden')) {
    if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
    return;
  }

  if (e.ctrlKey && e.shiftKey && (e.key === 'L' || e.key === 'l')) {
    e.preventDefault();
    openAdminLogin();
  }
});

function getBentoData() {
  let boxes = defaultPerspectives;
  let stats = [
    { val: currentProfile.stat1_val || '4.00', lbl: currentProfile.stat1_lbl || 'Sem 1 GPA' },
    { val: currentProfile.stat2_val || 'ENTC', lbl: currentProfile.stat2_lbl || "UoM '25" },
    { val: currentProfile.stat3_val || '24',   lbl: currentProfile.stat3_lbl || 'A/L Island Rank' }
  ];
  let links = [
    { label: 'GitHub', url: currentProfile.github || 'https://github.com/Chethiya-j-s' },
    { label: 'LinkedIn', url: currentProfile.linkedin || 'https://linkedin.com' }
  ];
  let parsedV2Avatars = {};
  let parsedHeroHud = {};

  if (currentProfile && currentProfile.perspectives) {
    try {
      const parsed = JSON.parse(currentProfile.perspectives);
      if (Array.isArray(parsed) && parsed.length > 0) {
        boxes = parsed;
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.boxes) && parsed.boxes.length > 0) boxes = parsed.boxes;
        if (Array.isArray(parsed.stats) && parsed.stats.length > 0) stats = parsed.stats;
        if (Array.isArray(parsed.links)) links = parsed.links;
        if (parsed.v2_avatars && typeof parsed.v2_avatars === 'object') {
          parsedV2Avatars = parsed.v2_avatars;
        }
        if (parsed.hero_hud && typeof parsed.hero_hud === 'object') {
          parsedHeroHud = parsed.hero_hud;
        }
      }
    } catch {}
  }

  let cachedHud = {};
  try {
    cachedHud = JSON.parse(localStorage.getItem(HERO_HUD_STORAGE_KEY) || '{}');
  } catch {}

  const rawWhatDo = parsedHeroHud.whatDo ?? cachedHud.whatDo ?? DEFAULT_HERO_HUD.whatDo;
  const whatDo = Array.isArray(rawWhatDo)
    ? rawWhatDo.map(item => String(item).replace(/^[•\-]\s*/, '').trim()).filter(Boolean)
    : String(rawWhatDo).split('\n').map(item => item.replace(/^[•\-]\s*/, '').trim()).filter(Boolean);

  const heroHud = {
    greeting: String(parsedHeroHud.greeting ?? cachedHud.greeting ?? DEFAULT_HERO_HUD.greeting).trim() || DEFAULT_HERO_HUD.greeting,
    cvLabel: String(parsedHeroHud.cvLabel ?? cachedHud.cvLabel ?? DEFAULT_HERO_HUD.cvLabel).trim() || DEFAULT_HERO_HUD.cvLabel,
    whatDo: whatDo.length > 0 ? whatDo : DEFAULT_HERO_HUD.whatDo
  };

  const avatars = {
    v2_hero: String(parsedV2Avatars.v2_hero || DEFAULT_HERO_AVATAR).trim(),
    v2_academics: String(parsedV2Avatars.v2_academics || '').trim(),
    v2_sports: String(parsedV2Avatars.v2_sports || '').trim(),
    v2_creative: String(parsedV2Avatars.v2_creative || '').trim(),
    v2_community: String(parsedV2Avatars.v2_community || '').trim()
  };

  return { boxes, stats, links, avatars, heroHud };
}

function animateHeroStatsCountUp(grid) {
  if (!grid) return;
  const nodes = grid.querySelectorAll('.hero-stat-num');
  if (!nodes.length) return;

  nodes.forEach((el) => {
    const target = parseFloat(el.dataset.target || '0');
    if (Number.isNaN(target)) return;
    const decimals = parseInt(el.dataset.decimals || '0', 10);

    if (PREFERS_REDUCED_MOTION()) {
      el.textContent = decimals > 0 ? target.toFixed(decimals) : String(Math.round(target));
      return;
    }

    if (typeof gsap !== 'undefined') {
      const counter = { val: 0 };
      gsap.killTweensOf(counter);
      el.textContent = decimals > 0 ? (0).toFixed(decimals) : '0';

      gsap.to(counter, {
        val: target,
        duration: 1.25,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: () => {
          el.textContent = decimals > 0
            ? counter.val.toFixed(decimals)
            : String(Math.round(counter.val));
        }
      });
    } else {
      el.textContent = decimals > 0 ? target.toFixed(decimals) : String(Math.round(target));
    }
  });
}

function renderHeroStatsFromBento(shouldAnimate = true) {
  const grid = document.getElementById('hero-stats-grid');
  if (!grid) return;

  const { stats } = getBentoData();
  if (!Array.isArray(stats) || stats.length === 0) {
    grid.innerHTML = '';
    return;
  }

  const count = stats.length;
  const colsClass =
    count === 1 ? 'grid-cols-1' :
    count === 2 ? 'grid-cols-2' :
    count === 3 ? 'grid-cols-3' :
    count === 4 ? 'grid-cols-2 sm:grid-cols-4' :
    'grid-cols-2 sm:grid-cols-3';

  grid.className = `grid ${colsClass} gap-x-4 gap-y-3 text-left items-start`;

  grid.innerHTML = stats.map((s) => {
    const rawVal = String(s.val ?? '').trim();
    const rawLbl = String(s.lbl ?? '').trim();

    const numMatch = rawVal.match(/(\d+(?:\.\d+)?)/);
    let valHtml = escapeHtml(rawVal);

    if (numMatch) {
      const numStr = numMatch[1];
      const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
      const prefix = escapeHtml(rawVal.slice(0, numMatch.index));
      const suffix = escapeHtml(rawVal.slice(numMatch.index + numStr.length));
      const initNum = PREFERS_REDUCED_MOTION()
        ? numStr
        : (decimals > 0 ? (0).toFixed(decimals) : '0');
      valHtml = `${prefix}<span class="hero-stat-num" data-target="${escapeHtml(numStr)}" data-decimals="${decimals}">${initNum}</span>${suffix}`;
    }

    return `
      <div class="min-w-0">
        <div class="font-display text-lg sm:text-xl font-bold text-white leading-tight break-words">${valHtml}</div>
        <div class="text-[10px] text-slate-400 leading-snug break-words">${escapeHtml(rawLbl)}</div>
      </div>
    `;
  }).join('');

  if (shouldAnimate) {
    animateHeroStatsCountUp(grid);
  }
}

function applyHeroHudToDom() {
  const { heroHud } = getBentoData();

  const greetingEl = document.getElementById('hero-greeting');
  if (greetingEl) greetingEl.textContent = heroHud.greeting;

  const cvBtn = document.getElementById('hero-cv-btn');
  if (cvBtn) cvBtn.textContent = heroHud.cvLabel;

  const whatDoEl = document.getElementById('hero-what-i-do');
  if (whatDoEl) {
    whatDoEl.innerHTML = heroHud.whatDo
      .map(item => `<span class="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">• ${escapeHtml(item)}</span>`)
      .join('');
  }

  renderHeroStatsFromBento(true);
}

function collectHeroHudFromEditor() {
  const greeting = (document.getElementById('edit-greeting')?.value || DEFAULT_HERO_HUD.greeting).trim() || DEFAULT_HERO_HUD.greeting;
  const cvLabel = (document.getElementById('edit-cv-label')?.value || DEFAULT_HERO_HUD.cvLabel).trim() || DEFAULT_HERO_HUD.cvLabel;
  const rawLines = (document.getElementById('edit-what-i-do')?.value || '')
    .split('\n')
    .map(item => item.replace(/^[•\-]\s*/, '').trim())
    .filter(Boolean);

  const heroHud = {
    greeting,
    cvLabel,
    whatDo: rawLines.length > 0 ? rawLines : DEFAULT_HERO_HUD.whatDo
  };

  try {
    localStorage.setItem(HERO_HUD_STORAGE_KEY, JSON.stringify(heroHud));
  } catch {}

  return heroHud;
}

function resolveHomeJumpLink(rawLink = '') {
  const link = String(rawLink || '').trim();
  const sectionMap = {
    'academics.html': '#section-academics',
    'sports.html': '#section-sports',
    'creative.html': '#section-creative',
    'community.html': '#section-community'
  };
  const mapped = sectionMap[link.toLowerCase()];
  if (mapped && document.querySelector(mapped)) {
    return mapped;
  }
  return isSafeUrl(link) ? link : '#';
}

function buildAvatarMediaHtml(url, alt, extraClass = '') {
  const safeUrl = isSafeUrl(url) ? url : '';
  if (!safeUrl) return '';
  if (isVideoUrl(safeUrl)) {
    return `<video src="${escapeHtml(safeUrl)}" autoplay loop muted playsinline preload="metadata" aria-label="${escapeHtml(alt)}" class="avatar-media-video ${extraClass}"></video>`;
  }
  return `<img src="${escapeHtml(getOptimizedImageUrl(safeUrl, 700))}" loading="lazy" decoding="async" alt="${escapeHtml(alt)}" class="avatar-media-img ${extraClass}" />`;
}

function renderHeroAvatarMedia(url) {
  const mediaWrap = document.getElementById('hero-avatar-media');
  const existingEl = getHeroAvatarEl();
  const finalUrl = url || DEFAULT_HERO_AVATAR;
  const isVid = isVideoUrl(finalUrl);
  const targetSrc = isVid ? finalUrl : getOptimizedImageUrl(finalUrl, 1000);

  if (mediaWrap) {
    const matchesExisting = existingEl &&
      ((isVid && existingEl.tagName === 'VIDEO') || (!isVid && existingEl.tagName === 'IMG')) &&
      existingEl.getAttribute('src') === targetSrc;

    if (!matchesExisting) {
      if (isVid) {
        mediaWrap.innerHTML = `<video id="hero-portrait" src="${escapeHtml(targetSrc)}" autoplay loop muted playsinline preload="metadata" aria-label="Chethiya Senarathna" class="avatar-media-video h-full w-auto"></video>`;
      } else {
        mediaWrap.innerHTML = `<img id="hero-portrait" src="${escapeHtml(targetSrc)}" decoding="async" fetchpriority="high" alt="Chethiya Senarathna" class="hero-portrait-img avatar-media-img h-full w-auto object-contain object-bottom" />`;
      }
    }
  } else if (existingEl && existingEl.tagName === 'IMG' && !isVid && existingEl.getAttribute('src') !== targetSrc) {
    existingEl.src = targetSrc;
  }

  const resetBtn = document.getElementById('hero-avatar-reset-btn');
  if (resetBtn) {
    const isCustom = Boolean(finalUrl && finalUrl !== DEFAULT_HERO_AVATAR);
    resetBtn.classList.toggle('hidden', !isCustom);
  }
}

function renderAvatarSlotEl(container, slotKey) {
  const meta = AVATAR_META[slotKey];
  if (!meta || !container) return;

  const { avatars } = getBentoData();
  const url = avatars[slotKey] || '';
  const isBusy = uploadingAvatarSlots.has(slotKey);
  const isAdmin = Boolean(getAdminToken());
  const renderSig = `${url}|${isBusy ? 1 : 0}|${isAdmin ? 1 : 0}`;
  if (container.dataset.avatarSig === renderSig) return;
  container.dataset.avatarSig = renderSig;
  const accentColors = colorStyles[meta.theme] || colorStyles.rose;
  const inputId = `avatar-file-${slotKey}-${Math.random().toString(36).slice(2, 7)}`;

  const innerContent = url
    ? `<div class="avatar-slot-media-wrap">${buildAvatarMediaHtml(url, meta.label)}</div>`
    : `
      <div class="avatar-placeholder">
        <div class="avatar-placeholder-ring">
          <span class="font-hero-display text-2xl ${accentColors.text} tracking-wider">${escapeHtml(meta.number)}</span>
        </div>
        <p class="font-display text-sm font-bold text-white tracking-wide">${escapeHtml(meta.label)}</p>
        <p class="text-[11px] text-slate-400 mt-1 max-w-[200px] leading-relaxed">${escapeHtml(isAdmin ? meta.hint : meta.sub)}</p>
        ${isAdmin ? `
          <label for="${inputId}" class="mt-4 cursor-pointer px-4 py-1.5 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition">
            + Upload Photo / Video
          </label>
        ` : ''}
      </div>
    `;

  const actionButtons = url ? (
    meta.allowDelete
      ? `<button type="button" onclick="resetAvatarForSlot('${slotKey}', true)" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/15 hover:bg-red-500/30 text-red-300 transition">Delete</button>`
      : `<button type="button" onclick="resetAvatarForSlot('${slotKey}', false)" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/15 hover:bg-red-500/30 text-red-300 transition">Reset</button>`
  ) : '';

  const adminBar = isAdmin ? `
    <div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950/88 backdrop-blur-md border border-white/20 shadow-xl whitespace-nowrap">
      <label for="${inputId}" class="cursor-pointer px-3 py-1 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition">
        ${isBusy ? 'Uploading...' : (url ? 'Change' : 'Upload')}
      </label>
      ${actionButtons}
    </div>
  ` : '';

  const busyOverlay = isBusy ? `
    <div class="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center">
      <span class="px-4 py-2 rounded-full text-xs font-semibold bg-slate-900/90 border border-white/20 text-white">Uploading...</span>
    </div>
  ` : '';

  container.classList.add('avatar-slot-card', accentColors.themeClass);
  container.classList.toggle('is-filled', Boolean(url));
  container.innerHTML = `
    ${innerContent}
    ${adminBar}
    ${busyOverlay}
    <input id="${inputId}" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm" onchange="handleAvatarFileInput('${slotKey}', this)" class="hidden" />
  `;
}

function renderAllAvatarSlots() {
  const { avatars } = getBentoData();
  renderHeroAvatarMedia(avatars.v2_hero);

  document.querySelectorAll('[data-avatar-slot]').forEach(el => {
    const slotKey = el.dataset.avatarSlot;
    if (AVATAR_META[slotKey]) {
      renderAvatarSlotEl(el, slotKey);
    }
  });
}

function getSocialPlatformIcon(label = '', url = '') {
  const key = `${label} ${url}`.toLowerCase();
  if (key.includes('github')) {
    return {
      cls: 'soc-github',
      color: 'hover:text-white hover:bg-white/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`
    };
  }
  if (key.includes('linkedin')) {
    return {
      cls: 'soc-linkedin',
      color: 'hover:text-sky-400 hover:bg-sky-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`
    };
  }
  if (key.includes('instagram') || key.includes('ig.me')) {
    return {
      cls: 'soc-instagram',
      color: 'hover:text-pink-400 hover:bg-pink-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-none stroke-current" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`
    };
  }
  if (key.includes('facebook') || key.includes('fb.com') || key.includes('fb.me')) {
    return {
      cls: 'soc-facebook',
      color: 'hover:text-blue-400 hover:bg-blue-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/></svg>`
    };
  }
  if (key.includes('youtube') || key.includes('youtu.be')) {
    return {
      cls: 'soc-youtube',
      color: 'hover:text-red-400 hover:bg-red-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`
    };
  }
  if (key.includes('twitter') || key.includes('x.com') || /\bx\b/.test(key)) {
    return {
      cls: 'soc-x',
      color: 'hover:text-white hover:bg-white/15',
      svg: `<svg class="w-[16px] h-[16px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`
    };
  }
  if (key.includes('whatsapp') || key.includes('wa.me')) {
    return {
      cls: 'soc-whatsapp',
      color: 'hover:text-green-400 hover:bg-green-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>`
    };
  }
  if (key.includes('tiktok')) {
    return {
      cls: 'soc-tiktok',
      color: 'hover:text-rose-400 hover:bg-rose-500/15',
      svg: `<svg class="w-[17px] h-[17px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>`
    };
  }
  if (key.includes('telegram') || key.includes('t.me')) {
    return {
      cls: 'soc-telegram',
      color: 'hover:text-sky-400 hover:bg-sky-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`
    };
  }
  if (key.includes('discord')) {
    return {
      cls: 'soc-discord',
      color: 'hover:text-indigo-400 hover:bg-indigo-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>`
    };
  }
  if (key.includes('spotify')) {
    return {
      cls: 'soc-spotify',
      color: 'hover:text-green-400 hover:bg-green-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>`
    };
  }
  if (key.includes('mailto:') || key.includes('email') || key.includes('mail')) {
    return {
      cls: 'soc-email',
      color: 'hover:text-rose-400 hover:bg-rose-500/15',
      svg: `<svg class="w-[18px] h-[18px] fill-none stroke-current" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`
    };
  }
  return {
    cls: 'soc-globe',
    color: 'hover:text-cyan-300 hover:bg-cyan-500/15',
    svg: `<svg class="w-[18px] h-[18px] fill-none stroke-current" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`
  };
}

function adjustMobileAvatarSize(linkCount) {
  const frame = document.getElementById('hero-avatar-frame');
  if (!frame) return;
  if (window.innerWidth < 768) {
    const sizePx = linkCount <= 3 ? 136 : Math.min(220, 110 + (linkCount * 16));
    frame.style.width = `${sizePx}px`;
    frame.style.height = `${sizePx}px`;
  } else {
    frame.style.width = '';
    frame.style.height = '';
  }
}

function renderFloatingSocialDock() {
  const desktopDock = document.getElementById('floating-social-dock');
  const mobileDock = document.getElementById('mobile-social-dock');
  const v1Dock = document.getElementById('v1-social-dock');
  const { links } = getBentoData();

  adjustMobileAvatarSize(links ? links.length : 0);

  const safeLinks = Array.isArray(links)
    ? links.filter(l => l && l.label && l.url && isSafeUrl(l.url))
    : [];

  if (v1Dock && safeLinks.length > 0) {
    v1Dock.style.display = '';
    v1Dock.innerHTML = safeLinks.map(l => {
      const icon = getSocialPlatformIcon(l.label, l.url);
      const label = l.label.trim();
      return `<a href="${escapeHtml(l.url.trim())}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" class="${icon.cls}">${icon.svg}<span class="v1-dock-tip">${escapeHtml(label)}</span></a>`;
    }).join('');
  } else if (v1Dock && safeLinks.length === 0) {
    v1Dock.style.display = 'none';
  }

  if (safeLinks.length === 0) {
    if (desktopDock) desktopDock.style.display = 'none';
    if (mobileDock) mobileDock.style.display = 'none';
    return;
  }

  if (desktopDock) {
    desktopDock.style.display = '';
    desktopDock.innerHTML = safeLinks.map(l => {
      const icon = getSocialPlatformIcon(l.label, l.url);
      return `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(l.label)}" class="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 ${icon.color} transition-all duration-200 relative group">${icon.svg}</a>`;
    }).join('');
  }

  if (mobileDock) {
    mobileDock.style.display = '';
    mobileDock.innerHTML = safeLinks.map(l => {
      const icon = getSocialPlatformIcon(l.label, l.url);
      return `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(l.label)}" class="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 ${icon.color} transition-all duration-200">${icon.svg}</a>`;
    }).join('');
  }
}

let dockResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(dockResizeTimer);
  dockResizeTimer = setTimeout(() => {
    const { links } = getBentoData();
    adjustMobileAvatarSize(links ? links.length : 0);
  }, 120);
});

function renderPerspectivesBento() {
  const grid = document.getElementById('perspectives-bento-grid');
  if (!grid) return;

  const { boxes, stats, links } = getBentoData();
  const colsClass = boxes.length === 1 ? 'grid-cols-1'
                  : boxes.length === 2 ? 'grid-cols-1 sm:grid-cols-2'
                  : boxes.length === 3 ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  const cardsHtml = boxes.map((box, idx) => {
    const inferredColor = box.color === 'blue' && idx === 0 ? 'rose'
                        : box.color === 'amber' && idx === 1 ? 'cyan'
                        : box.color === 'purple' && idx === 2 ? 'amber'
                        : box.color;
    const st = colorStyles[inferredColor] || colorStyles.rose;
    const resolvedLink = resolveHomeJumpLink(box.link);
    const isAnchor = resolvedLink.startsWith('#section-');

    return `
      <a href="${escapeHtml(resolvedLink)}" ${isAnchor ? `data-jump-target="${escapeHtml(resolvedLink)}"` : ''} class="explore-chip ${st.themeClass} rounded-2xl px-5 py-4 flex items-center justify-between gap-4 group">
        <div class="min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <span class="w-1.5 h-1.5 rounded-full ${st.dot}"></span>
            <span class="text-[10px] uppercase tracking-[0.2em] font-semibold ${st.badge} truncate">${escapeHtml(box.badge)}</span>
          </div>
          <h3 class="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">${escapeHtml(box.title)}</h3>
          <p class="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-1">${escapeHtml(box.desc)}</p>
        </div>
        <span class="shrink-0 w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xs text-slate-300 group-hover:bg-white group-hover:text-slate-950 transition">${isAnchor ? '↓' : ARROW_UP_RIGHT_SVG}</span>
      </a>
    `;
  }).join('');

  const statsHtml = stats.map(s => `
    <div class="flex items-baseline gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10">
      <span class="font-display text-xs sm:text-sm font-bold text-white">${escapeHtml(s.val)}</span>
      <span class="text-[10px] text-slate-400 whitespace-nowrap">${escapeHtml(s.lbl)}</span>
    </div>
  `).join('');

  const linksHtml = links.filter(l => isSafeUrl(l.url)).map(l => `
    <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white transition whitespace-nowrap">${escapeHtml(l.label)} ${ARROW_UP_RIGHT_SVG}</a>
  `).join('');

  grid.className = 'space-y-3 w-full';
  grid.innerHTML = `
    <div class="grid ${colsClass} gap-3.5 w-full">${cardsHtml}</div>
    <div class="glass-pill rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <span id="hero-location" class="text-[11px] text-cyan-300 font-medium mr-1">${escapeHtml(currentProfile.location || 'Colombo / Moratuwa, LK')}</span>
        ${statsHtml}
      </div>
      <div class="flex flex-wrap items-center gap-3.5">${linksHtml}</div>
    </div>
  `;

  grid.querySelectorAll('[data-jump-target]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const targetSel = anchor.dataset.jumpTarget;
      const targetEl = document.querySelector(targetSel);
      if (!targetEl) return;
      e.preventDefault();
      targetEl.scrollIntoView({ behavior: PREFERS_REDUCED_MOTION() ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', targetSel);
      if (typeof window.settleSeqSection === 'function') {
        setTimeout(() => window.settleSeqSection(targetEl), 550);
      }
    });
  });

  renderFloatingSocialDock();
}

function renderAvatarsEditorList() {
  const container = document.getElementById('avatars-editor-list');
  if (!container) return;

  const { avatars } = getBentoData();
  const isAdmin = Boolean(getAdminToken());

  container.innerHTML = Object.keys(AVATAR_META).map(slotKey => {
    const meta = AVATAR_META[slotKey];
    const url = avatars[slotKey] || '';
    const isBusy = uploadingAvatarSlots.has(slotKey);
    const inputId = `modal-avatar-input-${slotKey}`;
    const previewHtml = url
      ? (isVideoUrl(url)
          ? `<video src="${escapeHtml(url)}" autoplay loop muted playsinline class="w-full h-full object-cover"></video>`
          : `<img src="${escapeHtml(getOptimizedImageUrl(url, 320))}" loading="lazy" decoding="async" alt="${escapeHtml(meta.label)}" class="w-full h-full object-contain object-bottom" />`)
      : `<span class="text-[11px] text-slate-500 font-medium">No media yet</span>`;

    const actionBtn = url ? (
      meta.allowDelete
        ? `<button type="button" onclick="resetAvatarForSlot('${slotKey}', true)" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] bg-white/10 hover:bg-red-500/25 text-slate-200 hover:text-red-300 transition">Delete</button>`
        : (url !== DEFAULT_HERO_AVATAR
            ? `<button type="button" onclick="resetAvatarForSlot('${slotKey}', false)" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] bg-white/10 hover:bg-red-500/25 text-slate-200 hover:text-red-300 transition">Reset</button>`
            : '')
    ) : '';

    return `
      <div class="p-3 rounded-2xl bg-slate-900/80 border border-white/15 flex items-center gap-3">
        <div class="w-16 h-20 rounded-xl bg-black/50 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">${previewHtml}</div>
        <div class="min-w-0 flex-1 space-y-1.5">
          <div>
            <p class="text-xs font-semibold text-white truncate">${escapeHtml(meta.label)}</p>
            <p class="text-[10px] text-slate-400 truncate">${escapeHtml(url ? (isVideoUrl(url) ? 'Video loop' : 'Image / GIF') : meta.sub)}</p>
          </div>
          <div class="flex items-center gap-1.5">
            <label for="${inputId}" class="cursor-pointer px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-600/90 hover:bg-rose-500 text-white transition ${!isAdmin ? 'pointer-events-none opacity-50' : ''}">
              ${isBusy ? 'Uploading...' : (url ? 'Change' : 'Upload')}
            </label>
            ${actionBtn}
          </div>
          <input id="${inputId}" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm" onchange="handleAvatarFileInput('${slotKey}', this)" class="hidden" />
        </div>
      </div>
    `;
  }).join('');
}

function renderLinksEditorList(linksList) {
  const container = document.getElementById('links-editor-list');
  if (!container) return;
  container.innerHTML = linksList.map(l => `
    <div class="flex items-center gap-2 link-editor-row">
      <input type="text" placeholder="Name (e.g. YouTube)" value="${escapeHtml(l.label || '')}" class="l-label w-1/3 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
      <input type="url" placeholder="https://..." value="${escapeHtml(l.url || '')}" class="l-url flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
      <button type="button" onclick="removeLinkField(this)" class="px-2.5 py-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs">✕</button>
    </div>
  `).join('');
}

function addLinkField() {
  const current = collectLinksFromEditor();
  current.push({ label: 'YouTube', url: 'https://' });
  renderLinksEditorList(current);
}

function removeLinkField(btn) {
  btn.closest('.link-editor-row').remove();
}

function collectLinksFromEditor() {
  return Array.from(document.querySelectorAll('.link-editor-row')).map(row => ({
    label: row.querySelector('.l-label').value.trim(),
    url: row.querySelector('.l-url').value.trim()
  })).filter(l => l.label && l.url);
}

function renderStatsEditorList(statsList) {
  const container = document.getElementById('stats-editor-list');
  if (!container) return;
  container.innerHTML = statsList.map((s, idx) => `
    <div class="p-3 rounded-xl bg-slate-900/80 border border-white/15 space-y-2 stat-editor-row">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold text-slate-400">Stat #${idx + 1}</span>
        <button type="button" onclick="removeStatField(this)" class="text-xs text-red-400 hover:text-red-300">✕</button>
      </div>
      <input type="text" placeholder="Value (e.g. 4.00)" value="${escapeHtml(s.val || '')}" class="s-val w-full px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-semibold" required />
      <input type="text" placeholder="Label (e.g. Sem 1 GPA)" value="${escapeHtml(s.lbl || '')}" class="s-lbl w-full px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 text-xs" required />
    </div>
  `).join('');
}

function addStatField() {
  const current = collectStatsFromEditor();
  current.push({ val: '10+', lbl: 'Projects' });
  renderStatsEditorList(current);
}

function removeStatField(btn) {
  const rows = document.querySelectorAll('.stat-editor-row');
  if (rows.length <= 1) return alert('At least one stat is required.');
  btn.closest('.stat-editor-row').remove();
}

function collectStatsFromEditor() {
  return Array.from(document.querySelectorAll('.stat-editor-row')).map(row => ({
    val: row.querySelector('.s-val').value.trim(),
    lbl: row.querySelector('.s-lbl').value.trim()
  }));
}

function renderPerspectivesEditorList(list) {
  const container = document.getElementById('perspectives-editor-list');
  if (!container) return;
  container.innerHTML = list.map((box, index) => `
    <div class="p-3.5 rounded-2xl bg-slate-900/80 border border-white/15 space-y-2.5 perspective-editor-row">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold text-slate-400">Box #${index + 1}</span>
        <button type="button" onclick="removePerspectiveBoxField(this)" class="text-xs text-red-400 hover:text-red-300">🗑️ Remove</button>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <input type="text" placeholder="Badge" value="${escapeHtml(box.badge || '')}" class="p-badge px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
        <select class="p-color px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white text-xs">
          <option value="rose" ${box.color === 'rose' ? 'selected' : ''}>Rose Theme</option>
          <option value="cyan" ${box.color === 'cyan' ? 'selected' : ''}>Cyan Theme</option>
          <option value="amber" ${box.color === 'amber' ? 'selected' : ''}>Amber / Gold Theme</option>
          <option value="blue" ${box.color === 'blue' ? 'selected' : ''}>Blue Theme</option>
          <option value="purple" ${box.color === 'purple' ? 'selected' : ''}>Purple Theme</option>
          <option value="emerald" ${box.color === 'emerald' ? 'selected' : ''}>Emerald Theme</option>
        </select>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <input type="text" placeholder="Box Title" value="${escapeHtml(box.title || '')}" class="p-title px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
        <input type="text" placeholder="#section-academics or page.html" value="${escapeHtml(box.link || '')}" class="p-link px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
      </div>
      <textarea rows="2" placeholder="Short description..." class="p-desc w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required>${escapeHtml(box.desc || '')}</textarea>
    </div>
  `).join('');
}

function addPerspectiveBoxField() {
  const current = collectPerspectivesFromEditor();
  current.push({ badge: 'New Space', title: 'New Perspective', desc: 'Short description about this area.', link: '#section-academics', color: 'emerald' });
  renderPerspectivesEditorList(current);
}

function removePerspectiveBoxField(btn) {
  const rows = document.querySelectorAll('.perspective-editor-row');
  if (rows.length <= 1) return alert('At least one perspective box is required.');
  btn.closest('.perspective-editor-row').remove();
}

function collectPerspectivesFromEditor() {
  return Array.from(document.querySelectorAll('.perspective-editor-row')).map(row => ({
    badge: row.querySelector('.p-badge').value.trim(),
    color: row.querySelector('.p-color').value,
    title: row.querySelector('.p-title').value.trim(),
    link: row.querySelector('.p-link').value.trim(),
    desc: row.querySelector('.p-desc').value.trim()
  }));
}

function buildProfilePayload(overrides = {}) {
  const { boxes, stats, links, avatars, heroHud } = getBentoData();
  const mergedBoxes = overrides.boxes || boxes;
  const mergedStats = overrides.stats || stats;
  const mergedLinks = overrides.links || links;
  const mergedV2Avatars = { ...avatars, ...(overrides.v2_avatars || {}) };
  const mergedHeroHud = { ...heroHud, ...(overrides.hero_hud || {}) };

  let legacyAvatars;
  try {
    const parsed = JSON.parse(currentProfile.perspectives || '{}');
    if (parsed && parsed.avatars) legacyAvatars = parsed.avatars;
  } catch {}

  const locEl = document.getElementById('hero-location');
  const mailEl = document.getElementById('hero-email');
  const heroEmail = currentProfile.email || (mailEl?.href || '').replace('mailto:', '') || '';

  const perspectivesObj = {
    boxes: mergedBoxes,
    stats: mergedStats,
    links: mergedLinks,
    v2_avatars: mergedV2Avatars,
    hero_hud: mergedHeroHud
  };
  if (legacyAvatars) perspectivesObj.avatars = legacyAvatars;

  return {
    avatar_url: currentProfile.avatar_url || DEFAULT_HERO_AVATAR,
    cv_url: overrides.cv_url !== undefined ? overrides.cv_url : (currentProfile.cv_url || ''),
    badge: overrides.badge !== undefined ? overrides.badge : (currentProfile.badge || document.getElementById('hero-badge')?.textContent.trim() || ''),
    name: overrides.name !== undefined ? overrides.name : (currentProfile.name || document.getElementById('hero-name')?.textContent.trim() || ''),
    bio: overrides.bio !== undefined ? overrides.bio : (currentProfile.bio || document.getElementById('hero-bio')?.textContent.trim() || ''),
    location: overrides.location !== undefined ? overrides.location : (currentProfile.location || locEl?.textContent.trim() || 'Colombo / Moratuwa, LK'),
    stat1_val: mergedStats[0]?.val || '',
    stat1_lbl: mergedStats[0]?.lbl || '',
    stat2_val: mergedStats[1]?.val || '',
    stat2_lbl: mergedStats[1]?.lbl || '',
    stat3_val: mergedStats[2]?.val || '',
    stat3_lbl: mergedStats[2]?.lbl || '',
    academics_desc: mergedBoxes[0]?.desc || '',
    sports_desc: mergedBoxes[1]?.desc || '',
    creative_desc: mergedBoxes[2]?.desc || '',
    email: overrides.email !== undefined ? overrides.email : heroEmail,
    github: mergedLinks[0]?.url || '',
    linkedin: mergedLinks[1]?.url || '',
    perspectives: JSON.stringify(perspectivesObj)
  };
}

function applyProfileToDom(profileObj) {
  if (profileObj && typeof profileObj === 'object' && Object.keys(profileObj).length > 0) {
    currentProfile = profileObj;
  }

  const serialized = JSON.stringify(currentProfile || {});
  if (profileAppliedOnce && serialized === lastAppliedProfileJson) return;
  lastAppliedProfileJson = serialized;
  profileAppliedOnce = true;

  if (currentProfile.badge && document.getElementById('hero-badge')) document.getElementById('hero-badge').textContent = currentProfile.badge;
  if (currentProfile.name && document.getElementById('hero-name')) document.getElementById('hero-name').textContent = currentProfile.name;
  if (currentProfile.bio && document.getElementById('hero-bio')) document.getElementById('hero-bio').textContent = currentProfile.bio;
  if (currentProfile.email && document.getElementById('hero-email')) document.getElementById('hero-email').href = `mailto:${currentProfile.email}`;

  const cvBtn = document.getElementById('hero-cv-btn');
  if (cvBtn && currentProfile.cv_url && isSafeUrl(currentProfile.cv_url)) {
    cvBtn.href = currentProfile.cv_url;
    cvBtn.classList.remove('hidden');
  }

  applyHeroHudToDom();
  renderAllAvatarSlots();
  renderPerspectivesBento();
}

async function loadProfileData() {
  const cached = readSessionCache(PROFILE_CACHE_KEY);
  if (cached && typeof cached === 'object' && Object.keys(cached).length > 0) {
    applyProfileToDom(cached);
  }

  try {
    const res = await fetch('/api/profile');
    if (res.ok) {
      const p = await res.json();
      if (p && Object.keys(p).length > 0) {
        writeSessionCache(PROFILE_CACHE_KEY, p);
        applyProfileToDom(p);
        return;
      }
    }
  } catch {}

  if (!profileAppliedOnce) applyProfileToDom(currentProfile);
}

function openProfileEditor() {
  const { boxes, stats, links, heroHud } = getBentoData();
  const locEl = document.getElementById('hero-location');
  const mailEl = document.getElementById('hero-email');

  document.getElementById('edit-badge').value = currentProfile.badge || document.getElementById('hero-badge')?.textContent.trim() || '';
  document.getElementById('edit-name').value = currentProfile.name || document.getElementById('hero-name')?.textContent.trim() || '';
  document.getElementById('edit-bio').value = currentProfile.bio || document.getElementById('hero-bio')?.textContent.trim() || '';
  document.getElementById('edit-location').value = currentProfile.location || locEl?.textContent.trim() || 'Colombo / Moratuwa, LK';
  document.getElementById('edit-email').value = currentProfile.email || (mailEl?.href || '').replace('mailto:', '') || '';
  document.getElementById('edit-cv-file').value = '';
  document.getElementById('current-cv-status').textContent = currentProfile.cv_url ? '✓ Current CV uploaded' : 'No CV uploaded yet';

  const greetingInput = document.getElementById('edit-greeting');
  if (greetingInput) greetingInput.value = heroHud.greeting;

  const cvLabelInput = document.getElementById('edit-cv-label');
  if (cvLabelInput) cvLabelInput.value = heroHud.cvLabel;

  const whatDoInput = document.getElementById('edit-what-i-do');
  if (whatDoInput) whatDoInput.value = heroHud.whatDo.join('\n');

  renderAvatarsEditorList();
  renderStatsEditorList(stats);
  renderPerspectivesEditorList(boxes);
  renderLinksEditorList(links);

  const modal = document.getElementById('profile-editor-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeProfileEditor() {
  const modal = document.getElementById('profile-editor-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function uploadImageToR2(file, folder = 'general') {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${getAdminToken()}` },
    body: formData
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data.url;
}

function handleAvatarFileInput(slotKey, inputEl) {
  const file = inputEl?.files?.[0];
  if (inputEl) inputEl.value = '';
  if (!file) return;
  uploadAvatarForSlot(slotKey, file);
}

async function uploadAvatarForSlot(slotKey, file) {
  if (!AVATAR_META[slotKey]) return;
  const isVideo = file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name || '');
  const maxBytes = isVideo ? 20 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    alert(`File too large. Max allowed is ${isVideo ? '20 MB for videos' : '10 MB for images/GIFs'}.`);
    return;
  }

  uploadingAvatarSlots.add(slotKey);
  renderAllAvatarSlots();
  renderAvatarsEditorList();

  try {
    const folderMap = {
      v2_hero: 'v2/hero',
      v2_academics: 'v2/academics',
      v2_sports: 'v2/sports',
      v2_creative: 'v2/creative',
      v2_community: 'v2/community'
    };
    const mediaUrl = await uploadImageToR2(file, folderMap[slotKey] || 'v2/avatars');
    const payload = buildProfilePayload({ v2_avatars: { [slotKey]: mediaUrl } });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAdminToken()}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save avatar to database');
    currentProfile = payload;
    writeSessionCache(PROFILE_CACHE_KEY, payload);
  } catch (err) {
    alert('Error uploading avatar: ' + err.message);
  } finally {
    uploadingAvatarSlots.delete(slotKey);
    renderAllAvatarSlots();
    renderAvatarsEditorList();
    if (typeof ScrollTrigger !== 'undefined') setTimeout(() => ScrollTrigger.refresh(), 120);
  }
}

async function resetAvatarForSlot(slotKey, clearToEmpty = false) {
  const meta = AVATAR_META[slotKey];
  if (!meta) return;

  const actionLabel = clearToEmpty ? 'Delete' : 'Reset';
  if (!confirm(`${actionLabel} ${meta.label}? Any custom uploaded file will be deleted from storage.`)) return;

  uploadingAvatarSlots.add(slotKey);
  renderAllAvatarSlots();
  renderAvatarsEditorList();

  try {
    const nextUrl = clearToEmpty ? '' : meta.defaultUrl;
    const payload = buildProfilePayload({ v2_avatars: { [slotKey]: nextUrl } });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAdminToken()}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Failed to ${actionLabel.toLowerCase()} avatar`);
    currentProfile = payload;
    writeSessionCache(PROFILE_CACHE_KEY, payload);
  } catch (err) {
    alert(`Error ${actionLabel.toLowerCase()}ing avatar: ` + err.message);
  } finally {
    uploadingAvatarSlots.delete(slotKey);
    renderAllAvatarSlots();
    renderAvatarsEditorList();
    if (typeof ScrollTrigger !== 'undefined') setTimeout(() => ScrollTrigger.refresh(), 120);
  }
}

async function deleteAvatarSlot(slotKey) {
  const meta = AVATAR_META[slotKey];
  if (!meta) return;
  await resetAvatarForSlot(slotKey, Boolean(meta.allowDelete));
}

async function uploadProfileAvatar(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  await uploadAvatarForSlot('v2_hero', file);
}

async function saveProfileChanges(e) {
  e.preventDefault();
  const btn = document.getElementById('save-profile-btn');
  const prevText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Saving...';

  try {
    let cvUrl = currentProfile.cv_url || '';
    const cvFile = document.getElementById('edit-cv-file').files[0];
    if (cvFile) {
      btn.textContent = 'Uploading CV...';
      cvUrl = await uploadImageToR2(cvFile, 'cv');
    }

    const heroHud = collectHeroHudFromEditor();

    const payload = buildProfilePayload({
      cv_url: cvUrl,
      badge: document.getElementById('edit-badge').value,
      name: document.getElementById('edit-name').value,
      bio: document.getElementById('edit-bio').value,
      location: document.getElementById('edit-location').value,
      email: document.getElementById('edit-email').value,
      hero_hud: heroHud,
      boxes: collectPerspectivesFromEditor(),
      stats: collectStatsFromEditor(),
      links: collectLinksFromEditor()
    });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAdminToken()}` },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to save profile');
    currentProfile = payload;
    writeSessionCache(PROFILE_CACHE_KEY, payload);
    applyProfileToDom(payload);
    closeProfileEditor();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = prevText || 'Save All Changes';
  }
}

function parseItemImages(imageField) {
  if (!imageField) return [];
  if (Array.isArray(imageField)) return imageField.filter(Boolean);
  const trimmed = String(imageField).trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) return arr.filter(Boolean);
    } catch {}
  }
  return trimmed ? [trimmed] : [];
}

let editorExistingImages = [];
let editorPendingFiles = [];

function handleImageFilesSelected(event) {
  const files = Array.from(event.target.files || []);
  if (files.length === 0) return;
  files.forEach(file => editorPendingFiles.push({ file, previewUrl: URL.createObjectURL(file), isCover: false, pos: 'center center' }));
  event.target.value = '';
  renderEditorImagesPreview();
}

function getOrderedEditorImages() {
  const pendingCoverIdx = editorPendingFiles.findIndex(p => p.isCover);
  const existingEntries = editorExistingImages.map((item, idx) => ({
    type: 'existing',
    index: idx,
    src: item.url,
    pos: isSafeObjectPosition(item.pos)
  }));
  const pendingEntries = editorPendingFiles.map((item, idx) => ({
    type: 'pending',
    index: idx,
    src: item.previewUrl,
    pos: isSafeObjectPosition(item.pos)
  }));
  if (pendingCoverIdx >= 0) {
    const [coverEntry] = pendingEntries.splice(pendingCoverIdx, 1);
    return [coverEntry, ...existingEntries, ...pendingEntries];
  }
  return [...existingEntries, ...pendingEntries];
}

function updateEditorPhotoPosition(type, index, selectEl) {
  const pos = isSafeObjectPosition(selectEl?.value);
  if (type === 'existing' && editorExistingImages[index]) {
    editorExistingImages[index].pos = pos;
  } else if (type === 'pending' && editorPendingFiles[index]) {
    editorPendingFiles[index].pos = pos;
  }
  const img = selectEl?.closest('.editor-photo-tile')?.querySelector('img');
  if (img) img.style.objectPosition = pos;
}

function renderEditorImagesPreview() {
  const wrap = document.getElementById('existing-images-preview');
  if (!wrap) return;
  const allItems = getOrderedEditorImages();
  if (allItems.length === 0) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = allItems.map((item, globalIdx) => `
    <div class="editor-photo-tile flex flex-col gap-1.5">
      <div class="relative rounded-xl overflow-hidden border ${globalIdx === 0 ? 'border-cyan-400 ring-2 ring-cyan-400/30' : 'border-white/15'} aspect-video group bg-slate-900">
        <img src="${escapeHtml(item.type === 'existing' ? getOptimizedImageUrl(item.src, 320) : item.src)}" loading="lazy" decoding="async" style="object-position: ${escapeHtml(item.pos)};" class="w-full h-full object-cover" />
        ${globalIdx === 0 ? `<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] font-bold">COVER</span>` : `<button type="button" onclick="setAsCoverItem('${item.type}', ${item.index})" class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[9px] hover:bg-cyan-400 hover:text-slate-950 transition">★ Cover</button>`}
        <button type="button" onclick="removeEditorItem('${item.type}', ${item.index})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-500/90 text-white text-[10px] flex items-center justify-center">✕</button>
      </div>
      <select aria-label="Photo ${globalIdx + 1} focus" onchange="updateEditorPhotoPosition('${item.type}', ${item.index}, this)" class="w-full px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-slate-200 text-[10px]">
        ${OBJECT_POSITION_OPTIONS.map(opt => `<option value="${opt.value}" ${item.pos === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
      </select>
    </div>
  `).join('');
}

function setAsCoverItem(type, index) {
  if (type === 'existing') {
    const [selected] = editorExistingImages.splice(index, 1);
    editorExistingImages.unshift(selected);
    editorPendingFiles.forEach(p => { p.isCover = false; });
  } else {
    const [selected] = editorPendingFiles.splice(index, 1);
    selected.isCover = true;
    editorPendingFiles.forEach(p => { if (p !== selected) p.isCover = false; });
    editorPendingFiles.unshift(selected);
  }
  renderEditorImagesPreview();
}

function removeEditorItem(type, index) {
  if (type === 'existing') editorExistingImages.splice(index, 1);
  else { URL.revokeObjectURL(editorPendingFiles[index].previewUrl); editorPendingFiles.splice(index, 1); }
  renderEditorImagesPreview();
}

async function reloadAllGrids(forceRefresh = false) {
  const entries = Array.from(registeredGrids.entries());
  if (entries.length === 0) {
    await loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit, { _forceRefresh: forceRefresh });
    return;
  }
  if (forceRefresh) {
    clearItemsCache();
    const maxLimit = entries.reduce((max, [, cfg]) => {
      const needed = cfg.category === 'all' ? cfg.limit : Math.max(cfg.limit * 5, 150);
      return Math.max(max, needed);
    }, 150);
    let freshItems = loadedItems;
    let apiOk = false;
    try {
      freshItems = await fetchItemsCached(maxLimit, true);
      apiOk = true;
    } catch {}
    for (const [id, cfg] of entries) {
      const grid = document.getElementById(id);
      if (grid) renderPortfolioGrid(id, grid, freshItems, cfg.category, cfg.limit, cfg.options || {}, apiOk);
    }
    return;
  }
  await Promise.all(entries.map(([id, cfg]) => loadPortfolioItems(id, cfg.category, cfg.limit, cfg.options || {})));
}

function renderPortfolioGrid(containerId, grid, rawItems, category, limit, options = {}, isFromNetwork = false) {
  let items = rawItems || [];
  if (category !== 'all') {
    const allowed = category.toLowerCase().split(',').map(c => c.trim());
    items = items.filter(i => allowed.includes(String(i.category || '').toLowerCase()));
  }
  const sortDir = options.sortOrder === 'asc' ? 'asc' : 'desc';
  items = sortItemsByEntryDate(items, sortDir).slice(0, limit);

  if (isFromNetwork || loadedItems.length === 0) {
    const byId = new Map(loadedItems.map(i => [String(i.id), i]));
    items.forEach(i => byId.set(String(i.id), i));
    loadedItems = Array.from(byId.values());
  }

  const isAdmin = Boolean(getAdminToken());
  const sectionAccent = colorStyles[options.accent] ? options.accent : '';

  const buildViewAllCard = () => {
    if (!options.viewAllHref) return '';
    const ctaStyle = colorStyles[sectionAccent || 'rose'] || colorStyles.rose;
    return `
      <a href="${escapeHtml(options.viewAllHref)}" class="view-all-card ${ctaStyle.themeClass} p-6 flex flex-col justify-between group">
        <div class="flex items-center justify-between">
          <span class="px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.2em] ${ctaStyle.pill} border">Full Page</span>
          <span class="w-10 h-10 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-white text-sm group-hover:bg-white group-hover:text-slate-950 transition">→</span>
        </div>
        <div class="mt-8">
          <h3 class="font-hero-display text-2xl text-white tracking-wide">${escapeHtml(options.viewAllLabel || 'View All')}</h3>
          <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">${escapeHtml(options.viewAllSub || 'Explore the full archive')}</p>
        </div>
      </a>
    `;
  };

  let nextHtml = '';
  if (items.length === 0) {
    const emptyStyle = colorStyles[sectionAccent || 'rose'] || colorStyles.rose;
    const defaultAddCategory = options.addCategory || (category !== 'all' ? category.split(',')[0].trim() : 'Projects');
    const emptySpan = options.viewAllHref ? 'sm:col-span-1 xl:col-span-2' : 'col-span-full';
    nextHtml = `
      <div class="empty-state-card liquid-glass ${emptyStyle.themeClass} rounded-3xl p-8 flex flex-col items-center justify-center text-center min-h-[220px] ${emptySpan}">
        <p class="text-sm text-slate-300 font-medium">${escapeHtml(options.emptyLabel || 'No entries added here yet.')}</p>
        ${isAdmin ? `<button type="button" onclick="openItemEditor(null, '${escapeHtml(defaultAddCategory)}')" class="mt-4 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition">+ Add First Entry</button>` : `<p class="text-xs text-slate-500 mt-1">New stories will appear here soon.</p>`}
      </div>
      ${buildViewAllCard()}
    `;
  } else {
    nextHtml = items.map(item => {
      const images = parseItemImages(item.image_url);
      const coverImg = images[0] || '';
      const coverPos = parsePhotoPositions(item.cover_position, images.length)[0] || 'center center';
      const extraCount = images.length > 1 ? images.length - 1 : 0;
      const st = colorStyles[getCategoryAccent(item.category, sectionAccent)] || colorStyles.rose;
      const dateLabel = formatEntryDateLabel(item.date);
      const isHidden = Number(item.is_hidden) === 1;
      const hiddenCardCls = isHidden ? 'opacity-75 border-dashed border-amber-400/50' : '';
      return `
        <article onclick="openModal('${escapeHtml(item.id)}')" class="liquid-glass ${st.themeClass} ${hiddenCardCls} rounded-3xl p-5 cursor-pointer flex flex-col justify-between group reveal relative">
          ${isAdmin ? `<div onclick="event.stopPropagation()" class="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5"><button type="button" onclick="toggleItemVisibility('${escapeHtml(item.id)}', ${isHidden ? 0 : 1})" title="${isHidden ? 'Make visible to public' : 'Hide from public'}" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/95 ${isHidden ? 'text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20' : 'text-amber-300 border border-amber-400/30 hover:bg-amber-500/20'}">${isHidden ? 'Show' : 'Hide'}</button><button type="button" onclick="openItemEditor('${escapeHtml(item.id)}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/95 text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500/20">✏️ Edit</button><button type="button" onclick="deletePortfolioItem('${escapeHtml(item.id)}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/95 text-red-300 border border-red-400/30 hover:bg-red-500/20">🗑️</button></div>` : ''}
          <div>
            ${coverImg ? `<div class="mb-3.5 rounded-2xl overflow-hidden h-40 border border-white/10 relative"><img src="${escapeHtml(getOptimizedImageUrl(coverImg, 600))}" loading="lazy" decoding="async" alt="${escapeHtml(item.title)}" onerror="this.closest('div')?.classList.add('hidden')" style="object-position: ${escapeHtml(coverPos)};" class="w-full h-full object-cover group-hover:scale-105 transition duration-500">${extraCount > 0 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/80 backdrop-blur-md text-white border border-white/15">+${extraCount}</span>` : ''}</div>` : ''}
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${st.pill}">${escapeHtml(item.category)}</span>
                ${isHidden ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/30">Hidden</span>` : ''}
              </div>
              <span class="text-[11px] text-slate-400 truncate">${escapeHtml(dateLabel)}</span>
            </div>
            <h3 class="font-display text-base sm:text-lg font-bold text-white ${st.hoverText} transition mb-1.5 line-clamp-2">${escapeHtml(item.title)}</h3>
            <p class="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">${escapeHtml(item.summary)}</p>
          </div>
          <div class="mt-4 text-xs font-medium ${st.text} flex items-center gap-1">Read story <span class="group-hover:translate-x-1 transition-transform">→</span></div>
        </article>
      `;
    }).join('') + buildViewAllCard();
  }

  if (grid._lastHtml !== nextHtml) {
    grid._lastHtml = nextHtml;
    grid.innerHTML = nextHtml;
    if (typeof window.onPortfolioGridRendered === 'function') window.onPortfolioGridRendered(containerId, grid);
  }
}

async function loadPortfolioItems(containerId, category = 'all', limit = 50, options = {}) {
  activeContainerId = containerId;
  activeCategoryFilter = category;
  activeLimit = limit;

  const grid = document.getElementById(containerId);
  if (!grid) return;
  const cleanOptions = { ...options };
  const forceRefresh = Boolean(cleanOptions._forceRefresh);
  delete cleanOptions._forceRefresh;
  registeredGrids.set(containerId, { category, limit, options: cleanOptions });

  const fetchLimit = category === 'all' ? limit : Math.max(limit * 5, 150);

  if (!forceRefresh) {
    const cached = readSessionCache(ITEMS_CACHE_KEY);
    if (cached && Array.isArray(cached.items) && cached.items.length > 0 && (cached.limit >= fetchLimit || cached.limit >= 100)) {
      renderPortfolioGrid(containerId, grid, cached.items, category, limit, cleanOptions, false);
    }
  }

  let items = [];
  let apiOk = false;
  try {
    items = await fetchItemsCached(fetchLimit, forceRefresh);
    apiOk = true;
  } catch {
    items = loadedItems;
  }

  renderPortfolioGrid(containerId, grid, items, category, limit, cleanOptions, apiOk);

  const postId = new URLSearchParams(window.location.search).get('post');
  if (postId && !currentPostId) openModal(postId, false);
}

function bindSubpageGridReveal(gridId) {
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger);
  const grid = document.getElementById(gridId);
  if (!grid) return;

  const runReveal = () => {
    const cards = Array.from(grid.children).filter(el => el.tagName === 'ARTICLE');
    if (!cards.length) return;
    if (Array.isArray(grid._stBatch)) grid._stBatch.forEach(t => t.kill());
    grid._stBatch = [];

    if (PREFERS_REDUCED_MOTION()) {
      gsap.set(cards, { opacity: 1, y: 0, clearProps: 'transform' });
      return;
    }

    const foldY = window.innerHeight * 0.96;
    const visibleNow = [];
    const belowFold = [];
    cards.forEach(card => {
      gsap.killTweensOf(card);
      if (card.getBoundingClientRect().top < foldY) visibleNow.push(card);
      else belowFold.push(card);
    });
    if (visibleNow.length) gsap.set(visibleNow, { opacity: 1, y: 0, clearProps: 'transform' });
    if (belowFold.length) {
      gsap.set(belowFold, { opacity: 0, y: 26 });
      const batch = ScrollTrigger.batch(belowFold, {
        start: 'top 93%',
        once: true,
        onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power2.out', overwrite: true, clearProps: 'transform' })
      });
      grid._stBatch = Array.isArray(batch) ? batch : [batch];
    }
    ScrollTrigger.refresh();
  };

  if (grid._revealObserver) grid._revealObserver.disconnect();
  let timer = null;
  grid._revealObserver = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(runReveal, 40); });
  grid._revealObserver.observe(grid, { childList: true });
  runReveal();
}

function initSubpageHeroAnimation() {
  if (typeof gsap === 'undefined') return;
  const titleEl = document.querySelector('.subpage-hero-title');
  const lineEl = document.querySelector('.subpage-hero-line');
  const filterEl = document.querySelector('.subpage-filters');
  if (PREFERS_REDUCED_MOTION()) {
    [titleEl, lineEl, filterEl].forEach(el => el && gsap.set(el, { opacity: 1, x: 0, y: 0, scaleX: 1 }));
    return;
  }
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  if (titleEl) tl.fromTo(titleEl, { x: -60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7 }, 0.05);
  if (lineEl) tl.fromTo(lineEl, { scaleX: 0 }, { scaleX: 1, duration: 0.65, transformOrigin: 'left center' }, 0.2);
  if (filterEl) tl.fromTo(filterEl, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 0.3);
}

function openItemEditor(editId = null, defaultCategory = null) {
  const modal = document.getElementById('item-editor-modal');
  const heading = document.getElementById('item-editor-heading');
  const fileInput = document.getElementById('item-image-file');
  if (fileInput) fileInput.value = '';
  editorPendingFiles.forEach(p => URL.revokeObjectURL(p.previewUrl));
  editorPendingFiles = [];
  const linkEl = document.getElementById('item-link');
  const linkLabelEl = document.getElementById('item-link-label');

  if (editId) {
    const item = loadedItems.find(i => String(i.id) === String(editId));
    if (!item) return;
    heading.textContent = 'Edit Entry';
    document.getElementById('item-id').value = item.id;
    document.getElementById('item-category').value = item.category;
    document.getElementById('item-date').value = item.date || '';
    setItemDateMode(detectDateModeFromValue(item.date || ''), item.date || '');
    document.getElementById('item-title').value = item.title;
    document.getElementById('item-summary').value = item.summary;
    document.getElementById('item-content').value = item.content || '';
    document.getElementById('item-image-url').value = item.image_url || '';
    const parsedLinks = parseItemLinks(item);
    if (linkEl) linkEl.value = parsedLinks[0]?.url || item.link || '';
    if (linkLabelEl) linkLabelEl.value = parsedLinks[0]?.label || item.link_label || '';
    renderItemLinksEditorList(parsedLinks);
    const existingUrls = parseItemImages(item.image_url);
    const existingPositions = parsePhotoPositions(item.cover_position, existingUrls.length);
    editorExistingImages = existingUrls.map((url, idx) => ({ url, pos: existingPositions[idx] || 'center center' }));
    const hiddenEl = document.getElementById('item-is-hidden');
    if (hiddenEl) hiddenEl.checked = Number(item.is_hidden) === 1;
  } else {
    heading.textContent = 'Add New Entry';
    document.getElementById('item-id').value = '';
    if (defaultCategory) document.getElementById('item-category').value = defaultCategory;
    document.getElementById('item-date').value = '';
    setItemDateMode('exact', '');
    document.getElementById('item-title').value = '';
    document.getElementById('item-summary').value = '';
    document.getElementById('item-content').value = '';
    document.getElementById('item-image-url').value = '';
    if (linkEl) linkEl.value = '';
    if (linkLabelEl) linkLabelEl.value = '';
    renderItemLinksEditorList([]);
    editorExistingImages = [];
    const hiddenEl = document.getElementById('item-is-hidden');
    if (hiddenEl) hiddenEl.checked = false;
  }

  renderEditorImagesPreview();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeItemEditor() {
  const modal = document.getElementById('item-editor-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function savePortfolioItem(e) {
  e.preventDefault();
  syncItemDateFromPicker();

  const btn = document.getElementById('save-item-btn');
  btn.disabled = true;
  btn.textContent = 'Publishing...';

  try {
    const finalEntries = editorExistingImages.map(item => ({
      url: item.url,
      pos: isSafeObjectPosition(item.pos)
    }));
    const categoryFolder = document.getElementById('item-category').value.toLowerCase();
    for (let i = 0; i < editorPendingFiles.length; i++) {
      const pending = editorPendingFiles[i];
      btn.textContent = `Uploading photo ${i + 1} of ${editorPendingFiles.length}...`;
      const uploadedUrl = await uploadImageToR2(pending.file, categoryFolder);
      const entry = { url: uploadedUrl, pos: isSafeObjectPosition(pending.pos) };
      if (pending.isCover) finalEntries.unshift(entry);
      else finalEntries.push(entry);
    }

    const finalImages = finalEntries.map(entry => entry.url);
    const storedImageValue = finalImages.length === 0 ? '' : finalImages.length === 1 ? finalImages[0] : JSON.stringify(finalImages);
    const itemLinks = collectItemLinksFromEditor(true);
    const primaryLink = itemLinks[0]?.url || (document.getElementById('item-link')?.value || '').trim();
    const primaryLabel = itemLinks[0]?.label || (document.getElementById('item-link-label')?.value || '').trim();
    const coverPosition = serializeCoverPositions(finalEntries.map(entry => entry.pos));

    const payload = {
      id: document.getElementById('item-id').value || null,
      category: document.getElementById('item-category').value,
      date: document.getElementById('item-date').value,
      title: document.getElementById('item-title').value,
      summary: document.getElementById('item-summary').value,
      content: document.getElementById('item-content').value,
      image_url: storedImageValue,
      cover_position: coverPosition,
      link: primaryLink,
      link_label: primaryLabel,
      links_json: JSON.stringify(itemLinks),
      is_hidden: document.getElementById('item-is-hidden')?.checked ? 1 : 0
    };

    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAdminToken()}` },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to save entry');

    editorPendingFiles.forEach(p => URL.revokeObjectURL(p.previewUrl));
    editorPendingFiles = [];
    closeItemEditor();
    clearItemsCache();
    await reloadAllGrids(true);
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Publish Entry';
  }
}

async function toggleItemVisibility(id, nextHidden) {
  try {
    const res = await fetch('/api/items', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getAdminToken()}` },
      body: JSON.stringify({ id, is_hidden: nextHidden ? 1 : 0 })
    });
    if (!res.ok) throw new Error('Failed to update post visibility');
    const target = loadedItems.find(i => String(i.id) === String(id));
    if (target) target.is_hidden = nextHidden ? 1 : 0;
    clearItemsCache();
    await reloadAllGrids(true);
  } catch (err) {
    alert(err.message);
  }
}

async function deletePortfolioItem(id) {
  if (!confirm('Delete this entry permanently?')) return;
  try {
    const res = await fetch(`/api/items?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${getAdminToken()}` }
    });
    if (!res.ok) throw new Error('Delete failed');
    loadedItems = loadedItems.filter(i => String(i.id) !== String(id));
    clearItemsCache();
    await reloadAllGrids(true);
  } catch (err) {
    alert(err.message);
  }
}

// --- Lightbox Viewer (Cover + Gallery) ---
function openLightbox(images = [], startIndex = 0) {
  const list = (Array.isArray(images) ? images : []).map(u => String(u || '').trim()).filter(isSafeUrl);
  if (!list.length) return;

  lightboxImages = list;
  lightboxIndex = Math.max(0, Math.min(startIndex, list.length - 1));

  let overlay = document.getElementById('portfolio-lightbox');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'portfolio-lightbox';
    overlay.className = 'fixed inset-0 z-[80] hidden items-center justify-center p-3 sm:p-6 bg-black/92 backdrop-blur-md select-none';
    overlay.innerHTML = `
      <div class="relative w-full max-w-5xl max-h-[92vh] flex flex-col items-center justify-center gap-3">
        <div class="w-full flex items-center justify-between text-xs text-slate-300 px-1">
          <span id="lightbox-counter" class="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-medium">1 / 1</span>
          <div class="flex items-center gap-2">
            <a id="lightbox-original-link" href="#" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 transition">Original ${ARROW_UP_RIGHT_SVG}</a>
            <button type="button" onclick="closeLightbox()" aria-label="Close photo viewer" class="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold flex items-center justify-center transition">✕</button>
          </div>
        </div>
        <div class="relative w-full flex-1 min-h-0 flex items-center justify-center rounded-2xl overflow-hidden bg-black/60 border border-white/15">
          <button type="button" id="lightbox-prev-btn" onclick="stepLightbox(-1)" aria-label="Previous photo" class="hidden left-3 sm:left-4 absolute z-10 w-11 h-11 rounded-full bg-slate-950/80 hover:bg-white hover:text-slate-950 text-white border border-white/20 flex items-center justify-center text-lg transition">‹</button>
          <img id="lightbox-img" src="" decoding="async" alt="" class="max-h-[74vh] max-w-full object-contain transition duration-200" />
          <button type="button" id="lightbox-next-btn" onclick="stepLightbox(1)" aria-label="Next photo" class="hidden right-3 sm:right-4 absolute z-10 w-11 h-11 rounded-full bg-slate-950/80 hover:bg-white hover:text-slate-950 text-white border border-white/20 flex items-center justify-center text-lg transition">›</button>
        </div>
        <div id="lightbox-thumbs" class="flex items-center gap-2 overflow-x-auto max-w-full py-1 px-1"></div>
      </div>
    `;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeLightbox();
    });
    overlay.addEventListener('touchstart', (e) => {
      lightboxTouchStartX = e.changedTouches?.[0]?.clientX || 0;
    }, { passive: true });
    overlay.addEventListener('touchend', (e) => {
      const endX = e.changedTouches?.[0]?.clientX || 0;
      const dx = endX - lightboxTouchStartX;
      if (Math.abs(dx) > 45) stepLightbox(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.body.appendChild(overlay);
  }

  overlay.classList.remove('hidden');
  overlay.classList.add('flex');
  renderLightboxFrame();
}

function renderLightboxFrame() {
  const src = lightboxImages[lightboxIndex] || '';
  const img = document.getElementById('lightbox-img');
  const counter = document.getElementById('lightbox-counter');
  const prevBtn = document.getElementById('lightbox-prev-btn');
  const nextBtn = document.getElementById('lightbox-next-btn');
  const origLink = document.getElementById('lightbox-original-link');
  const thumbs = document.getElementById('lightbox-thumbs');

  if (img) img.src = getOptimizedImageUrl(src, 1400);
  if (counter) counter.textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
  if (origLink) origLink.href = src;

  const hasMany = lightboxImages.length > 1;
  prevBtn?.classList.toggle('hidden', !hasMany);
  nextBtn?.classList.toggle('hidden', !hasMany);

  if (thumbs) {
    thumbs.innerHTML = hasMany ? lightboxImages.map((url, idx) => `
      <button type="button" onclick="setLightboxIndex(${idx})" class="w-14 h-10 rounded-lg overflow-hidden border shrink-0 transition ${idx === lightboxIndex ? 'border-white ring-2 ring-white/40 scale-105' : 'border-white/15 opacity-60 hover:opacity-100'}">
        <img src="${escapeHtml(getOptimizedImageUrl(url, 160))}" loading="lazy" decoding="async" alt="" class="w-full h-full object-cover" />
      </button>
    `).join('') : '';
  }
}

function setLightboxIndex(idx) {
  if (!lightboxImages.length) return;
  lightboxIndex = (idx + lightboxImages.length) % lightboxImages.length;
  renderLightboxFrame();
}

function stepLightbox(delta) {
  setLightboxIndex(lightboxIndex + delta);
}

function closeLightbox() {
  const overlay = document.getElementById('portfolio-lightbox');
  if (!overlay) return;
  const img = document.getElementById('lightbox-img');
  if (img) img.src = '';
  const thumbs = document.getElementById('lightbox-thumbs');
  if (thumbs) thumbs.innerHTML = '';
  overlay.classList.add('hidden');
  overlay.classList.remove('flex');
}

function openCurrentModalLightbox(startIndex = 0) {
  const item = loadedItems.find(i => String(i.id) === String(currentPostId));
  const images = item ? parseItemImages(item.image_url) : [];
  openLightbox(images, startIndex);
}

async function openModal(id, updateUrl = true) {
  let item = loadedItems.find(i => String(i.id) === String(id));
  if (!item) {
    try {
      const token = getAdminToken();
      const res = await fetch(`/api/items?id=${encodeURIComponent(id)}`, token ? { headers: { 'Authorization': `Bearer ${token}` } } : undefined);
      if (res.ok) {
        const data = await res.json();
        item = data.item || (Array.isArray(data.items) ? data.items[0] : null);
        if (item) loadedItems.push(item);
      }
    } catch {}
  }
  if (!item) return;

  currentPostId = item.id;
  document.getElementById('modal-category').textContent = item.category;
  document.getElementById('modal-title').textContent = item.title;
  document.getElementById('modal-date').textContent = formatEntryDateLabel(item.date || '');
  document.getElementById('modal-body').textContent = item.content || item.summary;
  document.getElementById('open-full-page-btn').href = `post.html?id=${encodeURIComponent(item.id)}`;

  const images = parseItemImages(item.image_url);
  const photoPositions = parsePhotoPositions(item.cover_position, images.length);
  const coverPos = photoPositions[0] || 'center center';
  const imgWrap = document.getElementById('modal-image-wrap');
  const modalImg = document.getElementById('modal-image');
  if (images.length > 0 && imgWrap && modalImg) {
    modalImg.src = getOptimizedImageUrl(images[0], 1000);
    modalImg.loading = 'eager';
    modalImg.decoding = 'async';
    modalImg.alt = item.title || '';
    modalImg.style.objectPosition = coverPos;
    modalImg.onerror = () => imgWrap.classList.add('hidden');
    modalImg.classList.add('cursor-zoom-in');
    modalImg.onclick = (ev) => { ev.stopPropagation(); openLightbox(images, 0); };
    imgWrap.classList.remove('hidden');
  } else if (imgWrap) {
    imgWrap.classList.add('hidden');
  }

  const galleryWrap = document.getElementById('modal-gallery-wrap');
  const galleryGrid = document.getElementById('modal-gallery-grid');
  if (galleryWrap && galleryGrid) {
    if (images.length > 1) {
      galleryGrid.innerHTML = images.slice(1).map((url, idx) => `
        <button type="button" onclick="openCurrentModalLightbox(${idx + 1})" class="block rounded-2xl overflow-hidden border border-white/10 aspect-video group bg-slate-900 cursor-zoom-in">
          <img src="${escapeHtml(getOptimizedImageUrl(url, 480))}" loading="lazy" decoding="async" alt="${escapeHtml(item.title)}" onerror="this.closest('button')?.classList.add('hidden')" style="object-position: ${escapeHtml(photoPositions[idx + 1] || 'center center')};" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
        </button>
      `).join('');
      galleryWrap.classList.remove('hidden');
    } else {
      galleryGrid.innerHTML = '';
      galleryWrap.classList.add('hidden');
    }
  }

  const linkWrap = document.getElementById('modal-link-wrap');
  const itemLinks = parseItemLinks(item).filter(l => isSafeUrl(l.url));
  if (linkWrap && itemLinks.length > 0) {
    const defaultLbl = getDefaultLinkLabel(item.category);
    const linkStyle = colorStyles[getCategoryAccent(item.category)] || colorStyles.rose;
    const btnCls = linkStyle.btn || colorStyles.rose.btn;
    linkWrap.innerHTML = itemLinks.map(l => {
      const lbl = l.label || defaultLbl;
      return `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full ${btnCls} font-semibold text-xs transition">${escapeHtml(lbl)} ${ARROW_UP_RIGHT_SVG}</a>`;
    }).join('');
    linkWrap.classList.remove('hidden');
  } else {
    linkWrap?.classList.add('hidden');
  }

  const modal = document.getElementById('article-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  if (updateUrl) history.pushState({ postId: item.id }, '', `?post=${encodeURIComponent(item.id)}`);
}

function closeModal(updateUrl = true) {
  closeLightbox();
  const modal = document.getElementById('article-modal');
  if (!modal) return;
  const modalImg = document.getElementById('modal-image');
  if (modalImg) modalImg.src = '';
  const galleryGrid = document.getElementById('modal-gallery-grid');
  if (galleryGrid) galleryGrid.innerHTML = '';
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.style.overflow = '';
  currentPostId = null;
  if (updateUrl) history.pushState({}, '', window.location.pathname);
}

function copyPostLink() {
  if (!currentPostId) return;
  navigator.clipboard?.writeText(`${window.location.origin}/post.html?id=${encodeURIComponent(currentPostId)}`);
  const btn = document.getElementById('copy-link-btn');
  if (!btn) return;
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy Link'; }, 2000);
}

window.addEventListener('popstate', () => {
  const postId = new URLSearchParams(window.location.search).get('post');
  if (postId) openModal(postId, false);
  else closeModal(false);
});

document.addEventListener('DOMContentLoaded', () => {
  checkAdminState();
  if (!profileAppliedOnce) {
    applyHeroHudToDom();
    renderAllAvatarSlots();
  }
  if (window.location.search.includes('admin') && !getAdminToken()) openAdminLogin();
  const modal = document.getElementById('article-modal');
  if (modal) modal.addEventListener('click', e => { if (e.target.id === 'article-modal') closeModal(); });
});