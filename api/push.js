/**
 * kashif-push — Web Push for the watchtower, on WebCrypto alone.
 *
 * Two standards, both implemented here without a dependency:
 *   RFC 8292 (VAPID): an ES256 JWT that says which application server is
 *   sending, so the push service can refuse anyone else.
 *   RFC 8291 (aes128gcm): the alert body is encrypted to the device's own
 *   public key, so the push service relays ciphertext it cannot read.
 *
 * What this module never touches: the user's private keys, seed phrases or
 * signatures. The VAPID key is the server's own identity, not the wallet's.
 * The watch token never goes into a notification payload either.
 *
 * Runtime: Cloudflare Workers (and Node 20+ for the tests). No dependencies.
 */

export const PUSH_LIMITS = {
  maxDevicesPerWatch: 5,  // one person, a phone and a couple of browsers
  maxPayloadBytes: 3072,  // push services accept 4096; stay well under it
  ttlSeconds: 900,        // an alert that could not be delivered in 15 min is stale
  maxFails: 3,            // consecutive failed sends before a device is dropped
  maxPerRun: 6,           // pushes per cron run: 6 x ~0.95 ms of crypto fits the free 10 ms CPU budget
  jwtSeconds: 12 * 60 * 60, // RFC 8292 allows up to 24h; half of that is plenty
};

/** Push services we will POST to. Anything else is refused (see endpointAllowed). */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
];

const enc = new TextEncoder();

export function pushError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/* ------------------------------------------------------------------ bytes */

function toBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (typeof value === 'string') return enc.encode(value);
  throw pushError('push_bad_value', 'expected bytes or a string');
}

