import { verifyAdmin } from './login.js';

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file) {
      return Response.json({ error: 'No file provided' }, { status: 400 });
    }

    const ext = file.name.split('.').pop() || 'jpg';
    const key = `uploads/${Date.now()}-${crypto.randomUUID().slice(0, 6)}.${ext}`;

    await env.BUCKET.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type }
    });

    // R2 Public Domain URL (Cloudflare R2 settings වලින් enable කරන URL එක)
    const publicBase = env.R2_PUBLIC_URL.replace(/\/$/, '');
    return Response.json({ url: `${publicBase}/${key}` });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}