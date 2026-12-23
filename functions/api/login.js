// Token signing & verification using Web Crypto API (HMAC-SHA256)

function toBase64Url(bytes) {
  const bin = typeof bytes === 'string'
    ? bytes
    : String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const norm = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  return atob(norm);
}

function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const bufA = enc.encode(String(a || ''));
  const bufB = enc.encode(String(b || ''));
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0;
}

export async function createToken(secret) {
  const cleanSecret = String(secret || '').trim();
  const payload = JSON.stringify({
    role: 'admin',
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  });
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const b64Payload = toBase64Url(enc.encode(payload));
  const b64Sig = toBase64Url(sig);
  return `${b64Payload}.${b64Sig}`;
}

export async function verifyAdmin(request, env) {
  const secret = String(env.ADMIN_PASSWORD || '').trim();
  if (!secret) return false;

  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;

  try {
    const [b64Payload, b64Sig] = parts;
    const payloadStr = fromBase64Url(b64Payload);
    const payload = JSON.parse(payloadStr);
    if (!payload || payload.role !== 'admin') return false;
    if (!payload.exp || typeof payload.exp !== 'number' || payload.exp < Date.now()) return false;

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBin = fromBase64Url(b64Sig);
    const sigBytes = Uint8Array.from(sigBin, c => c.charCodeAt(0));
    return await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(payloadStr));
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const password = String(body?.password || '').trim();
    const correctPassword = String(env.ADMIN_PASSWORD || '').trim();

    if (!correctPassword) {
      return Response.json(
        { error: 'ADMIN_PASSWORD is not configured in Cloudflare.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!password || !timingSafeEqual(password, correctPassword)) {
      return Response.json(
        { error: 'Incorrect admin password.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const token = await createToken(correctPassword);
    return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { error: 'Invalid request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}