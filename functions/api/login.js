// Token signing & verification using Web Crypto API (HMAC-SHA256)

const loginAttempts = new Map();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function toBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < arr.length; i += chunkSize) {
    bin += String.fromCharCode.apply(null, arr.subarray(i, i + chunkSize));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const raw = String(str || '').trim();
  if (!raw || !/^[A-Za-z0-9\-_]+$/.test(raw)) {
    throw new Error('Invalid base64url');
  }
  const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
  const norm = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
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

function getSigningSecret(env) {
  return String(env?.TOKEN_SECRET || env?.ADMIN_PASSWORD || '').trim();
}

function pruneLoginAttempts(now) {
  if (loginAttempts.size < 256) return;
  for (const [ip, entry] of loginAttempts.entries()) {
    if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
      loginAttempts.delete(ip);
    }
  }
}

function isRateLimited(request) {
  const ip = (request.headers.get('CF-Connecting-IP') || 'unknown').trim();
  const now = Date.now();
  pruneLoginAttempts(now);

  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    loginAttempts.set(ip, { windowStart: now, count: 1 });
    return false;
  }

  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

export async function createToken(secret) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) throw new Error('Signing secret missing');

  const now = Date.now();
  const payload = JSON.stringify({
    role: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS
  });
  const enc = new TextEncoder();
  const payloadBytes = enc.encode(payload);

  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, payloadBytes);

  return `${toBase64Url(payloadBytes)}.${toBase64Url(sig)}`;
}

export async function verifyAdmin(request, env) {
  const secret = getSigningSecret(env);
  if (!secret) return false;

  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i);
  if (!match) return false;

  const parts = match[1].split('.');
  if (parts.length !== 2) return false;
  const [b64Payload, b64Sig] = parts;

  try {
    const payloadBytes = fromBase64Url(b64Payload);
    const sigBytes = fromBase64Url(b64Sig);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));

    if (!payload || typeof payload !== 'object' || payload.role !== 'admin') return false;
    const now = Date.now();
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= now) {
      return false;
    }

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify('HMAC', key, sigBytes, payloadBytes);
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  if (isRateLimited(request)) {
    return Response.json(
      { error: 'Too many login attempts. Try again shortly.' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } }
    );
  }

  try {
    const body = await request.json();
    const password = String(body?.password || '').trim();
    const correctPassword = String(env?.ADMIN_PASSWORD || '').trim();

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

    const token = await createToken(getSigningSecret(env));
    return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { error: 'Invalid request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}