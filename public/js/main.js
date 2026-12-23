let loadedItems = [];
let currentPostId = null;
let currentProfile = {};
let activeContainerId = 'highlights-grid';
let activeCategoryFilter = 'all';
let activeLimit = 6;
const registeredGrids = new Map();
const uploadingAvatarSlots = new Set();

const DEFAULT_HERO_AVATAR = 'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png';

const AVATAR_META = {
  hero: {
    label: 'Hero Portrait',
    sub: 'Main landing visual',
    theme: 'rose',
    number: '00',
    defaultUrl: DEFAULT_HERO_AVATAR,
    hint: 'Transparent cutout PNG or looping MP4/WebM'
  },
  academics: {
    label: 'Academics Avatar',
    sub: 'Engineering & Projects',
    theme: 'rose',
    number: '01',
    defaultUrl: '',
    hint: 'Degree coat, blazer, or tech visual'
  },
  sports: {
    label: 'Sports Avatar',
    sub: 'Volleyball & Athletics',
    theme: 'cyan',
    number: '02',
    defaultUrl: '',
    hint: 'Jersey portrait or volleyball loop'
  },
  creative: {
    label: 'Creative Avatar',
    sub: 'Music, Stage & Volunteering',
    theme: 'amber',
    number: '03',
    defaultUrl: '',
    hint: 'Vocal, acoustic, or stage visual'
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
    badge: '03 • Arts & Community',
    title: 'Creative & Volunteering',
    desc: 'Vocals, live audio, drama & outreach.',
    link: '#section-creative',
    color: 'amber'
  }
];

const colorStyles = {
  blue:    { badge: 'text-sky-300',     dot: 'bg-sky-400',     themeClass: 'theme-cyan',  pill: 'bg-sky-500/15 text-sky-300 border-sky-400/25',       text: 'text-sky-300',     hoverText: 'group-hover:text-sky-300' },
  cyan:    { badge: 'text-cyan-300',    dot: 'bg-cyan-400',    themeClass: 'theme-cyan',  pill: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25',    text: 'text-cyan-300',    hoverText: 'group-hover:text-cyan-300' },
  amber:   { badge: 'text-amber-300',   dot: 'bg-amber-400',   themeClass: 'theme-amber', pill: 'bg-amber-500/15 text-amber-300 border-amber-400/25', text: 'text-amber-300',   hoverText: 'group-hover:text-amber-300' },
  purple:  { badge: 'text-purple-300',  dot: 'bg-purple-400',  themeClass: 'theme-rose',  pill: 'bg-purple-500/15 text-purple-300 border-purple-400/25', text: 'text-purple-300', hoverText: 'group-hover:text-purple-300' },
  emerald: { badge: 'text-emerald-300', dot: 'bg-emerald-400', themeClass: 'theme-cyan',  pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25', text: 'text-emerald-300', hoverText: 'group-hover:text-emerald-300' },
  rose:    { badge: 'text-rose-300',    dot: 'bg-rose-500',    themeClass: 'theme-rose',  pill: 'bg-rose-500/15 text-rose-300 border-rose-400/25',    text: 'text-rose-300',    hoverText: 'group-hover:text-rose-300' }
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

function isVideoUrl(url = '') {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  return /\/video\/upload\//i.test(trimmed) || /\.(mp4|webm)(?:[?#].*)?$/i.test(trimmed);
}

function getHeroAvatarEl() {
  return document.getElementById('hero-portrait') || document.getElementById('hero-avatar');
}

function getCategoryAccent(category = '', fallbackAccent = '') {
  if (fallbackAccent && colorStyles[fallbackAccent]) return fallbackAccent;
  const key = String(category || '').toLowerCase();
  if (key.includes('sport')) return 'cyan';
  if (key.includes('creative')) return 'amber';
  if (key.includes('blog')) return 'purple';
  return 'rose';
}

// ================= ADMIN AUTH & IN-PLACE MODE =================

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
    renderAllAvatarSlots();
    await reloadAllGrids();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

function adminLogout() {
  localStorage.removeItem('cs_admin_token');
  checkAdminState();
  renderAllAvatarSlots();
  reloadAllGrids();
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'L' || e.key === 'l')) {
    e.preventDefault();
    openAdminLogin();
  }
});

// ================= DYNAMIC PERSPECTIVES, STATS, LINKS & AVATARS =================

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
  let parsedAvatars = {};

  if (currentProfile && currentProfile.perspectives) {
    try {
      const parsed = JSON.parse(currentProfile.perspectives);
      if (Array.isArray(parsed) && parsed.length > 0) {
        boxes = parsed;
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.boxes) && parsed.boxes.length > 0) boxes = parsed.boxes;
        if (Array.isArray(parsed.stats) && parsed.stats.length > 0) stats = parsed.stats;
        if (Array.isArray(parsed.links)) links = parsed.links;
        if (parsed.avatars && typeof parsed.avatars === 'object') parsedAvatars = parsed.avatars;
      }
    } catch {}
  }

  const avatars = {
    hero: String(parsedAvatars.hero || currentProfile.avatar_url || DEFAULT_HERO_AVATAR).trim(),
    academics: String(parsedAvatars.academics || '').trim(),
    sports: String(parsedAvatars.sports || '').trim(),
    creative: String(parsedAvatars.creative || '').trim()
  };

  return { boxes, stats, links, avatars };
}

