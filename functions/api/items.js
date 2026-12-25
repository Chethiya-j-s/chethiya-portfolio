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

function normalizeCoverPosition(pos) {
  const clean = String(pos || '').trim().toLowerCase();
  return ALLOWED_COVER_POSITIONS.has(clean) ? clean : 'center center';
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

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  const category = (url.searchParams.get('category') || '').trim();
  const parsedLimit = parseInt(url.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;

  try {
    if (id) {
      const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
      if (!item) return Response.json({ error: 'Not found' }, { status: 404 });
      return Response.json({ item });
    }

    const stmt = (category && category.toLowerCase() !== 'all')
      ? env.DB.prepare('SELECT * FROM items WHERE LOWER(category) = LOWER(?) ORDER BY created_at DESC LIMIT ?').bind(category, limit)
      : env.DB.prepare('SELECT * FROM items ORDER BY created_at DESC LIMIT ?').bind(limit);

    const { results } = await stmt.all();
    return Response.json({ items: results || [] });
  } catch (err) {
    console.error('GET /api/items error:', err);
    return Response.json({ error: 'Failed to load items' }, { status: 500 });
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

    const { id, category, title, summary, content, image_url, cover_position, link, link_label, links_json, date } = body || {};
    const cleanCategory = String(category || '').trim();
    const cleanTitle = String(title || '').trim();
    const cleanSummary = String(summary || '').trim();
    const cleanContent = String(content ?? cleanSummary).trim();

    if (!cleanCategory || !cleanTitle || !cleanSummary) {
      return Response.json({ error: 'Category, title, and summary are required' }, { status: 400 });
    }

    const { link: cleanLink, linkLabel: cleanLabel, linksJson } = normalizeLinksJson(links_json, link, link_label);
    const coverPos = normalizeCoverPosition(cover_position);
    const cleanImageUrl = typeof image_url === 'string'
      ? image_url.trim()
      : (Array.isArray(image_url) ? JSON.stringify(image_url) : '');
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