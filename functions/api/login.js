// Token signing & verification using Web Crypto API (HMAC-SHA256)
export async function createToken(secret) {
  const cleanSecret = String(secret || '').trim();
  const payload = JSON.stringify({ role: 'admin', exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(cleanSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const b64Payload = btoa(payload);
  const b64Sig = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return `${b64Payload}.${b64Sig}`;
}

export async function verifyAdmin(request, env) {
  const secret = String(env.ADMIN_PASSWORD || '').trim();
  if (!secret) return false;

  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';
  if (!token || !token.includes('.')) return false;

  try {
    const [b64Payload, b64Sig] = token.split('.');
    const payloadStr = atob(b64Payload);
    const payload = JSON.parse(payloadStr);
    if (!payload.exp || payload.exp < Date.now()) return false;

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sigBytes = Uint8Array.from(atob(b64Sig), c => c.charCodeAt(0));
    return await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(payloadStr));
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const { password } = await request.json();
    const correctPassword = String(env.ADMIN_PASSWORD || '').trim();

    if (!correctPassword) {
      return Response.json({ error: 'ADMIN_PASSWORD is not configured in Cloudflare.' }, { status: 500 });
    }

    if (String(password || '').trim() !== correctPassword) {
      return Response.json({ error: 'Incorrect admin password.' }, { status: 401 });
    }

    const token = await createToken(correctPassword);
    return Response.json({ token });
  } catch (err) {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
}