function resolveHomeJumpLink(rawLink = '') {
  const link = String(rawLink || '').trim();
  const sectionMap = {
    'academics.html': '#section-academics',
    'sports.html': '#section-sports',
    'creative.html': '#section-creative'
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
  return `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(alt)}" class="avatar-media-img ${extraClass}" />`;
}

function renderHeroAvatarMedia(url) {
  const mediaWrap = document.getElementById('hero-avatar-media');
  const existingEl = getHeroAvatarEl();
  const finalUrl = url || DEFAULT_HERO_AVATAR;

  if (mediaWrap) {
    if (isVideoUrl(finalUrl)) {
      mediaWrap.innerHTML = `<video id="hero-portrait" src="${escapeHtml(finalUrl)}" autoplay loop muted playsinline preload="metadata" aria-label="Chethiya Senarathna" class="avatar-media-video h-full w-auto"></video>`;
    } else {
      mediaWrap.innerHTML = `<img id="hero-portrait" src="${escapeHtml(finalUrl)}" alt="Chethiya Senarathna" class="hero-portrait-img avatar-media-img h-full w-auto object-contain object-bottom" />`;
    }
  } else if (existingEl && existingEl.tagName === 'IMG' && !isVideoUrl(finalUrl)) {
    existingEl.src = finalUrl;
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

  const adminBar = isAdmin ? `
    <div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950/88 backdrop-blur-md border border-white/20 shadow-xl whitespace-nowrap">
      <label for="${inputId}" class="cursor-pointer px-3 py-1 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition">
        ${isBusy ? 'Uploading...' : (url ? 'Change' : 'Upload')}
      </label>
      ${url ? `
        <button type="button" onclick="resetAvatarForSlot('${slotKey}')" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/15 hover:bg-red-500/30 text-red-300 transition">
          Reset
        </button>
      ` : ''}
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
  renderHeroAvatarMedia(avatars.hero);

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
      color: 'hover:text-white hover:bg-white/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`
    };
  }
  if (key.includes('linkedin')) {
    return {
      color: 'hover:text-sky-400 hover:bg-sky-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`
    };
  }
  if (key.includes('youtube') || key.includes('youtu.be')) {
    return {
      color: 'hover:text-red-400 hover:bg-red-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`
    };
  }
  if (key.includes('spotify')) {
    return {
      color: 'hover:text-emerald-400 hover:bg-emerald-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>`
    };
  }
  if (key.includes('instagram')) {
    return {
      color: 'hover:text-pink-400 hover:bg-pink-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>`
    };
  }
  if (key.includes('facebook') || key.includes('fb.com')) {
    return {
      color: 'hover:text-blue-400 hover:bg-blue-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z"/></svg>`
    };
  }
  if (key.includes('twitter') || key.includes('x.com')) {
    return {
      color: 'hover:text-white hover:bg-white/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`
    };
  }
  if (key.includes('whatsapp') || key.includes('wa.me')) {
    return {
      color: 'hover:text-emerald-400 hover:bg-emerald-500/15',
      svg: `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z"/></svg>`
    };
  }
  return {
    color: 'hover:text-cyan-300 hover:bg-cyan-500/15',
    svg: `<svg class="w-4 h-4 fill-none stroke-current stroke-2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`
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

  if (v1Dock && Array.isArray(links) && links.length > 0) {
    const frag = document.createDocumentFragment();
    links.forEach(l => {
      if (!l || !l.label || !l.url || !/^(https?:\/\/|mailto:)/i.test(l.url.trim())) return;
      const a = document.createElement('a');
      a.href = l.url.trim();
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'px-3 py-1.5 rounded-full text-xs font-medium text-slate-200 whitespace-nowrap';
      a.textContent = l.label.trim();
      frag.appendChild(a);
    });
    if (frag.childNodes.length > 0) {
      v1Dock.innerHTML = '';
      v1Dock.appendChild(frag);
    }
  }

  if (!links || links.length === 0) {
    if (desktopDock) desktopDock.style.display = 'none';
    if (mobileDock) mobileDock.style.display = 'none';
    return;
  }

  if (desktopDock) {
    desktopDock.style.display = '';
    desktopDock.innerHTML = links.map(l => {
      const icon = getSocialPlatformIcon(l.label, l.url);
      return `
        <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(l.label)}"
           class="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 ${icon.color} transition-all duration-200 relative group">
          ${icon.svg}
          <span class="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-12 px-2.5 py-1 rounded-lg bg-slate-900/95 border border-white/15 text-[11px] font-medium text-white whitespace-nowrap shadow-lg">
            ${escapeHtml(l.label)} ↗
          </span>
        </a>
      `;
    }).join('');
  }

  if (mobileDock) {
    mobileDock.style.display = '';
    mobileDock.innerHTML = links.map(l => {
      const icon = getSocialPlatformIcon(l.label, l.url);
      return `
        <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(l.label)}"
           class="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 ${icon.color} transition-all duration-200">
          ${icon.svg}
        </a>
      `;
    }).join('');
  }
}

window.addEventListener('resize', () => {
  const { links } = getBentoData();
  adjustMobileAvatarSize(links ? links.length : 0);
});

// Compact EXPLORE Jump Strip (auto-scrolls smoothly to Home sections)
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
      <a href="${escapeHtml(resolvedLink)}"
         ${isAnchor ? `data-jump-target="${escapeHtml(resolvedLink)}"` : ''}
         class="explore-chip ${st.themeClass} rounded-2xl px-5 py-4 flex items-center justify-between gap-4 group">
        <div class="min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <span class="w-1.5 h-1.5 rounded-full ${st.dot}"></span>
            <span class="text-[10px] uppercase tracking-[0.2em] font-semibold ${st.badge} truncate">${escapeHtml(box.badge)}</span>
          </div>
          <h3 class="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">${escapeHtml(box.title)}</h3>
          <p class="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-1">${escapeHtml(box.desc)}</p>
        </div>
        <span class="shrink-0 w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xs text-slate-300 group-hover:bg-white group-hover:text-slate-950 transition">
          ${isAnchor ? '↓' : '↗'}
        </span>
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
    <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-slate-300 hover:text-white transition whitespace-nowrap">${escapeHtml(l.label)} ↗</a>
  `).join('');

  grid.className = 'space-y-3 w-full';
  grid.innerHTML = `
    <div class="grid ${colsClass} gap-3.5 w-full">
      ${cardsHtml}
    </div>
    <div class="glass-pill rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <span id="hero-location" class="text-[11px] text-cyan-300 font-medium mr-1">${escapeHtml(currentProfile.location || 'Colombo / Moratuwa, LK')}</span>
        ${statsHtml}
      </div>
      <div class="flex flex-wrap items-center gap-3.5">
        ${linksHtml}
      </div>
    </div>
  `;

  // Smooth jump scroll + guarantee target section animation settles
  grid.querySelectorAll('[data-jump-target]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const targetSel = anchor.dataset.jumpTarget;
      const targetEl = document.querySelector(targetSel);
      if (!targetEl) return;
      e.preventDefault();
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', targetSel);
      if (typeof window.settleSeqSection === 'function') {
        setTimeout(() => window.settleSeqSection(targetEl), 550);
      }
    });
  });

  renderFloatingSocialDock();
}

// --- Editor Functions for Avatars (inside Edit Intro modal) ---

function renderAvatarsEditorList() {
  const container = document.getElementById('avatars-editor-list');
  if (!container) return;

  const { avatars } = getBentoData();
  const isAdmin = Boolean(getAdminToken());

  container.innerHTML = Object.keys(AVATAR_META).map(slotKey => {
    const meta = AVATAR_META[slotKey];
    const url = avatars[slotKey] || '';
    const isBusy = uploadingAvatarSlots.has(slotKey);
    const isCustomHero = slotKey === 'hero' && url && url !== DEFAULT_HERO_AVATAR;
    const canReset = slotKey === 'hero' ? isCustomHero : Boolean(url);
    const inputId = `modal-avatar-input-${slotKey}`;
    const previewHtml = url
      ? (isVideoUrl(url)
          ? `<video src="${escapeHtml(url)}" autoplay loop muted playsinline class="w-full h-full object-cover"></video>`
          : `<img src="${escapeHtml(url)}" alt="${escapeHtml(meta.label)}" class="w-full h-full object-contain object-bottom" />`)
      : `<span class="text-[11px] text-slate-500 font-medium">No media yet</span>`;

    return `
      <div class="p-3 rounded-2xl bg-slate-900/80 border border-white/15 flex items-center gap-3">
        <div class="w-16 h-20 rounded-xl bg-black/50 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
          ${previewHtml}
        </div>
        <div class="min-w-0 flex-1 space-y-1.5">
          <div>
            <p class="text-xs font-semibold text-white truncate">${escapeHtml(meta.label)}</p>
            <p class="text-[10px] text-slate-400 truncate">${escapeHtml(url ? (isVideoUrl(url) ? 'Video loop' : 'Image / GIF') : meta.sub)}</p>
          </div>
          <div class="flex items-center gap-1.5">
            <label for="${inputId}" class="cursor-pointer px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-600/90 hover:bg-rose-500 text-white transition ${!isAdmin ? 'pointer-events-none opacity-50' : ''}">
              ${isBusy ? 'Uploading...' : (url ? 'Change' : 'Upload')}
            </label>
            ${canReset ? `
              <button type="button" onclick="resetAvatarForSlot('${slotKey}')" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-full text-[11px] bg-white/10 hover:bg-red-500/25 text-slate-200 hover:text-red-300 transition">
                Reset
              </button>
            ` : ''}
          </div>
          <input id="${inputId}" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm" onchange="handleAvatarFileInput('${slotKey}', this)" class="hidden" />
        </div>
      </div>
    `;
  }).join('');
}

// --- Editor Functions for Links ---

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
  const rows = document.querySelectorAll('.link-editor-row');
  return Array.from(rows).map(row => ({
    label: row.querySelector('.l-label').value.trim(),
    url: row.querySelector('.l-url').value.trim()
  })).filter(l => l.label && l.url);
}

// --- Editor Functions for Stats ---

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
  if (rows.length <= 1) {
    alert('At least one stat is required.');
    return;
  }
  btn.closest('.stat-editor-row').remove();
}

function collectStatsFromEditor() {
  const rows = document.querySelectorAll('.stat-editor-row');
  return Array.from(rows).map(row => ({
    val: row.querySelector('.s-val').value.trim(),
    lbl: row.querySelector('.s-lbl').value.trim()
  }));
}

// --- Editor Functions for Perspective Boxes ---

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
        <input type="text" placeholder="Badge (e.g. 01 • Tech)" value="${escapeHtml(box.badge || '')}" class="p-badge px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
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
  current.push({
    badge: 'New Space',
    title: 'New Perspective',
    desc: 'Short description about this area.',
    link: '#section-academics',
    color: 'emerald'
  });
  renderPerspectivesEditorList(current);
}

function removePerspectiveBoxField(btn) {
  const rows = document.querySelectorAll('.perspective-editor-row');
  if (rows.length <= 1) {
    alert('At least one perspective box is required.');
    return;
  }
  btn.closest('.perspective-editor-row').remove();
}

function collectPerspectivesFromEditor() {
  const rows = document.querySelectorAll('.perspective-editor-row');
  return Array.from(rows).map(row => ({
    badge: row.querySelector('.p-badge').value.trim(),
    color: row.querySelector('.p-color').value,
    title: row.querySelector('.p-title').value.trim(),
    link: row.querySelector('.p-link').value.trim(),
    desc: row.querySelector('.p-desc').value.trim()
  }));
}

// ================= HOME PROFILE & AVATAR CUSTOMIZER =================

function buildProfilePayload(overrides = {}) {
  const { boxes, stats, links, avatars } = getBentoData();
  const mergedBoxes = overrides.boxes || boxes;
  const mergedStats = overrides.stats || stats;
  const mergedLinks = overrides.links || links;
  const mergedAvatars = { ...avatars, ...(overrides.avatars || {}) };

  const locEl = document.getElementById('hero-location');
  const mailEl = document.getElementById('hero-email');
  const heroEmail = currentProfile.email || (mailEl?.href || '').replace('mailto:', '') || '';

  return {
    avatar_url: mergedAvatars.hero || DEFAULT_HERO_AVATAR,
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
    perspectives: JSON.stringify({
      boxes: mergedBoxes,
      stats: mergedStats,
      links: mergedLinks,
      avatars: mergedAvatars
    })
  };
}

async function loadProfileData() {
  try {
    const res = await fetch('/api/profile');
    if (res.ok) {
      const p = await res.json();
      if (p && Object.keys(p).length > 0) {
        currentProfile = p;
      }
    }
  } catch {}

  if (currentProfile.badge && document.getElementById('hero-badge')) {
    document.getElementById('hero-badge').textContent = currentProfile.badge;
  }
  if (currentProfile.name && document.getElementById('hero-name')) {
    document.getElementById('hero-name').textContent = currentProfile.name;
  }
  if (currentProfile.bio && document.getElementById('hero-bio')) {
    document.getElementById('hero-bio').textContent = currentProfile.bio;
  }
  if (currentProfile.email && document.getElementById('hero-email')) {
    document.getElementById('hero-email').href = `mailto:${currentProfile.email}`;
  }

  const cvBtn = document.getElementById('hero-cv-btn');
  if (cvBtn && currentProfile.cv_url && isSafeUrl(currentProfile.cv_url)) {
    cvBtn.href = currentProfile.cv_url;
    cvBtn.classList.remove('hidden');
  }

  renderAllAvatarSlots();
  renderPerspectivesBento();
  renderFloatingSocialDock();
}

function openProfileEditor() {
  const { boxes, stats, links } = getBentoData();
  const locEl = document.getElementById('hero-location');
  const mailEl = document.getElementById('hero-email');

  document.getElementById('edit-badge').value = currentProfile.badge || document.getElementById('hero-badge')?.textContent.trim() || '';
  document.getElementById('edit-name').value = currentProfile.name || document.getElementById('hero-name')?.textContent.trim() || '';
  document.getElementById('edit-bio').value = currentProfile.bio || document.getElementById('hero-bio')?.textContent.trim() || '';
  document.getElementById('edit-location').value = currentProfile.location || locEl?.textContent.trim() || 'Colombo / Moratuwa, LK';
  document.getElementById('edit-email').value = currentProfile.email || (mailEl?.href || '').replace('mailto:', '') || '';
  document.getElementById('edit-cv-file').value = '';
  document.getElementById('current-cv-status').textContent = currentProfile.cv_url ? '✓ Current CV uploaded' : 'No CV uploaded yet';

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
    const folder = slotKey === 'hero' ? 'profile' : 'avatars';
    const mediaUrl = await uploadImageToR2(file, folder);

    const payload = buildProfilePayload({
      avatars: { [slotKey]: mediaUrl }
    });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getAdminToken()}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save avatar to database');

    currentProfile = payload;
  } catch (err) {
    alert('Error uploading avatar: ' + err.message);
  } finally {
    uploadingAvatarSlots.delete(slotKey);
    renderAllAvatarSlots();
    renderAvatarsEditorList();
    if (typeof ScrollTrigger !== 'undefined') {
      setTimeout(() => ScrollTrigger.refresh(), 120);
    }
  }
}

async function resetAvatarForSlot(slotKey) {
  const meta = AVATAR_META[slotKey];
  if (!meta) return;
  if (!confirm(`Reset ${meta.label}? Any custom uploaded file will be deleted from Cloudinary.`)) {
    return;
  }

  uploadingAvatarSlots.add(slotKey);
  renderAllAvatarSlots();
  renderAvatarsEditorList();

  try {
    const payload = buildProfilePayload({
      avatars: { [slotKey]: meta.defaultUrl }
    });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getAdminToken()}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to reset avatar');

    currentProfile = payload;
  } catch (err) {
    alert('Error resetting avatar: ' + err.message);
  } finally {
    uploadingAvatarSlots.delete(slotKey);
    renderAllAvatarSlots();
    renderAvatarsEditorList();
    if (typeof ScrollTrigger !== 'undefined') {
      setTimeout(() => ScrollTrigger.refresh(), 120);
    }
  }
}

async function uploadProfileAvatar(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  await uploadAvatarForSlot('hero', file);
}

async function saveProfileChanges(e) {
  e.preventDefault();
  const btn = document.getElementById('save-profile-btn');
  btn.textContent = 'Saving...';

  try {
    let cvUrl = currentProfile.cv_url || '';
    const cvFile = document.getElementById('edit-cv-file').files[0];
    if (cvFile) {
      btn.textContent = 'Uploading CV...';
      cvUrl = await uploadImageToR2(cvFile, 'cv');
    }

    const payload = buildProfilePayload({
      cv_url: cvUrl,
      badge: document.getElementById('edit-badge').value,
      name: document.getElementById('edit-name').value,
      bio: document.getElementById('edit-bio').value,
      location: document.getElementById('edit-location').value,
      email: document.getElementById('edit-email').value,
      boxes: collectPerspectivesFromEditor(),
      stats: collectStatsFromEditor(),
      links: collectLinksFromEditor()
    });

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getAdminToken()}`
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to save profile');
    await loadProfileData();
    closeProfileEditor();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.textContent = 'Save All Changes';
  }
}

