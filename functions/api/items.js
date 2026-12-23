import { verifyAdmin } from './login.js';
import { deleteUrlsFromCloudinary } from './upload.js';

function parseImageUrls(raw) {
  if (!raw) return [];
  const str = String(raw).trim();
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {}
  }
  return str ? [str] : [];
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const category = url.searchParams.get('category');
  const limit = parseInt(url.searchParams.get('limit') || '50', 10);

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

      // Cleanup removed media only after DB update succeeds
      if (existing && existing.image_url) {
        const oldUrls = parseImageUrls(existing.image_url);
        const newUrls = parseImageUrls(image_url);
        const removedUrls = oldUrls.filter(u => !newUrls.includes(u));
        if (removedUrls.length > 0) {
          await deleteUrlsFromCloudinary(removedUrls, env);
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
      const urls = parseImageUrls(item.image_url);
      await deleteUrlsFromCloudinary(urls, env);
    }

    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}