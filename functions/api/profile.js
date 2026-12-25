import { verifyAdmin } from './login.js';
import { deleteUrlsFromCloudinary } from './upload.js';

const PROTECTED_URLS = new Set([
  'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png'
]);

function escapeLikePattern(value) {
  return String(value || '').replace(/[\\%_]/g, '\\$&');
}

function parsePerspectivesSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function extractProfileMediaUrls(row) {
  const urls = new Set();
  if (!row || typeof row !== 'object') return urls;

  const pushUrl = (val) => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (trimmed && trimmed.includes('res.cloudinary.com') && !PROTECTED_URLS.has(trimmed)) {
      urls.add(trimmed);
    }
  };

  pushUrl(row.avatar_url);
  pushUrl(row.cv_url);

  const parsed = parsePerspectivesSafe(row.perspectives);
  if (parsed) {
    if (parsed.avatars && typeof parsed.avatars === 'object') {
      Object.values(parsed.avatars).forEach(pushUrl);
    }
    if (parsed.v2_avatars && typeof parsed.v2_avatars === 'object') {
      Object.values(parsed.v2_avatars).forEach(pushUrl);
    }
  }

  return urls;
}

async function isReferencedInItems(env, url) {
  try {
    const pattern = `%${escapeLikePattern(url)}%`;
    const { results } = await env.DB
      .prepare("SELECT image_url FROM items WHERE image_url LIKE ? ESCAPE '\\'")
      .bind(pattern)
      .all();
    return (results || []).some(r => String(r.image_url || '').includes(url));
  } catch {
    // Fail safe: if lookup errors, avoid deleting a potentially active asset
    return true;
  }
}

export async function onRequestGet({ env }) {
  try {
    const row = await env.DB.prepare('SELECT * FROM profile WHERE id = 1').first();
    return Response.json(row || {}, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    console.error('GET /api/profile error:', err);
    return Response.json({ error: 'Failed to load profile' }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let p;
    try {
      p = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return Response.json({ error: 'Invalid profile payload' }, { status: 400 });
    }

    const existing = await env.DB.prepare(
      'SELECT avatar_url, cv_url, perspectives FROM profile WHERE id = 1'
    ).first();

    let perspectivesStr = '';
    if (typeof p.perspectives === 'string') {
      const trimmed = p.perspectives.trim();
      perspectivesStr = parsePerspectivesSafe(trimmed) ? trimmed : (existing?.perspectives || '');
    } else if (p.perspectives && typeof p.perspectives === 'object') {
      perspectivesStr = JSON.stringify(p.perspectives);
    }

    await env.DB.prepare(`
      INSERT INTO profile (
        id, avatar_url, cv_url, badge, name, bio, location,
        stat1_val, stat1_lbl, stat2_val, stat2_lbl, stat3_val, stat3_lbl,
        academics_desc, sports_desc, creative_desc, email, github, linkedin, perspectives
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        avatar_url = excluded.avatar_url,
        cv_url = excluded.cv_url,
        badge = excluded.badge,
        name = excluded.name,
        bio = excluded.bio,
        location = excluded.location,
        stat1_val = excluded.stat1_val,
        stat1_lbl = excluded.stat1_lbl,
        stat2_val = excluded.stat2_val,
        stat2_lbl = excluded.stat2_lbl,
        stat3_val = excluded.stat3_val,
        stat3_lbl = excluded.stat3_lbl,
        academics_desc = excluded.academics_desc,
        sports_desc = excluded.sports_desc,
        creative_desc = excluded.creative_desc,
        email = excluded.email,
        github = excluded.github,
        linkedin = excluded.linkedin,
        perspectives = excluded.perspectives
    `).bind(
      String(p.avatar_url || '').trim(),
      String(p.cv_url || '').trim(),
      String(p.badge || '').trim(),
      String(p.name || '').trim(),
      String(p.bio || '').trim(),
      String(p.location || '').trim(),
      String(p.stat1_val || '').trim(),
      String(p.stat1_lbl || '').trim(),
      String(p.stat2_val || '').trim(),
      String(p.stat2_lbl || '').trim(),
      String(p.stat3_val || '').trim(),
      String(p.stat3_lbl || '').trim(),
      String(p.academics_desc || '').trim(),
      String(p.sports_desc || '').trim(),
      String(p.creative_desc || '').trim(),
      String(p.email || '').trim(),
      String(p.github || '').trim(),
      String(p.linkedin || '').trim(),
      perspectivesStr
    ).run();

    // Cleanup removed Cloudinary assets only after D1 write succeeds
    const oldUrls = extractProfileMediaUrls(existing);
    const newUrls = extractProfileMediaUrls({ ...p, perspectives: perspectivesStr });
    const candidates = [...oldUrls].filter(u => !newUrls.has(u) && !PROTECTED_URLS.has(u));

    const urlsToDelete = [];
    let skippedInItems = 0;
    for (const u of candidates) {
      if (!(await isReferencedInItems(env, u))) {
        urlsToDelete.push(u);
      } else {
        skippedInItems++;
      }
    }

    let cleanupWarning = null;
    if (urlsToDelete.length > 0) {
      try {
        await deleteUrlsFromCloudinary(urlsToDelete, env);
      } catch (err) {
        cleanupWarning = err?.message || 'Cloudinary cleanup failed';
      }
    }

    return Response.json({
      success: true,
      cleaned: cleanupWarning ? 0 : urlsToDelete.length,
      skipped_in_items: skippedInItems,
      ...(cleanupWarning ? { cleanup_warning: cleanupWarning } : {})
    });
  } catch (err) {
    console.error('POST /api/profile error:', err);
    return Response.json({ error: 'Failed to save profile' }, { status: 500 });
  }
}