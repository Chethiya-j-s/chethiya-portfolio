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

    // Frontend එකෙන් එවන sub-folder එක ගන්නවා (උදා: 'profile', 'certificates', 'sports')
    const subFolder = (formData.get('folder') || 'general')
      .toString()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '');

    const cloudName = env.CLOUDINARY_CLOUD_NAME;
    const apiKey = env.CLOUDINARY_API_KEY;
    const apiSecret = env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return Response.json({ error: 'Cloudinary credentials missing in Cloudflare settings.' }, { status: 500 });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `chethiya-portfolio/${subFolder}`;
    const strToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const msgBuffer = new TextEncoder().encode(strToSign);
    const hashBuffer = await crypto.subtle.digest('SHA-1', msgBuffer);
    const signature = Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    const uploadData = new FormData();
    uploadData.append('file', file);
    uploadData.append('api_key', apiKey);
    uploadData.append('timestamp', timestamp);
    uploadData.append('folder', folder);
    uploadData.append('signature', signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
      method: 'POST',
      body: uploadData
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || 'Cloudinary upload failed');
    }

    return Response.json({ url: data.secure_url });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}