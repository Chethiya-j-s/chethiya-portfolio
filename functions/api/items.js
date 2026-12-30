import { verifyAdmin } from './login.js';
import { deleteUrlsFromCloudinary } from './upload.js';

const PROTECTED_URLS = new Set([
  'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png'
]);

const ALLOWED_COVER_POSITIONS = new Set([
  'center center',
  'center top',
  'center 25%',
  'center 75%',
  'center bottom',
  'left center',
  'right center'
]);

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

function normalizeSinglePosition(pos) {
  const clean = String(pos || '').trim().toLowerCase();
  return ALLOWED_COVER_POSITIONS.has(clean) ? clean : 'center center';
}

function normalizeCoverPosition(pos, imageCount = 0) {
  let list = null;
  if (Array.isArray(pos)) {
    list = pos.map(normalizeSinglePosition);
  } else if (typeof pos === 'string') {
    const trimmed = pos.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          list = parsed.map(normalizeSinglePosition);
        }
      } catch {}
    } else {
      return normalizeSinglePosition(trimmed);
    }
  }

  if (!list || list.length === 0) return 'center center';
  const normalized = imageCount > 0 ? list.slice(0, imageCount) : list;
  const hasGalleryOverride = normalized.slice(1).some(p => p !== 'center center');
  if (!hasGalleryOverride) return normalized[0] || 'center center';
  while (normalized.length > 1 && normalized[normalized.length - 1] === 'center center') {
    normalized.pop();
  }
  return JSON.stringify(normalized);
}

function parseImageUrls(raw) {
  if (!raw) return [];
  const str = String(raw).trim();
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed.map(u => String(u || '').trim()).filter(Boolean);
    } catch {}
  }
  return str ? [str] : [];
}

