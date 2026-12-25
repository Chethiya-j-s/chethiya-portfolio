import { verifyAdmin } from './login.js';

const ALLOWED_EXT_RE = /\.(png|jpe?g|webp|gif|avif|mp4|webm|pdf)$/i;
const ALLOWED_EXACT_MIMES = new Set(['video/mp4', 'video/webm', 'application/pdf']);
const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_OTHER_BYTES = 10 * 1024 * 1024; // 10 MB

const PROTECTED_URLS = new Set([
  'https://res.cloudinary.com/kofpkcic/image/upload/v1797959968/Gemini_Generated_Image_febfb27f65825d3b5.png'
]);

function isAllowedMime(mime) {
  if (!mime) return true; // Fallback when browser omits MIME; extension check still applies
  if (mime === 'image/svg+xml') return false;
  return mime.startsWith('image/') || ALLOWED_EXACT_MIMES.has(mime);
}

function sanitizeFolderPath(rawFolder) {
  const cleaned = String(rawFolder || 'general')
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/\.\./g, '')
    .replace(/[^a-z0-9/_-]/g, '')
    .split('/')
    .map(seg => seg.replace(/^-+|-+$/g, ''))
    .filter(Boolean)
    .join('/');

  return cleaned || 'general';
}

async function signCloudinaryParams(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');

  const strToSign = `${sorted}${apiSecret}`;
  const hashBuffer = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(strToSign));
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export function extractCloudinaryInfo(url) {
  if (!url || typeof url !== 'string' || !url.includes('res.cloudinary.com')) return null;
  try {
    const match = url.match(/\/(image|video|raw)\/upload\/(.+)$/);
    if (!match) return null;

    const resourceType = match[1];
    let rest = match[2].split('?')[0].split('#')[0];

    // Strip optional transformation/flag segment(s) before version segment (e.g. f_auto,q_auto/v12345/)
    const versionIdx = rest.search(/(?:^|\/)v\d+\//);
    if (versionIdx !== -1) {
      rest = rest.slice(versionIdx).replace(/^\/?v\d+\//, '');
    }

    // Raw Cloudinary assets (like PDFs) keep their extension inside public_id
    if (resourceType !== 'raw') {
      rest = rest.replace(/\.[^/.]+$/, '');
    }

    const publicId = decodeURIComponent(rest).replace(/^\/+|\/+$/g, '');
    if (!publicId) return null;

    return { resourceType, publicId };
  } catch {
    return null;
  }
}

export async function deleteUrlsFromCloudinary(urls, env) {
  if (!env?.CLOUDINARY_CLOUD_NAME || !env?.CLOUDINARY_API_KEY || !env?.CLOUDINARY_API_SECRET) {
    return;
  }

  const uniqueUrls = [...new Set((urls || []).filter(u => u && !PROTECTED_URLS.has(u)))];
  if (uniqueUrls.length === 0) return;

  await Promise.allSettled(uniqueUrls.map(async (url) => {
    const info = extractCloudinaryInfo(url);
    if (!info) return;

    try {
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const params = {
        invalidate: 'true',
        public_id: info.publicId,
        timestamp
      };
      const signature = await signCloudinaryParams(params, env.CLOUDINARY_API_SECRET);

      const formData = new FormData();
      formData.append('public_id', info.publicId);
      formData.append('invalidate', 'true');
      formData.append('api_key', env.CLOUDINARY_API_KEY);
      formData.append('timestamp', timestamp);
      formData.append('signature', signature);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${info.resourceType}/destroy`,
        { method: 'POST', body: formData }
      );
      if (!res.ok) {
        console.error('Cloudinary destroy HTTP error:', res.status, url);
      }
    } catch (err) {
      console.error('Cloudinary cleanup failed for:', url, err);
    }
  }));
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAdmin(request, env))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file === 'string') {
      return Response.json({ error: 'No file provided' }, { status: 400 });
    }

    const fileName = String(file.name || '').toLowerCase();
    const mime = String(file.type || '').toLowerCase();
    if (!ALLOWED_EXT_RE.test(fileName) || !isAllowedMime(mime)) {
      return Response.json(
        { error: 'Unsupported file type. Use PNG, JPG, WebP, GIF, AVIF, MP4, WebM, or PDF.' },
        { status: 400 }
      );
    }

    const isVideoExt = /\.(mp4|webm)$/i.test(fileName);
    const isPdfExt = /\.pdf$/i.test(fileName);
    if (isPdfExt && mime && mime !== 'application/pdf') {
      return Response.json({ error: 'PDF file MIME type mismatch.' }, { status: 400 });
    }
    if (isVideoExt && mime && !mime.startsWith('video/')) {
      return Response.json({ error: 'Video file MIME type mismatch.' }, { status: 400 });
    }

    if (typeof file.size === 'number' && file.size <= 0) {
      return Response.json({ error: 'Uploaded file is empty.' }, { status: 400 });
    }

    const isVideo = mime.startsWith('video/') || isVideoExt;
    const isPdf = mime === 'application/pdf' || isPdfExt;
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_OTHER_BYTES;
    if (typeof file.size === 'number' && file.size > maxBytes) {
      return Response.json(
        { error: `File too large. Max allowed is ${isVideo ? '20 MB' : '10 MB'}.` },
        { status: 400 }
      );
    }

    const subFolder = sanitizeFolderPath(formData.get('folder'));

    const cloudName = env?.CLOUDINARY_CLOUD_NAME;
    const apiKey = env?.CLOUDINARY_API_KEY;
    const apiSecret = env?.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return Response.json({ error: 'Cloudinary credentials missing in Cloudflare settings.' }, { status: 500 });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `chethiya-portfolio/${subFolder}`;
    const signature = await signCloudinaryParams({ folder, timestamp }, apiSecret);

    const uploadData = new FormData();
    uploadData.append('file', file);
    uploadData.append('api_key', apiKey);
    uploadData.append('timestamp', timestamp);
    uploadData.append('folder', folder);
    uploadData.append('signature', signature);

    const endpointType = isPdf ? 'raw' : 'auto';
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${endpointType}/upload`, {
      method: 'POST',
      body: uploadData
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || 'Cloudinary upload failed');
    }

    return Response.json({
      url: data.secure_url,
      resource_type: data.resource_type,
      format: data.format
    });
  } catch (err) {
    console.error('POST /api/upload error:', err);
    return Response.json({ error: err?.message || 'Upload failed' }, { status: 500 });
  }
}