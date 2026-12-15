let loadedItems = [];
let currentPostId = null;
let currentProfile = {};
let activeContainerId = 'highlights-grid';
let activeCategoryFilter = 'all';
let activeLimit = 6;

const defaultPerspectives = [
  {
    badge: 'Engineering & Tech',
    title: 'Academics & Projects',
    desc: 'Embedded systems, NILM smart energy monitoring, Python/C++ builds, and academic milestones at UoM ENTC.',
    link: 'academics.html',
    color: 'blue'
  },
  {
    badge: 'Athletics',
    title: 'Volleyball',
    desc: 'University indoor & beach volleyball journey, tournament highlights, and court moments.',
    link: 'sports.html',
    color: 'amber'
  },
  {
    badge: 'Arts & Community',
    title: 'Music, Stage & Volunteering',
    desc: 'Vocal covers, live audio mixing, stage drama, and community teaching initiatives.',
    link: 'creative.html',
    color: 'purple'
  }
];

const colorStyles = {
  blue:    { badge: 'bg-blue-500/20 text-blue-300 border-blue-400/20', grad: 'from-blue-500/10 to-cyan-500/5' },
  amber:   { badge: 'bg-amber-500/20 text-amber-300 border-amber-400/20', grad: 'from-amber-500/10 to-orange-500/5' },
  purple:  { badge: 'bg-purple-500/20 text-purple-300 border-purple-400/20', grad: 'from-purple-500/10 to-pink-500/5' },
  emerald: { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/20', grad: 'from-emerald-500/10 to-teal-500/5' },
  rose:    { badge: 'bg-rose-500/20 text-rose-300 border-rose-400/20', grad: 'from-rose-500/10 to-red-500/5' }
};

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

// ================= DYNAMIC PERSPECTIVES BENTO GRID =================

function getPerspectivesList() {
  if (currentProfile && currentProfile.perspectives) {
    try {
      const parsed = JSON.parse(currentProfile.perspectives);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
  }
  return defaultPerspectives;
}

function renderPerspectivesBento() {
  const grid = document.getElementById('perspectives-bento-grid');
  if (!grid) return;

  const list = getPerspectivesList();
  const cardsHtml = list.map((box, idx) => {
    const st = colorStyles[box.color] || colorStyles.blue;
    // පළවෙනි box 2ට පොඩි Bento asymmetry (7/5) එකක් දෙනවා default 3ක් තියෙනකොට
    let colSpan = 'md:col-span-6';
    if (list.length === 3) {
      if (idx === 0) colSpan = 'md:col-span-7';
      else if (idx === 1) colSpan = 'md:col-span-5';
    }

    return `
      <a href="${box.link || '#'}" class="liquid-glass rounded-3xl p-7 ${colSpan} flex flex-col justify-between min-h-[210px] group bg-gradient-to-br ${st.grad}">
        <div class="flex justify-between items-start">
          <span class="px-3 py-1 rounded-full text-xs font-medium ${st.badge} border">${box.badge}</span>
          <span class="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-slate-300 group-hover:bg-white group-hover:text-slate-950 transition">↗</span>
        </div>
        <div class="mt-8">
          <h3 class="font-display text-2xl font-bold text-white mb-2">${box.title}</h3>
          <p class="text-sm text-slate-300 leading-relaxed">${box.desc}</p>
        </div>
      </a>
    `;
  }).join('');

  const snapshotHtml = `
    <div class="liquid-glass rounded-3xl p-7 md:col-span-6 flex flex-col justify-between min-h-[210px]">
      <div class="flex items-center justify-between">
        <span class="text-xs uppercase tracking-wider text-slate-400 font-semibold">Quick Snapshot</span>
        <span id="hero-location" class="text-xs text-cyan-300">${currentProfile.location || 'Colombo / Moratuwa, LK'}</span>
      </div>
      <div class="grid grid-cols-3 gap-3 my-4 text-center">
        <div class="p-3 rounded-2xl bg-white/5 border border-white/5">
          <div id="stat1-val" class="font-display text-xl font-bold text-white">${currentProfile.stat1_val || '4.00'}</div>
          <div id="stat1-lbl" class="text-[11px] text-slate-400 mt-0.5">${currentProfile.stat1_lbl || 'Sem 1 GPA'}</div>
        </div>
        <div class="p-3 rounded-2xl bg-white/5 border border-white/5">
          <div id="stat2-val" class="font-display text-xl font-bold text-white">${currentProfile.stat2_val || 'ENTC'}</div>
          <div id="stat2-lbl" class="text-[11px] text-slate-400 mt-0.5">${currentProfile.stat2_lbl || "UoM '25"}</div>
        </div>
        <div class="p-3 rounded-2xl bg-white/5 border border-white/5">
          <div id="stat3-val" class="font-display text-xl font-bold text-white">${currentProfile.stat3_val || '24'}</div>
          <div id="stat3-lbl" class="text-[11px] text-slate-400 mt-0.5">${currentProfile.stat3_lbl || 'A/L Island Rank'}</div>
        </div>
      </div>
      <div class="flex items-center gap-4 text-xs text-slate-300">
        <a id="hero-github" href="${currentProfile.github || 'https://github.com'}" target="_blank" class="hover:text-cyan-300 transition">GitHub ↗</a>
        <a id="hero-linkedin" href="${currentProfile.linkedin || 'https://linkedin.com'}" target="_blank" class="hover:text-cyan-300 transition">LinkedIn ↗</a>
      </div>
    </div>
  `;

  grid.innerHTML = cardsHtml + snapshotHtml;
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
        <input type="text" placeholder="Badge (e.g. Leadership)" value="${box.badge || ''}" class="p-badge px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
        <select class="p-color px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white text-xs">
          <option value="blue" ${box.color === 'blue' ? 'selected' : ''}>Blue Theme</option>
          <option value="amber" ${box.color === 'amber' ? 'selected' : ''}>Amber / Gold Theme</option>
          <option value="purple" ${box.color === 'purple' ? 'selected' : ''}>Purple Theme</option>
          <option value="emerald" ${box.color === 'emerald' ? 'selected' : ''}>Emerald Green Theme</option>
          <option value="rose" ${box.color === 'rose' ? 'selected' : ''}>Rose Pink Theme</option>
        </select>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <input type="text" placeholder="Box Title" value="${box.title || ''}" class="p-title px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
        <input type="text" placeholder="Page Link (e.g. creative.html)" value="${box.link || ''}" class="p-link px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required />
      </div>
      <textarea rows="2" placeholder="Short description..." class="p-desc w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs" required>${box.desc || ''}</textarea>
    </div>
  `).join('');
}

function addPerspectiveBoxField() {
  const current = collectPerspectivesFromEditor();
  current.push({
    badge: 'New Space',
    title: 'New Perspective',
    desc: 'Short description about this area.',
    link: 'creative.html',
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

async function loadProfileData() {
  try {
    const res = await fetch('/api/profile');
    if (!res.ok) {
      renderPerspectivesBento();
      return;
    }
    const p = await res.json();
    if (!p || Object.keys(p).length === 0) {
      renderPerspectivesBento();
      return;
    }
    currentProfile = p;

    if (p.avatar_url && document.getElementById('hero-avatar')) document.getElementById('hero-avatar').src = p.avatar_url;
    if (p.badge && document.getElementById('hero-badge')) document.getElementById('hero-badge').textContent = p.badge;
    if (p.name && document.getElementById('hero-name')) document.getElementById('hero-name').textContent = p.name;
    if (p.bio && document.getElementById('hero-bio')) document.getElementById('hero-bio').textContent = p.bio;
    if (p.email && document.getElementById('hero-email')) document.getElementById('hero-email').href = `mailto:${p.email}`;

    const cvBtn = document.getElementById('hero-cv-btn');
    if (cvBtn && p.cv_url) {
      cvBtn.href = p.cv_url;
      cvBtn.classList.remove('hidden');
    }

    renderPerspectivesBento();
  } catch (e) {
    renderPerspectivesBento();
  }
}

function openProfileEditor() {
  document.getElementById('edit-badge').value = currentProfile.badge || document.getElementById('hero-badge').textContent.trim();
  document.getElementById('edit-name').value = currentProfile.name || document.getElementById('hero-name').textContent.trim();
  document.getElementById('edit-bio').value = currentProfile.bio || document.getElementById('hero-bio').textContent.trim();
  document.getElementById('edit-stat1-val').value = currentProfile.stat1_val || document.getElementById('stat1-val').textContent.trim();
  document.getElementById('edit-stat1-lbl').value = currentProfile.stat1_lbl || document.getElementById('stat1-lbl').textContent.trim();
  document.getElementById('edit-stat2-val').value = currentProfile.stat2_val || document.getElementById('stat2-val').textContent.trim();
  document.getElementById('edit-stat2-lbl').value = currentProfile.stat2_lbl || document.getElementById('stat2-lbl').textContent.trim();
  document.getElementById('edit-stat3-val').value = currentProfile.stat3_val || document.getElementById('stat3-val').textContent.trim();
  document.getElementById('edit-stat3-lbl').value = currentProfile.stat3_lbl || document.getElementById('stat3-lbl').textContent.trim();
  document.getElementById('edit-location').value = currentProfile.location || document.getElementById('hero-location').textContent.trim();
  document.getElementById('edit-email').value = currentProfile.email || document.getElementById('hero-email').href.replace('mailto:', '');
  document.getElementById('edit-github').value = currentProfile.github || document.getElementById('hero-github').href;
  document.getElementById('edit-linkedin').value = currentProfile.linkedin || document.getElementById('hero-linkedin').href;
  document.getElementById('edit-cv-file').value = '';
  document.getElementById('current-cv-status').textContent = currentProfile.cv_url ? '✓ Current CV uploaded' : 'No CV uploaded yet';

  renderPerspectivesEditorList(getPerspectivesList());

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

    const updated = {
      avatar_url: imageUrl,
      cv_url: currentProfile.cv_url || '',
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
      academics_desc: currentProfile.academics_desc || '',
      sports_desc: currentProfile.sports_desc || '',
      creative_desc: currentProfile.creative_desc || '',
      email: currentProfile.email || document.getElementById('hero-email').href.replace('mailto:', ''),
      github: currentProfile.github || document.getElementById('hero-github').href,
      linkedin: currentProfile.linkedin || document.getElementById('hero-linkedin').href,
      perspectives: currentProfile.perspectives || JSON.stringify(defaultPerspectives)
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

    const updatedPerspectives = collectPerspectivesFromEditor();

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
      academics_desc: updatedPerspectives[0]?.desc || '',
      sports_desc: updatedPerspectives[1]?.desc || '',
      creative_desc: updatedPerspectives[2]?.desc || '',
      location: document.getElementById('edit-location').value,
      email: document.getElementById('edit-email').value,
      github: document.getElementById('edit-github').value,
      linkedin: document.getElementById('edit-linkedin').value,
      perspectives: JSON.stringify(updatedPerspectives)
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