// ================= ITEMS (PROJECTS, CERTIFICATES, SPORTS, ETC.) =================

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

  files.forEach(file => {
    editorPendingFiles.push({
      file,
      previewUrl: URL.createObjectURL(file),
      isCover: false
    });
  });

  event.target.value = '';
  renderEditorImagesPreview();
}

function renderEditorImagesPreview() {
  const wrap = document.getElementById('existing-images-preview');
  if (!wrap) return;

  const allItems = [
    ...editorExistingImages.map((url, idx) => ({ type: 'existing', index: idx, src: url })),
    ...editorPendingFiles.map((item, idx) => ({ type: 'pending', index: idx, src: item.previewUrl }))
  ];

  if (allItems.length === 0) {
    wrap.innerHTML = '';
    return;
  }

  wrap.innerHTML = allItems.map((item, globalIdx) => `
    <div class="relative rounded-xl overflow-hidden border ${globalIdx === 0 ? 'border-cyan-400 ring-2 ring-cyan-400/30' : 'border-white/15'} aspect-square group bg-slate-900">
      <img src="${escapeHtml(item.src)}" class="w-full h-full object-cover" />
      ${globalIdx === 0 ? `<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] font-bold">COVER</span>` : `
        <button type="button" onclick="setAsCoverItem('${item.type}', ${item.index})" title="Set as Cover" class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[9px] hover:bg-cyan-400 hover:text-slate-950 transition">★ Cover</button>
      `}
      <button type="button" onclick="removeEditorItem('${item.type}', ${item.index})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-500/90 text-white text-[10px] flex items-center justify-center">✕</button>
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
  if (type === 'existing') {
    editorExistingImages.splice(index, 1);
  } else {
    URL.revokeObjectURL(editorPendingFiles[index].previewUrl);
    editorPendingFiles.splice(index, 1);
  }
  renderEditorImagesPreview();
}

async function reloadAllGrids() {
  const entries = Array.from(registeredGrids.entries());
  if (entries.length === 0) {
    await loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit);
    return;
  }
  await Promise.all(
    entries.map(([id, cfg]) => loadPortfolioItems(id, cfg.category, cfg.limit, cfg.options || {}))
  );
}

async function loadPortfolioItems(containerId, category = 'all', limit = 50, options = {}) {
  activeContainerId = containerId;
  activeCategoryFilter = category;
  activeLimit = limit;

  const grid = document.getElementById(containerId);
  if (!grid) return;

  registeredGrids.set(containerId, { category, limit, options });

  const fetchLimit = category === 'all' ? limit : Math.max(limit * 5, 150);
  let items = [];

  try {
    const res = await fetch(`/api/items?limit=${fetchLimit}`);
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    items = data.items || [];

    if (category !== 'all') {
      const allowed = category.toLowerCase().split(',').map(c => c.trim());
      items = items.filter(i => allowed.includes(String(i.category || '').toLowerCase()));
    }
    items = items.slice(0, limit);
  } catch {
    items = [];
  }

  // Merge into loadedItems without wiping items from other grids on index.html
  const byId = new Map(loadedItems.map(i => [String(i.id), i]));
  items.forEach(i => byId.set(String(i.id), i));
  loadedItems = Array.from(byId.values());

  const isAdmin = Boolean(getAdminToken());
  const sectionAccent = colorStyles[options.accent] ? options.accent : '';

  const buildViewAllCard = () => {
    if (!options.viewAllHref) return '';
    const ctaAccentKey = sectionAccent || 'rose';
    const ctaStyle = colorStyles[ctaAccentKey] || colorStyles.rose;
    const label = options.viewAllLabel || 'View All';
    const sub = options.viewAllSub || 'Explore the full archive';

    return `
      <a href="${escapeHtml(options.viewAllHref)}" class="view-all-card ${ctaStyle.themeClass} p-6 flex flex-col justify-between group">
        <div class="flex items-center justify-between">
          <span class="px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.2em] ${ctaStyle.pill} border">Full Page</span>
          <span class="w-10 h-10 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-white text-sm group-hover:bg-white group-hover:text-slate-950 transition">→</span>
        </div>
        <div class="mt-8">
          <h3 class="font-hero-display text-2xl text-white tracking-wide">${escapeHtml(label)}</h3>
          <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">${escapeHtml(sub)}</p>
        </div>
      </a>
    `;
  };

  if (items.length === 0) {
    const emptyAccentKey = sectionAccent || 'rose';
    const emptyStyle = colorStyles[emptyAccentKey] || colorStyles.rose;
    const defaultAddCategory = options.addCategory || (category !== 'all' ? category.split(',')[0].trim() : 'Projects');
    const emptySpan = options.viewAllHref ? 'sm:col-span-1 xl:col-span-2' : 'col-span-full';

    grid.innerHTML = `
      <div class="empty-state-card liquid-glass ${emptyStyle.themeClass} rounded-3xl p-8 flex flex-col items-center justify-center text-center min-h-[220px] ${emptySpan}">
        <p class="text-sm text-slate-300 font-medium">${escapeHtml(options.emptyLabel || 'No entries added here yet.')}</p>
        ${isAdmin ? `
          <button type="button" onclick="openItemEditor(null, '${escapeHtml(defaultAddCategory)}')" class="mt-4 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition">
            + Add First Entry
          </button>
        ` : `<p class="text-xs text-slate-500 mt-1">New stories will appear here soon.</p>`}
      </div>
      ${buildViewAllCard()}
    `;

    if (typeof window.onPortfolioGridRendered === 'function') {
      window.onPortfolioGridRendered(containerId, grid);
    }
    return;
  }

  const cardsHtml = items.map(item => {
    const images = parseItemImages(item.image_url);
    const coverImg = images[0] || '';
    const extraCount = images.length > 1 ? images.length - 1 : 0;
    const accentKey = getCategoryAccent(item.category, sectionAccent);
    const st = colorStyles[accentKey] || colorStyles.rose;

    return `
      <article onclick="openModal('${escapeHtml(item.id)}')" class="liquid-glass ${st.themeClass} rounded-3xl p-5 cursor-pointer flex flex-col justify-between group reveal relative">
        ${isAdmin ? `
          <div onclick="event.stopPropagation()" class="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
            <button onclick="openItemEditor('${escapeHtml(item.id)}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/95 text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500/20">✏️ Edit</button>
            <button onclick="deletePortfolioItem('${escapeHtml(item.id)}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/95 text-red-300 border border-red-400/30 hover:bg-red-500/20">🗑️</button>
          </div>
        ` : ''}
        <div>
          ${coverImg ? `
            <div class="mb-3.5 rounded-2xl overflow-hidden h-40 border border-white/10 relative">
              <img src="${escapeHtml(coverImg)}" alt="${escapeHtml(item.title)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500">
              ${extraCount > 0 ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/80 backdrop-blur-md text-white border border-white/15">+${extraCount}</span>` : ''}
            </div>
          ` : ''}
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${st.pill}">${escapeHtml(item.category)}</span>
            <span class="text-[11px] text-slate-400 truncate">${escapeHtml(item.date || '')}</span>
          </div>
          <h3 class="font-display text-base sm:text-lg font-bold text-white ${st.hoverText} transition mb-1.5 line-clamp-2">${escapeHtml(item.title)}</h3>
          <p class="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">${escapeHtml(item.summary)}</p>
        </div>
        <div class="mt-4 text-xs font-medium ${st.text} flex items-center gap-1">
          Read story <span class="group-hover:translate-x-1 transition-transform">→</span>
        </div>
      </article>
    `;
  }).join('');

  grid.innerHTML = cardsHtml + buildViewAllCard();

  if (typeof window.onPortfolioGridRendered === 'function') {
    window.onPortfolioGridRendered(containerId, grid);
  }

  const params = new URLSearchParams(window.location.search);
  const postId = params.get('post');
  if (postId && !currentPostId) openModal(postId, false);
}

