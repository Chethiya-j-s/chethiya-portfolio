import { verifyAdmin } from './login.js';
import { deleteUrlsFromCloudinary } from './upload.js';

const PROTECTED_URLS = new Set([
  'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png'
]);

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

  let parsed = null;
  if (typeof row.perspectives === 'string' && row.perspectives.trim()) {
    try {
      parsed = JSON.parse(row.perspectives);
    } catch {
      parsed = null;
    }
  } else if (row.perspectives && typeof row.perspectives === 'object') {
    parsed = row.perspectives;
  }

  if (parsed && typeof parsed === 'object') {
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
    const { results } = await env.DB
      .prepare('SELECT image_url FROM items WHERE image_url LIKE ?')
      .bind(`%${url}%`)
      .all();
    return (results || []).some(r => String(r.image_url || '').includes(url));
  } catch {
    return false;
  }
}

export async function onRequestGet({ env }) {
  try {
    const row = await env.DB.prepare('SELECT * FROM profile WHERE id = 1').first();
    return Response.json(row || {});
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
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

    if (!p || typeof p !== 'object') {
      return Response.json({ error: 'Invalid profile payload' }, { status: 400 });
    }

    const existing = await env.DB.prepare(
      'SELECT avatar_url, cv_url, perspectives FROM profile WHERE id = 1'
    ).first();

    const perspectivesStr = typeof p.perspectives === 'string'
      ? p.perspectives
      : (p.perspectives ? JSON.stringify(p.perspectives) : '');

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
      p.avatar_url || '', p.cv_url || '', p.badge || '', p.name || '', p.bio || '', p.location || '',
      p.stat1_val || '', p.stat1_lbl || '', p.stat2_val || '', p.stat2_lbl || '', p.stat3_val || '', p.stat3_lbl || '',
      p.academics_desc || '', p.sports_desc || '', p.creative_desc || '',
      p.email || '', p.github || '', p.linkedin || '', perspectivesStr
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
        cleanupWarning = err.message || 'Cloudinary cleanup failed';
      }
    }

    return Response.json({
      success: true,
      cleaned: cleanupWarning ? 0 : urlsToDelete.length,
      skipped_in_items: skippedInItems,
      ...(cleanupWarning ? { cleanup_warning: cleanupWarning } : {})
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}