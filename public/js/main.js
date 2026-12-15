let loadedItems = [];
let currentPostId = null;
let currentProfile = {};
let activeContainerId = 'highlights-grid';
let activeCategoryFilter = 'all';
let activeLimit = 6;

const fallbackItems = [
  {
    id: 'demo-1',
    category: 'Projects',
    title: 'Single-Sensor NILM Smart Energy Meter',
    summary: 'Raspberry Pi & SCT-013 CT clamp based Non-Intrusive Load Monitoring system with real-time Flask dashboard.',
    content: 'Designed and built a low-cost Single-Sensor Non-Intrusive Load Monitoring (NILM) system capable of disaggregating household appliance power signatures using an SCT-013 current transformer, ADS1115 16-bit ADC, and a Raspberry Pi.\n\nData is logged locally in SQLite and visualized through a lightweight Flask web dashboard.',
    date: '2026',
    link: ''
  },
  {
    id: 'demo-2',
    category: 'Creative',
    title: '1st Place — Inter-University Stage Drama',
    summary: 'Performed in the stage adaptation of R.K. Narayan’s The Vendor of Sweets, winning first place.',
    content: 'Collaborated with a 10-member university cast to bring R.K. Narayan’s classic novel The Vendor of Sweets to stage, securing 1st place at the inter-university drama competition.',
    date: 'Jan 2026',
    link: ''
  }
];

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
  document.getElementById('admin-password-input').focus();
}

function closeAdminLogin() {
  const modal = document.getElementById('admin-login-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  // Remove ?admin from URL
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
    loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

function adminLogout() {
  localStorage.removeItem('cs_admin_token');
  checkAdminState();
  loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit);
}

// Secret triggers: ?admin in URL OR Ctrl+Shift+L
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'L' || e.key === 'l')) {
    e.preventDefault();
    openAdminLogin();
  }
});

// ================= HOME PROFILE & AVATAR CUSTOMIZER =================

async function loadProfileData() {
  try {
    const res = await fetch('/api/profile');
    if (!res.ok) return;
    const p = await res.json();
    if (!p || Object.keys(p).length === 0) return;
    currentProfile = p;

    if (p.avatar_url && document.getElementById('hero-avatar')) document.getElementById('hero-avatar').src = p.avatar_url;
    if (p.badge && document.getElementById('hero-badge')) document.getElementById('hero-badge').textContent = p.badge;
    if (p.name && document.getElementById('hero-name')) document.getElementById('hero-name').textContent = p.name;
    if (p.bio && document.getElementById('hero-bio')) document.getElementById('hero-bio').textContent = p.bio;
    if (p.location && document.getElementById('hero-location')) document.getElementById('hero-location').textContent = p.location;
    if (p.academics_desc && document.getElementById('card-academics-desc')) document.getElementById('card-academics-desc').textContent = p.academics_desc;
    if (p.sports_desc && document.getElementById('card-sports-desc')) document.getElementById('card-sports-desc').textContent = p.sports_desc;
    if (p.creative_desc && document.getElementById('card-creative-desc')) document.getElementById('card-creative-desc').textContent = p.creative_desc;
    if (p.stat1_val) document.getElementById('stat1-val').textContent = p.stat1_val;
    if (p.stat1_lbl) document.getElementById('stat1-lbl').textContent = p.stat1_lbl;
    if (p.stat2_val) document.getElementById('stat2-val').textContent = p.stat2_val;
    if (p.stat2_lbl) document.getElementById('stat2-lbl').textContent = p.stat2_lbl;
    if (p.stat3_val) document.getElementById('stat3-val').textContent = p.stat3_val;
    if (p.stat3_lbl) document.getElementById('stat3-lbl').textContent = p.stat3_lbl;
    if (p.email) document.getElementById('hero-email').href = `mailto:${p.email}`;
    if (p.github) document.getElementById('hero-github').href = p.github;
    if (p.linkedin) document.getElementById('hero-linkedin').href = p.linkedin;

    const cvBtn = document.getElementById('hero-cv-btn');
    if (cvBtn && p.cv_url) {
      cvBtn.href = p.cv_url;
      cvBtn.classList.remove('hidden');
    }

  } catch (e) {}
}

