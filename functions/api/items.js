import { verifyAdmin } from './login.js';
import { deleteUrlsFromCloudinary } from './upload.js';

const PROTECTED_URLS = new Set([
  'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png'
]);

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

async function getReferencedImageUrls(env, excludeId = null) {
  const referenced = new Set();
  const query = excludeId
    ? env.DB.prepare('SELECT image_url FROM items WHERE id != ?').bind(excludeId)
    : env.DB.prepare('SELECT image_url FROM items');
  const { results } = await query.all();
  for (const row of results || []) {
    for (const u of parseImageUrls(row.image_url)) {
      referenced.add(u);
    }
  }
  return referenced;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const category = url.searchParams.get('category');
  const parsedLimit = parseInt(url.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;

  try {
    if (id) {
      const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
      return Response.json({ item });
    }

    let stmt;
    if (category && category !== 'all') {
      stmt = env.DB.prepare('SELECT * FROM items WHERE LOWER(category) = LOWER(?) ORDER BY created_at DESC LIMIT ?').bind(category, limit);
    } else {
      stmt = env.DB.prepare('SELECT * FROM items ORDER BY created_at DESC LIMIT ?').bind(limit);
    }

    const { results } = await stmt.all();
    return Response.json({ items: results || [] });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, category, title, summary, content, image_url, link, date } = body;

    if (id) {
      const existing = await env.DB.prepare('SELECT image_url FROM items WHERE id = ?').bind(id).first();

      await env.DB.prepare(`
        UPDATE items
        SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, link = ?, date = ?
        WHERE id = ?
      `).bind(category, title, summary, content, image_url || '', link || '', date || '', id).run();

      // Cleanup removed media only after DB update succeeds and verify no other item references it
      if (existing && existing.image_url) {
        const oldUrls = parseImageUrls(existing.image_url);
        const newUrls = new Set(parseImageUrls(image_url));
        const candidateUrls = oldUrls.filter(u => !newUrls.has(u) && !PROTECTED_URLS.has(u));
        if (candidateUrls.length > 0) {
          const stillReferenced = await getReferencedImageUrls(env, id);
          const removedUrls = candidateUrls.filter(u => !stillReferenced.has(u));
          if (removedUrls.length > 0) {
            await deleteUrlsFromCloudinary(removedUrls, env);
          }
        }
      }
    } else {
      const newId = crypto.randomUUID().slice(0, 8);
      await env.DB.prepare(`
        INSERT INTO items (id, category, title, summary, content, image_url, link, date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(newId, category, title, summary, content, image_url || '', link || '', date || '', Date.now()).run();
    }

    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return Response.json({ error: 'Missing ID' }, { status: 400 });

  try {
    const item = await env.DB.prepare('SELECT image_url FROM items WHERE id = ?').bind(id).first();
    await env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();

    if (item && item.image_url) {
      const urls = parseImageUrls(item.image_url).filter(u => !PROTECTED_URLS.has(u));
      if (urls.length > 0) {
        const stillReferenced = await getReferencedImageUrls(env);
        const urlsToDelete = urls.filter(u => !stillReferenced.has(u));
        if (urlsToDelete.length > 0) {
          await deleteUrlsFromCloudinary(urlsToDelete, env);
        }
      }
    }

    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}