// Replayable scroll reveal for full-list subpages (never hides already visible cards)
function bindSubpageGridReveal(gridId) {
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger);

  const grid = document.getElementById(gridId);
  if (!grid) return;

  const runReveal = () => {
    const cards = Array.from(grid.children).filter(el => el.tagName === 'ARTICLE');
    if (!cards.length) return;

    if (Array.isArray(grid._stBatch)) {
      grid._stBatch.forEach(t => t.kill());
    }
    grid._stBatch = [];

    const foldY = window.innerHeight * 0.96;
    const visibleNow = [];
    const belowFold = [];

    cards.forEach(card => {
      gsap.killTweensOf(card);
      if (card.getBoundingClientRect().top < foldY) {
        visibleNow.push(card);
      } else {
        belowFold.push(card);
      }
    });

    if (visibleNow.length) {
      gsap.set(visibleNow, { opacity: 1, y: 0, clearProps: 'transform' });
    }

    if (belowFold.length) {
      gsap.set(belowFold, { opacity: 0, y: 26 });
      const batch = ScrollTrigger.batch(belowFold, {
        start: 'top 93%',
        onEnter: (els) => {
          gsap.to(els, {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.06,
            ease: 'power2.out',
            overwrite: true,
            clearProps: 'transform'
          });
        },
        onEnterBack: (els) => {
          gsap.to(els, {
            opacity: 1,
            y: 0,
            duration: 0.4,
            stagger: 0.05,
            ease: 'power2.out',
            overwrite: true,
            clearProps: 'transform'
          });
        },
        onLeaveBack: (els) => {
          gsap.killTweensOf(els);
          gsap.set(els, { opacity: 0, y: 26 });
        }
      });
      grid._stBatch = Array.isArray(batch) ? batch : [batch];
    }

    ScrollTrigger.refresh();
  };

  if (grid._revealObserver) grid._revealObserver.disconnect();
  let timer = null;
  grid._revealObserver = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(runReveal, 30);
  });
  grid._revealObserver.observe(grid, { childList: true });
  runReveal();
}