function openProfileEditor() {
  document.getElementById('edit-badge').value = currentProfile.badge || document.getElementById('hero-badge').textContent;
  document.getElementById('edit-name').value = currentProfile.name || document.getElementById('hero-name').textContent;
  document.getElementById('edit-bio').value = currentProfile.bio || document.getElementById('hero-bio').textContent;
  document.getElementById('edit-stat1-val').value = currentProfile.stat1_val || document.getElementById('stat1-val').textContent;
  document.getElementById('edit-stat1-lbl').value = currentProfile.stat1_lbl || document.getElementById('stat1-lbl').textContent;
  document.getElementById('edit-stat2-val').value = currentProfile.stat2_val || document.getElementById('stat2-val').textContent;
  document.getElementById('edit-stat2-lbl').value = currentProfile.stat2_lbl || document.getElementById('stat2-lbl').textContent;
  document.getElementById('edit-stat3-val').value = currentProfile.stat3_val || document.getElementById('stat3-val').textContent;
  document.getElementById('edit-stat3-lbl').value = currentProfile.stat3_lbl || document.getElementById('stat3-lbl').textContent;
  document.getElementById('edit-academics-desc').value = currentProfile.academics_desc || document.getElementById('card-academics-desc').textContent;
  document.getElementById('edit-sports-desc').value = currentProfile.sports_desc || document.getElementById('card-sports-desc').textContent;
  document.getElementById('edit-creative-desc').value = currentProfile.creative_desc || document.getElementById('card-creative-desc').textContent;
  document.getElementById('edit-location').value = currentProfile.location || document.getElementById('hero-location').textContent;
  document.getElementById('edit-email').value = currentProfile.email || 'hello@chethiya.dev';
  document.getElementById('edit-github').value = currentProfile.github || 'https://github.com';
  document.getElementById('edit-linkedin').value = currentProfile.linkedin || 'https://linkedin.com';
  document.getElementById('edit-cv-file').value = '';
  document.getElementById('current-cv-status').textContent = currentProfile.cv_url ? '✓ Current CV uploaded' : 'No CV uploaded yet';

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

async function uploadProfileAvatar(event) {
  const file = event.target.files[0];
  if (!file) return;
  const avatarImg = document.getElementById('hero-avatar');
  try {
    avatarImg.style.opacity = '0.5';
    const imageUrl = await uploadImageToR2(file, 'profile');
    avatarImg.src = imageUrl;

    // දැනට screen එකේ තියෙන default texts ටිකත් එක්කම save කරනවා
    const updated = {
      avatar_url: imageUrl,
      badge: currentProfile.badge || document.getElementById('hero-badge').textContent.trim(),
      name: currentProfile.name || document.getElementById('hero-name').textContent.trim(),
      bio: currentProfile.bio || document.getElementById('hero-bio').textContent.trim(),
      location: currentProfile.location || document.getElementById('hero-location').textContent.trim(),
      stat1_val: currentProfile.stat1_val || document.getElementById('stat1-val').textContent.trim(),
      stat1_lbl: currentProfile.stat1_lbl || document.getElementById('stat1-lbl').textContent.trim(),
      stat2_val: currentProfile.stat2_val || document.getElementById('stat2-val').textContent.trim(),
      stat2_lbl: currentProfile.stat2_lbl || document.getElementById('stat2-lbl').textContent.trim(),
      stat3_val: currentProfile.stat3_val || document.getElementById('stat3-val').textContent.trim(),
      stat3_lbl: currentProfile.stat3_lbl || document.getElementById('stat3-lbl').textContent.trim(),
      academics_desc: currentProfile.academics_desc || document.getElementById('card-academics-desc').textContent.trim(),
      sports_desc: currentProfile.sports_desc || document.getElementById('card-sports-desc').textContent.trim(),
      creative_desc: currentProfile.creative_desc || document.getElementById('card-creative-desc').textContent.trim(),
      email: currentProfile.email || document.getElementById('hero-email').href.replace('mailto:', ''),
      github: currentProfile.github || document.getElementById('hero-github').href,
      linkedin: currentProfile.linkedin || document.getElementById('hero-linkedin').href,
    };

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getAdminToken()}`
      },
      body: JSON.stringify(updated)
    });
    if (!res.ok) throw new Error('Failed to save photo to database');
    currentProfile = updated;
  } catch (err) {
    alert('Error uploading photo: ' + err.message);
  } finally {
    avatarImg.style.opacity = '1';
  }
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

    const payload = {
      avatar_url: currentProfile.avatar_url || document.getElementById('hero-avatar').src,
      cv_url: cvUrl,
      badge: document.getElementById('edit-badge').value,
      name: document.getElementById('edit-name').value,
      bio: document.getElementById('edit-bio').value,
      stat1_val: document.getElementById('edit-stat1-val').value,
      stat1_lbl: document.getElementById('edit-stat1-lbl').value,
      stat2_val: document.getElementById('edit-stat2-val').value,
      stat2_lbl: document.getElementById('edit-stat2-lbl').value,
      stat3_val: document.getElementById('edit-stat3-val').value,
      stat3_lbl: document.getElementById('edit-stat3-lbl').value,
      academics_desc: document.getElementById('edit-academics-desc').value,
      sports_desc: document.getElementById('edit-sports-desc').value,
      creative_desc: document.getElementById('edit-creative-desc').value,
      location: document.getElementById('edit-location').value,
      email: document.getElementById('edit-email').value,
      github: document.getElementById('edit-github').value,
      linkedin: document.getElementById('edit-linkedin').value,
    };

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

// Load items (category = 'all' හෝ 'Sports' හෝ 'Projects,Certificates')
async function loadPortfolioItems(containerId, category = 'all', limit = 50) {
  activeContainerId = containerId;
  activeCategoryFilter = category;
  activeLimit = limit;

  const grid = document.getElementById(containerId);
  if (!grid) return;

  try {
    const res = await fetch(`/api/items?limit=${limit}`);
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    let items = data.items || [];

    if (category !== 'all') {
      const allowed = category.toLowerCase().split(',').map(c => c.trim());
      items = items.filter(i => allowed.includes(i.category.toLowerCase()));
    }
    loadedItems = items;
  } catch (e) {
    loadedItems = [];
  }

  const isAdmin = Boolean(getAdminToken());

  if (loadedItems.length === 0) {
    grid.innerHTML = `<div class="liquid-glass rounded-3xl p-8 text-center text-slate-400 col-span-full">No entries added here yet.</div>`;
    return;
  }

  grid.innerHTML = loadedItems.map(item => `
    <article onclick="openModal('${item.id}')" class="liquid-glass rounded-3xl p-6 cursor-pointer flex flex-col justify-between group reveal relative">
      ${isAdmin ? `
        <div onclick="event.stopPropagation()" class="absolute top-4 right-4 z-10 flex items-center gap-1.5">
          <button onclick="openItemEditor('${item.id}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/90 text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500/20">✏️ Edit</button>
          <button onclick="deletePortfolioItem('${item.id}')" class="px-2.5 py-1 rounded-full text-[11px] bg-slate-900/90 text-red-300 border border-red-400/30 hover:bg-red-500/20">🗑️</button>
        </div>
      ` : ''}
      <div>
        ${item.image_url ? `<div class="mb-4 rounded-2xl overflow-hidden h-48 border border-white/10"><img src="${item.image_url}" alt="${item.title}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500"></div>` : ''}
        <div class="flex items-center justify-between mb-3">
          <span class="px-3 py-1 rounded-full text-[11px] font-medium bg-white/10 text-cyan-300">${item.category}</span>
          <span class="text-xs text-slate-400">${item.date || ''}</span>
        </div>
        <h3 class="font-display text-lg font-bold text-white group-hover:text-cyan-300 transition mb-2">${item.title}</h3>
        <p class="text-sm text-slate-300 line-clamp-2 leading-relaxed">${item.summary}</p>
      </div>
      <div class="mt-5 text-xs font-medium text-cyan-300 flex items-center gap-1">
        Read story <span class="group-hover:translate-x-1 transition-transform">→</span>
      </div>
    </article>
  `).join('');

  initScrollReveal();

  const params = new URLSearchParams(window.location.search);
  const postId = params.get('post');
  if (postId) openModal(postId, false);
}

function openItemEditor(editId = null, defaultCategory = null) {
  const modal = document.getElementById('item-editor-modal');
  const heading = document.getElementById('item-editor-heading');
  document.getElementById('item-image-file').value = '';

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
  }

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
  btn.textContent = 'Publishing...';

  try {
    let imageUrl = document.getElementById('item-image-url').value;
    const fileInput = document.getElementById('item-image-file');
    if (fileInput.files && fileInput.files[0]) {
      const categoryFolder = document.getElementById('item-category').value.toLowerCase();
      imageUrl = await uploadImageToR2(fileInput.files[0], categoryFolder);
    }

    const payload = {
      id: document.getElementById('item-id').value || null,
      category: document.getElementById('item-category').value,
      date: document.getElementById('item-date').value,
      title: document.getElementById('item-title').value,
      summary: document.getElementById('item-summary').value,
      content: document.getElementById('item-content').value,
      image_url: imageUrl,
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

    closeItemEditor();
    await loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit);
  } catch (err) {
    alert(err.message);
  } finally {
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
    await loadPortfolioItems(activeContainerId, activeCategoryFilter, activeLimit);
  } catch (err) {
    alert(err.message);
  }
}

// ================= HYBRID MODAL & SCROLL REVEAL =================

function openModal(id, updateUrl = true) {
  const item = loadedItems.find(i => String(i.id) === String(id));
  if (!item) return;

  currentPostId = item.id;
  document.getElementById('modal-category').textContent = item.category;
  document.getElementById('modal-title').textContent = item.title;
  document.getElementById('modal-date').textContent = item.date || '';
  document.getElementById('modal-body').textContent = item.content || item.summary;
  document.getElementById('open-full-page-btn').href = `post.html?id=${item.id}`;

  const imgWrap = document.getElementById('modal-image-wrap');
  if (item.image_url) {
    document.getElementById('modal-image').src = item.image_url;
    imgWrap.classList.remove('hidden');
  } else {
    imgWrap.classList.add('hidden');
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
  if (updateUrl) history.pushState({}, '', window.location.pathname);
}

function copyPostLink() {
  if (!currentPostId) return;
  const fullUrl = `${window.location.origin}/post.html?id=${currentPostId}`;
  navigator.clipboard.writeText(fullUrl);
  const btn = document.getElementById('copy-link-btn');
  btn.textContent = 'Copied!';
  setTimeout(() => btn.textContent = 'Copy Link', 2000);
}

function initScrollReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) entry.target.classList.add('visible');
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}

window.addEventListener('popstate', () => {
  const params = new URLSearchParams(window.location.search);
  const postId = params.get('post');
  if (postId) openModal(postId, false);
  else closeModal(false);
});

document.addEventListener('DOMContentLoaded', () => {
  checkAdminState();
  initScrollReveal();

  // Check if URL has ?admin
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