export function concatBytes(...parts) {
  const list = parts.map(toBytes);
  const total = list.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of list) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function b64uEncode(value) {
  const bytes = toBytes(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64uDecode(text) {
  const clean = String(text || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean.length % 4 ? clean + '='.repeat(4 - (clean.length % 4)) : clean;
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function jsonBytes(value) {
  return enc.encode(JSON.stringify(value));
}

/** Base64url that a stranger typed: null instead of a thrown DOMException. */
function decodeExact(value, length) {
  try {
    const bytes = b64uDecode(value);
    return bytes.length === length ? bytes : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------- vapid keys */

export function pushConfigured(env) {
  return Boolean(env && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

/**
 * RFC 8292 asks for a contact in `sub`. We use the deployer's own value; if it
 * is missing we fall back to the site origin, which the push services accept,
 * and refuse to send at all when there is neither.
 */
export function pushSubject(env) {
  const explicit = String(env?.VAPID_SUBJECT || '').trim();
  if (explicit) return explicit;
  const origin = String(env?.APP_ORIGIN || env?.ALLOWED_ORIGIN || '').trim();
  if (/^https?:\/\/[^/]+/i.test(origin)) return origin;
  return null;
}

const privateKeyCache = new Map();

async function vapidPrivateKey(env) {
  const publicKey = b64uDecode(env.VAPID_PUBLIC_KEY);
  const scalar = b64uDecode(env.VAPID_PRIVATE_KEY);
  if (publicKey.length !== 65 || publicKey[0] !== 4) {
    throw pushError('push_not_configured', 'VAPID_PUBLIC_KEY must be a 65-byte uncompressed P-256 point');
  }
  if (scalar.length !== 32) {
    throw pushError('push_not_configured', 'VAPID_PRIVATE_KEY must be a 32-byte P-256 scalar');
  }
  const cacheKey = b64uEncode(scalar);
  const cached = privateKeyCache.get(cacheKey);
  if (cached) return cached;
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: b64uEncode(scalar),
    x: b64uEncode(publicKey.slice(1, 33)),
    y: b64uEncode(publicKey.slice(33, 65)),
    ext: true,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  privateKeyCache.set(cacheKey, key);
  return key;
}

/**
 * The signed VAPID JWT for one push endpoint. The audience is the endpoint's
 * origin, so a token minted for FCM is useless at Mozilla. `cache` is an
 * optional Map: one cron run usually has several devices on the same service,
 * and one signature per audience is enough.
 */
export async function vapidToken(env, endpoint, { now = Date.now(), cache = null } = {}) {
  if (!pushConfigured(env)) throw pushError('push_not_configured', 'push is not configured on this deployment (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)');
  const subject = pushSubject(env);
  if (!subject) throw pushError('push_not_configured', 'VAPID_SUBJECT is not set, and APP_ORIGIN is not an absolute URL to fall back on');

  let audience;
  try {
    audience = new URL(endpoint).origin;
  } catch {
    throw pushError('push_bad_endpoint', 'the push endpoint is not a valid URL');
  }

  const seconds = Math.floor(now / 1000);
  if (cache && cache.has(audience)) {
    const hit = cache.get(audience);
    if (hit.exp - seconds > 600) return hit.token;
  }

  const signingInput = `${b64uEncode(jsonBytes({ typ: 'JWT', alg: 'ES256' }))}.${b64uEncode(jsonBytes({
    aud: audience,
    exp: seconds + PUSH_LIMITS.jwtSeconds,
    sub: subject,
  }))}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await vapidPrivateKey(env),
    enc.encode(signingInput),
  );
  const token = `${signingInput}.${b64uEncode(signature)}`;
  if (cache) cache.set(audience, { token, exp: seconds + PUSH_LIMITS.jwtSeconds });
  return token;
}

/* -------------------------------------------------------------- encryption */

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', toBytes(ikm), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: toBytes(salt), info: toBytes(info) },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/**
 * RFC 8291 payload encryption, single record.
 *
 * `asKeyPair` and `salt` exist so the RFC's own test vector can pin them; in
 * production both are fresh per message.
 */
export async function encryptPayload({ uaPublic, authSecret, plaintext, asKeyPair = null, salt = null, recordSize = 4096 }) {
  const ua = toBytes(uaPublic);
  const auth = toBytes(authSecret);
  if (ua.length !== 65 || ua[0] !== 4) throw pushError('push_bad_subscription', 'subscription key p256dh is not a 65-byte uncompressed P-256 point');
  if (auth.length !== 16) throw pushError('push_bad_subscription', 'subscription auth secret must be 16 bytes');
  const pair = asKeyPair || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));

  const ikm = await hkdf(
    auth,
    shared,
    concatBytes(enc.encode('WebPush: info'), new Uint8Array([0]), ua, asPublic),
    32,
  );

  const saltBytes = salt ? toBytes(salt) : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(saltBytes, ikm, concatBytes(enc.encode('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16);
  const nonce = await hkdf(saltBytes, ikm, concatBytes(enc.encode('Content-Encoding: nonce'), new Uint8Array([0])), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 },
    aesKey,
    concatBytes(toBytes(plaintext), new Uint8Array([2])), // 0x02: last (and only) record
  ));

  const header = new Uint8Array(16 + 4 + 1 + 65);
  header.set(saltBytes, 0);
  new DataView(header.buffer).setUint32(16, recordSize);
  header[20] = 65;
  header.set(asPublic, 21);

  return concatBytes(header, ciphertext);
}

/* ---------------------------------------------------------------- endpoints */

export function endpointAllowed(endpoint, env = {}) {
  let url;
  try {
    url = new URL(String(endpoint || ''));
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || host.includes(':')) return false;

  const configured = String(env.PUSH_ALLOWED_HOSTS || '').trim();
  if (configured === '*') return true;
  const hosts = configured
    ? configured.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
    : PUSH_HOSTS;
  return hosts.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

/* ----------------------------------------------------------------- sending */

export function validateSubscription(subscription) {
  const endpoint = String(subscription?.endpoint || '');
  if (!endpoint) throw pushError('push_bad_subscription', 'subscription.endpoint is required');
  const p256dh = String(subscription?.keys?.p256dh || '');
  const auth = String(subscription?.keys?.auth || '');
  if (!p256dh || !auth) throw pushError('push_bad_subscription', 'subscription.keys.p256dh and subscription.keys.auth are required');
  if (!decodeExact(p256dh, 65)) throw pushError('push_bad_subscription', 'subscription.keys.p256dh is not a P-256 public key');
  if (!decodeExact(auth, 16)) throw pushError('push_bad_subscription', 'subscription.keys.auth must be 16 bytes');
  return { endpoint, p256dh, auth };
}

/**
 * POST one notification to one device.
 * Returns { ok, status, gone }: `gone` means the subscription no longer exists
 * (404/410) and the caller should drop it instead of retrying forever.
 */
export async function sendPush(env, subscription, payload, { fetchImpl = fetch, now = Date.now(), tokenCache = null } = {}) {
  const { endpoint, p256dh, auth } = validateSubscription(subscription);
  if (!endpointAllowed(endpoint, env)) throw pushError('push_bad_endpoint', 'that push endpoint is not a known push service');

  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const plaintext = enc.encode(body);
  if (plaintext.length > PUSH_LIMITS.maxPayloadBytes) {
    throw pushError('push_payload_too_large', `notification payload is ${plaintext.length} bytes, the limit here is ${PUSH_LIMITS.maxPayloadBytes}`);
  }

  const encrypted = await encryptPayload({ uaPublic: b64uDecode(p256dh), authSecret: b64uDecode(auth), plaintext });
  const jwt = await vapidToken(env, endpoint, { now, cache: tokenCache });
  const level = typeof payload === 'string' ? 'normal' : payload?.level;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(PUSH_LIMITS.ttlSeconds),
      urgency: level === 'high' ? 'high' : 'normal',
    },
    body: encrypted,
  });

  const status = Number(response?.status || 0);
  return {
    ok: Boolean(response?.ok),
    status,
    gone: status === 404 || status === 410,
    retryAfter: response?.headers?.get?.('retry-after') || null,
  };
}

/* --------------------------------------------------------------- the alert */

function clip(text, limit) {
  const chars = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
  if (chars.length <= limit) return chars.join('');
  return `${chars.slice(0, limit - 1).join('')}…`;
}

/**
 * Turns the watchtower's alerts into one notification a person can read on a
 * lock screen. One notification per watch per cycle, tagged with the watch id
 * so a second alert replaces the first instead of stacking up.
 *
 * The payload carries no watch token and no address: it is the alert text, the
 * watch id and a link to the watch screen. Whoever holds the token opens it.
 */
export function notificationFor(watch, alerts, lang = 'ar', { at = new Date() } = {}) {
  const list = Array.isArray(alerts) ? alerts.filter(Boolean) : [];
  const high = list.filter((a) => a.level === 'high');
  const first = high[0] || list[0] || {};
  const arabic = lang !== 'en';
  const text = arabic ? first.ar : first.en;
  const more = list.length > 1
    ? (arabic ? ` (+${list.length - 1} كمان)` : ` (+${list.length - 1} more)`)
    : '';

  const title = arabic
    ? (high.length ? 'كاشف: تنبيه خطير على عنوانك' : 'كاشف: تغيير على عنوانك')
    : (high.length ? 'Kashif: urgent on your watched address' : 'Kashif: change on your watched address');

  return {
    title,
    body: `${clip(text || (arabic ? 'فيه تغيير على العنوان اللي بتراقبه.' : 'Something changed on the address you watch.'), 190)}${more}`,
    tag: `kashif-${watch.id}`,
    level: high.length ? 'high' : 'normal',
    watch: watch.id,
    count: list.length,
    url: '/?tab=watch',
    at: at.toISOString(),
  };
}