// Reusable entrance animation for Subpage Split Heroes (used in Step 2)
function initSubpageHeroAnimation() {
  if (typeof gsap === 'undefined') return;
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  const titleEl = document.querySelector('.subpage-hero-title');
  const lineEl = document.querySelector('.subpage-hero-line');
  const avatarEl = document.querySelector('.subpage-avatar-stage');
  const filterEl = document.querySelector('.subpage-filters');

  if (titleEl) tl.fromTo(titleEl, { x: -60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7 }, 0.05);
  if (lineEl) tl.fromTo(lineEl, { scaleX: 0 }, { scaleX: 1, duration: 0.65, transformOrigin: 'left center' }, 0.2);
  if (avatarEl) tl.fromTo(avatarEl, { x: 50, opacity: 0, scale: 0.96 }, { x: 0, opacity: 1, scale: 1, duration: 0.75 }, 0.12);
  if (filterEl) tl.fromTo(filterEl, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 0.3);
}

function openItemEditor(editId = null, defaultCategory = null) {
  const modal = document.getElementById('item-editor-modal');
  const heading = document.getElementById('item-editor-heading');
  const fileInput = document.getElementById('item-image-file');
  if (fileInput) fileInput.value = '';

  editorPendingFiles.forEach(p => URL.revokeObjectURL(p.previewUrl));
  editorPendingFiles = [];

  if (editId) {
    const item = loadedItems.find(i => String(i.id) === String(editId));
    if (!item) return;
    heading.textContent = 'Edit Entry';
    document.getElementById('item-id').value = item.id;
    document.getElementById('item-category').value = item.category;
    document.getElementById('item-date').value = item.date || '';
    document.getElementById('item-title').value = item.title;
    document.getElementById('item-summary').value = item.summary;
    document.getElementById('item-content').value = item.content || '';
    document.getElementById('item-image-url').value = item.image_url || '';
    document.getElementById('item-link').value = item.link || '';
    editorExistingImages = parseItemImages(item.image_url);
  } else {
    heading.textContent = 'Add New Entry';
    document.getElementById('item-id').value = '';
    if (defaultCategory) document.getElementById('item-category').value = defaultCategory;
    document.getElementById('item-date').value = '';
    document.getElementById('item-title').value = '';
    document.getElementById('item-summary').value = '';
    document.getElementById('item-content').value = '';
    document.getElementById('item-image-url').value = '';
    document.getElementById('item-link').value = '';
    editorExistingImages = [];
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
  const btn = document.getElementById('save-item-btn');
  btn.disabled = true;
  btn.textContent = 'Publishing...';

  try {
    const finalImages = [...editorExistingImages];
    const categoryFolder = document.getElementById('item-category').value.toLowerCase();

    for (let i = 0; i < editorPendingFiles.length; i++) {
      const pending = editorPendingFiles[i];
      btn.textContent = `Uploading photo ${i + 1} of ${editorPendingFiles.length}...`;
      const uploadedUrl = await uploadImageToR2(pending.file, categoryFolder);
      if (pending.isCover) {
        finalImages.unshift(uploadedUrl);
      } else {
        finalImages.push(uploadedUrl);
      }
    }

    const storedImageValue = finalImages.length === 0 ? ''
                           : finalImages.length === 1 ? finalImages[0]
                           : JSON.stringify(finalImages);

    const payload = {
      id: document.getElementById('item-id').value || null,
      category: document.getElementById('item-category').value,
      date: document.getElementById('item-date').value,
      title: document.getElementById('item-title').value,
      summary: document.getElementById('item-summary').value,
      content: document.getElementById('item-content').value,
      image_url: storedImageValue,
      link: document.getElementById('item-link').value
    };

    const res = await fetch('/api/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getAdminToken()}`
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to save entry');

    editorPendingFiles.forEach(p => URL.revokeObjectURL(p.previewUrl));
    editorPendingFiles = [];
    closeItemEditor();
    await reloadAllGrids();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Publish Entry';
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
    await reloadAllGrids();
  } catch (err) {
    alert(err.message);
  }
}

// ================= HYBRID MODAL =================

function openModal(id, updateUrl = true) {
  const item = loadedItems.find(i => String(i.id) === String(id));
  if (!item) return;

  currentPostId = item.id;
  document.getElementById('modal-category').textContent = item.category;
  document.getElementById('modal-title').textContent = item.title;
  document.getElementById('modal-date').textContent = item.date || '';
  document.getElementById('modal-body').textContent = item.content || item.summary;
  document.getElementById('open-full-page-btn').href = `post.html?id=${item.id}`;

  const images = parseItemImages(item.image_url);
  const imgWrap = document.getElementById('modal-image-wrap');
  if (images.length > 0) {
    document.getElementById('modal-image').src = images[0];
    imgWrap.classList.remove('hidden');
  } else {
    imgWrap.classList.add('hidden');
  }

  const galleryWrap = document.getElementById('modal-gallery-wrap');
  const galleryGrid = document.getElementById('modal-gallery-grid');
  if (galleryWrap && galleryGrid) {
    if (images.length > 1) {
      galleryGrid.innerHTML = images.slice(1).map(url => `
        <a href="${escapeHtml(url)}" target="_blank" class="block rounded-2xl overflow-hidden border border-white/10 aspect-video group bg-slate-900">
          <img src="${escapeHtml(url)}" alt="${escapeHtml(item.title)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
        </a>
      `).join('');
      galleryWrap.classList.remove('hidden');
    } else {
      galleryWrap.classList.add('hidden');
    }
  }

  const linkWrap = document.getElementById('modal-link-wrap');
  if (item.link) {
    document.getElementById('modal-external-link').href = item.link;
    linkWrap.classList.remove('hidden');
  } else {
    linkWrap.classList.add('hidden');
  }

  const modal = document.getElementById('article-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';

  if (updateUrl) history.pushState({ postId: item.id }, '', `?post=${item.id}`);
}

function closeModal(updateUrl = true) {
  const modal = document.getElementById('article-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.style.overflow = '';
  currentPostId = null;
  if (updateUrl) history.pushState({}, '', window.location.pathname);
}

function copyPostLink() {
  if (!currentPostId) return;
  const fullUrl = `${window.location.origin}/post.html?id=${currentPostId}`;
  navigator.clipboard?.writeText(fullUrl);
  const btn = document.getElementById('copy-link-btn');
  btn.textContent = 'Copied!';
  setTimeout(() => btn.textContent = 'Copy Link', 2000);
}

window.addEventListener('popstate', () => {
  const params = new URLSearchParams(window.location.search);
  const postId = params.get('post');
  if (postId) openModal(postId, false);
  else closeModal(false);
});

document.addEventListener('DOMContentLoaded', () => {
  checkAdminState();
  renderAllAvatarSlots();

  if (window.location.search.includes('admin') && !getAdminToken()) {
    openAdminLogin();
  }

  const modal = document.getElementById('article-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target.id === 'article-modal') closeModal();
    });
  }
});