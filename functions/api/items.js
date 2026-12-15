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
    // 1. Check if the item has an uploaded Cloudinary image
    const item = await env.DB.prepare('SELECT image_url FROM items WHERE id = ?').bind(id).first();

    if (item && item.image_url && item.image_url.includes('res.cloudinary.com')) {
      const match = item.image_url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
      if (match && match[1]) {
        const publicId = match[1];
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const strToSign = `public_id=${publicId}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
        const hashBuffer = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(strToSign));
        const signature = Array.from(new Uint8Array(hashBuffer))
          .map(b => b.toString(16).padStart(2, '0'))
          .join('');

        const formData = new FormData();
        formData.append('public_id', publicId);
        formData.append('api_key', env.CLOUDINARY_API_KEY);
        formData.append('timestamp', timestamp);
        formData.append('signature', signature);

        await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, {
          method: 'POST',
          body: formData
        });
      }
    }

    // 2. Delete the record from D1 Database
    await env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();
    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}