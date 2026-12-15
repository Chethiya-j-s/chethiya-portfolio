import { verifyAdmin } from './login.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const category = url.searchParams.get('category');
  const limit = parseInt(url.searchParams.get('limit') || '50', 10);

  try {
    // Single item fetch (for post.html)
    if (id) {
      const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
      return Response.json({ item });
    }

    // Category filter or all items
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
      // Update existing entry
      await env.DB.prepare(`
        UPDATE items 
        SET category = ?, title = ?, summary = ?, content = ?, image_url = ?, link = ?, date = ?
        WHERE id = ?
      `).bind(category, title, summary, content, image_url || '', link || '', date || '', id).run();
    } else {
      // Create new entry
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
    await env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();
    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}