function normalizeLinksJson(rawLinksJson, fallbackLink, fallbackLabel) {
  let list = [];
  if (Array.isArray(rawLinksJson)) {
    list = rawLinksJson;
  } else if (typeof rawLinksJson === 'string' && rawLinksJson.trim()) {
    try {
      const parsed = JSON.parse(rawLinksJson);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  }

  const normalized = list
    .map(l => ({
      label: String(l?.label || '').trim(),
      url: String(l?.url || '').trim()
    }))
    .filter(l => /^(https?:\/\/|mailto:|#|[a-z0-9._/-]+\.html(?:[?#].*)?$)/i.test(l.url));

  const cleanLink = String(fallbackLink || normalized[0]?.url || '').trim();
  const cleanLabel = String(fallbackLabel || normalized[0]?.label || '').trim();

  if (normalized.length === 0 && cleanLink && /^(https?:\/\/|mailto:|#|[a-z0-9._/-]+\.html(?:[?#].*)?$)/i.test(cleanLink)) {
    normalized.push({ label: cleanLabel, url: cleanLink });
  }

  return {
    link: cleanLink,
    linkLabel: cleanLabel,
    linksJson: JSON.stringify(normalized)
  };
}

async function runWithSchemaFallback(attempts) {
  let lastErr;
  for (const fn of attempts) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!/no such column/i.test(err?.message || '')) throw err;
    }
  }
  throw lastErr;
}

async function getReferencedImageUrls(env, excludeId = null) {
  const referenced = new Set();
  const stmt = excludeId
    ? env.DB.prepare('SELECT image_url FROM items WHERE id != ?').bind(excludeId)
    : env.DB.prepare('SELECT image_url FROM items');
  const { results } = await stmt.all();
  for (const row of results || []) {
    for (const u of parseImageUrls(row.image_url)) {
      referenced.add(u);
    }
  }
  return referenced;
}

async function isReferencedInProfile(env, url) {
  try {
    const row = await env.DB.prepare(
      'SELECT avatar_url, cv_url, perspectives FROM profile WHERE id = 1'
    ).first();
    if (!row) return false;
    const blob = `${row.avatar_url || ''} ${row.cv_url || ''} ${row.perspectives || ''}`;
    return blob.includes(url);
  } catch {
    return false;
  }
}

async function cleanupUnreferencedUrls(env, candidateUrls, excludeId = null) {
  const unique = [...new Set((candidateUrls || []).filter(u => u && !PROTECTED_URLS.has(u)))];
  if (unique.length === 0) return { cleaned: 0, warning: null };

  const stillInItems = await getReferencedImageUrls(env, excludeId);
  const toDelete = [];
  for (const u of unique) {
    if (stillInItems.has(u)) continue;
    if (await isReferencedInProfile(env, u)) continue;
    toDelete.push(u);
  }

  if (toDelete.length === 0) return { cleaned: 0, warning: null };

  try {
    await deleteUrlsFromCloudinary(toDelete, env);
    return { cleaned: toDelete.length, warning: null };
  } catch (err) {
    return { cleaned: 0, warning: err?.message || 'Cloudinary cleanup failed' };
  }
}

let itemsVisibilityColumnReady = false;

async function ensureItemsVisibilityColumn(env) {
  if (itemsVisibilityColumnReady) return;
  try {
    await env.DB.prepare('ALTER TABLE items ADD COLUMN is_hidden INTEGER DEFAULT 0').run();
  } catch (err) {
    if (!/duplicate column/i.test(err?.message || '')) {
      console.error('ensureItemsVisibilityColumn error:', err);
      return;
    }
  }
  itemsVisibilityColumnReady = true;
}

function normalizeIsHidden(val) {
  return (val === true || val === 1 || val === '1' || val === 'true') ? 1 : 0;
}

function isItemHidden(row) {
  return Number(row?.is_hidden) === 1;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  const category = (url.searchParams.get('category') || '').trim();
  const parsedLimit = parseInt(url.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;
  const responseHeaders = { 'Cache-Control': 'no-store' };

  try {
    await ensureItemsVisibilityColumn(env);
    const isAdmin = await verifyAdmin(request, env);

    if (id) {
      const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
      if (!item || (isItemHidden(item) && !isAdmin)) {
        return Response.json({ error: 'Not found' }, { status: 404, headers: responseHeaders });
      }
      return Response.json({ item }, { headers: responseHeaders });
    }

    const stmt = (category && category.toLowerCase() !== 'all')
      ? env.DB.prepare('SELECT * FROM items WHERE LOWER(category) = LOWER(?)').bind(category)
      : env.DB.prepare('SELECT * FROM items');

    const { results } = await stmt.all();
    const visibleRows = isAdmin
      ? (results || [])
      : (results || []).filter(row => !isItemHidden(row));
    const sorted = sortItemsByEntryDate(visibleRows, 'desc').slice(0, limit);
    return Response.json({ items: sorted }, { headers: responseHeaders });
  } catch (err) {
    console.error('GET /api/items error:', err);
    return Response.json({ error: 'Failed to load items' }, { status: 500, headers: responseHeaders });
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    await ensureItemsVisibilityColumn(env);

    const { id, category, title, summary, content, image_url, cover_position, link, link_label, links_json, date, is_hidden } = body || {};
    const cleanCategory = String(category || '').trim();
    const cleanTitle = String(title || '').trim();
    const cleanSummary = String(summary || '').trim();
    const cleanContent = String(content ?? cleanSummary).trim();
    const cleanIsHidden = normalizeIsHidden(is_hidden);

    if (!cleanCategory || !cleanTitle || !cleanSummary) {
      return Response.json({ error: 'Category, title, and summary are required' }, { status: 400 });
    }

    const { link: cleanLink, linkLabel: cleanLabel, linksJson } = normalizeLinksJson(links_json, link, link_label);
    const cleanImageUrl = typeof image_url === 'string'
      ? image_url.trim()
      : (Array.isArray(image_url) ? JSON.stringify(image_url) : '');
    const coverPos = normalizeCoverPosition(cover_position, parseImageUrls(cleanImageUrl).length);
    const cleanDate = String(date || '').trim();

    let savedId = id ? String(id).trim() : null;
    let cleanupResult = { cleaned: 0, warning: null };

    if (savedId) {
      const existing = await env.DB.prepare('SELECT image_url FROM items WHERE id = ?').bind(savedId).first();
      if (!existing) {
        return Response.json({ error: 'Item not found' }, { status: 404 });
      }

      await runWithSchemaFallback([
        () => env.DB.prepare(`
          UPDATE items
          SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, cover_position = ?, link = ?, link_label = ?, links_json = ?, date = ?, is_hidden = ?
          WHERE id = ?
        `).bind(cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, coverPos, cleanLink, cleanLabel, linksJson, cleanDate, cleanIsHidden, savedId).run(),
        () => env.DB.prepare(`
          UPDATE items
          SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, cover_position = ?, link = ?, link_label = ?, links_json = ?, date = ?
          WHERE id = ?
        `).bind(cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, coverPos, cleanLink, cleanLabel, linksJson, cleanDate, savedId).run(),
        () => env.DB.prepare(`
          UPDATE items
          SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, link = ?, link_label = ?, links_json = ?, date = ?
          WHERE id = ?
        `).bind(cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, cleanLink, cleanLabel, linksJson, cleanDate, savedId).run(),
        () => env.DB.prepare(`
          UPDATE items
          SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, link = ?, link_label = ?, date = ?
          WHERE id = ?
        `).bind(cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, cleanLink, cleanLabel, cleanDate, savedId).run()
      ]);

      if (existing.image_url) {
        const oldUrls = parseImageUrls(existing.image_url);
        const newUrls = new Set(parseImageUrls(cleanImageUrl));
        const candidateUrls = oldUrls.filter(u => !newUrls.has(u));
        cleanupResult = await cleanupUnreferencedUrls(env, candidateUrls, savedId);
      }
    } else {
      savedId = crypto.randomUUID().slice(0, 8);
      const now = Date.now();

      await runWithSchemaFallback([
        () => env.DB.prepare(`
          INSERT INTO items (id, category, title, summary, content, image_url, cover_position, link, link_label, links_json, date, is_hidden, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(savedId, cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, coverPos, cleanLink, cleanLabel, linksJson, cleanDate, cleanIsHidden, now).run(),
        () => env.DB.prepare(`
          INSERT INTO items (id, category, title, summary, content, image_url, cover_position, link, link_label, links_json, date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(savedId, cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, coverPos, cleanLink, cleanLabel, linksJson, cleanDate, now).run(),
        () => env.DB.prepare(`
          INSERT INTO items (id, category, title, summary, content, image_url, link, link_label, links_json, date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(savedId, cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, cleanLink, cleanLabel, linksJson, cleanDate, now).run(),
        () => env.DB.prepare(`
          INSERT INTO items (id, category, title, summary, content, image_url, link, link_label, date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(savedId, cleanCategory, cleanTitle, cleanSummary, cleanContent, cleanImageUrl, cleanLink, cleanLabel, cleanDate, now).run()
      ]);
    }

    const savedItem = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(savedId).first();

    return Response.json({
      success: true,
      id: savedId,
      item: savedItem,
      cleaned: cleanupResult.cleaned,
      ...(cleanupResult.warning ? { cleanup_warning: cleanupResult.warning } : {})
    });
  } catch (err) {
    console.error('POST /api/items error:', err);
    return Response.json({ error: 'Failed to save item' }, { status: 500 });
  }
}

export async function onRequestPatch({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureItemsVisibilityColumn(env);

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const savedId = String(body?.id || '').trim();
    if (!savedId) return Response.json({ error: 'Missing ID' }, { status: 400 });

    const existing = await env.DB.prepare('SELECT id FROM items WHERE id = ?').bind(savedId).first();
    if (!existing) return Response.json({ error: 'Not found' }, { status: 404 });

    const cleanIsHidden = normalizeIsHidden(body?.is_hidden);
    await env.DB.prepare('UPDATE items SET is_hidden = ? WHERE id = ?').bind(cleanIsHidden, savedId).run();

    return Response.json({ success: true, id: savedId, is_hidden: cleanIsHidden });
  } catch (err) {
    console.error('PATCH /api/items error:', err);
    return Response.json({ error: 'Failed to update visibility' }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  if (!id) return Response.json({ error: 'Missing ID' }, { status: 400 });

  try {
    const item = await env.DB.prepare('SELECT image_url FROM items WHERE id = ?').bind(id).first();
    if (!item) return Response.json({ error: 'Not found' }, { status: 404 });

    await env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();

    let cleanupResult = { cleaned: 0, warning: null };
    if (item.image_url) {
      cleanupResult = await cleanupUnreferencedUrls(env, parseImageUrls(item.image_url), null);
    }

    return Response.json({
      success: true,
      cleaned: cleanupResult.cleaned,
      ...(cleanupResult.warning ? { cleanup_warning: cleanupResult.warning } : {})
    });
  } catch (err) {
    console.error('DELETE /api/items error:', err);
    return Response.json({ error: 'Failed to delete item' }, { status: 500 });
  }
}