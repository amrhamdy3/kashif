/**
 * Tests for the Web Push half of kashif-api.
 * Run: node --test test-push.mjs   (Node 20+, no dependencies, no network)
 *
 * The encryption is checked against the worked example in RFC 8291 Appendix A,
 * so a bug in this implementation cannot hide behind a matching bug in its own
 * decryptor. Delivery, storage and the KV write budget are checked against a
 * stubbed push service and a KV stub that counts every write.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import worker, { scheduled } from './worker.js';
import {
  PUSH_LIMITS,
  b64uEncode,
  b64uDecode,
  concatBytes,
  encryptPayload,
  vapidToken,
  notificationFor,
  endpointAllowed,
  validateSubscription,
} from './push.js';
import {
  addDevice,
  removeDevice,
  loadDevices,
  deliverAlerts,
  __setPushFetch,
  deviceId,
} from './push-store.js';
import { runWatchCycle, hashToken } from './watch.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

/* ------------------------------------------------------------- fixtures */

const EVM_ADDRESS = '0x1111111111111111111111111111111111111111';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123:def456';
const ENDPOINT_2 = 'https://updates.push.services.mozilla.com/wpush/v2/ghi789';
const ENDPOINT_3 = 'https://web.push.apple.com/QGx9abc';

/** RFC 8291 Appendix A: inputs and the exact output for that plaintext. */
const RFC_8291 = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  expected: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

/* --------------------------------------------------------------- helpers */

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/**
 * The receiving side of RFC 8291, written the way a browser does it: it only
 * ever holds the user agent's private key, so it is the independent check on
 * what encryptPayload produced.
 */
async function decryptPush(body, { privateKey, uaPublic, authSecret }) {
  const salt = body.slice(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);

  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concatBytes(enc.encode('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, concatBytes(enc.encode('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16);
  const nonce = await hkdf(salt, ikm, concatBytes(enc.encode('Content-Encoding: nonce'), new Uint8Array([0])), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const padded = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, ciphertext));
  assert.equal(padded[padded.length - 1], 2, 'the last record must end with the 0x02 padding delimiter');
  return { text: dec.decode(padded.slice(0, -1)), recordSize, idLength, salt, asPublic };
}

/** A browser subscription: the keys a real PushSubscription.toJSON() returns. */
async function fakeSubscription(endpoint = ENDPOINT) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  return {
    subscription: {
      endpoint,
      expirationTime: null,
      keys: { p256dh: b64uEncode(uaPublic), auth: b64uEncode(authSecret) },
    },
    privateKey: pair.privateKey,
    uaPublic,
    authSecret,
  };
}

/** VAPID keys as the deployer would hold them: public point + private scalar. */
async function makeVapid() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicPoint = new Uint8Array(65);
  publicPoint[0] = 4;
  publicPoint.set(b64uDecode(jwk.x), 1);
  publicPoint.set(b64uDecode(jwk.y), 33);
  return {
    VAPID_PUBLIC_KEY: b64uEncode(publicPoint),
    VAPID_PRIVATE_KEY: jwk.d,
    verifyKey: pair.publicKey,
  };
}

function kvStub() {
  const map = new Map();
  const writes = [];
  return {
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value) { writes.push(key); map.set(key, value); },
    async delete(key) { writes.push(key); map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })) };
    },
    writesTo(prefix) { return writes.filter((key) => key.startsWith(prefix)).length; },
    _map: map,
    _writes: writes,
  };
}

async function pushEnv(overrides = {}) {
  const vapid = await makeVapid();
  return {
    WATCH_KV: kvStub(),
    VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: vapid.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: 'mailto:push@kashif.example',
    APP_ORIGIN: 'https://kashif-cqk.pages.dev',
    _vapid: vapid,
    ...overrides,
  };
}

function pushService({ status = 201 } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init, body: init.body, headers: init.headers });
    const code = typeof status === 'function' ? status(calls.length) : status;
    const headers = code === 429 ? { 'retry-after': '120' } : {};
    return new Response(null, { status: code, headers });
  };
  fn.calls = calls;
  return fn;
}

function watchRecord(overrides = {}) {
  return {
    id: 'w_test',
    address: EVM_ADDRESS,
    chains: ['ethereum'],
    token_hash: 'deadbeef',
    created_at: '2026-12-01T00:00:00.000Z',
    last_checked_at: '2026-12-11T00:00:00.000Z',
    checks: 1,
    snapshot: { chains: {} },
    alerts: [],
    ...overrides,
  };
}

const ALERTS = [{
  id: 'new_unlimited_approval-ethereum-abc123',
  at: '2026-12-11T15:00:00.000Z',
  kind: 'new_unlimited_approval',
  level: 'high',
  chain: 'ethereum',
  ar: 'تصريح صرف غير محدود جديد على ethereum: العقد 0x99999999 يقدر يسحب التوكن كله في أي وقت.',
  en: 'New unlimited approval on ethereum: contract 0x99999999 can move all of the token at any time.',
}];

/* --------------------------------------------------------- encryption */

test('RFC 8291 Appendix A: the encrypted body matches the published example byte for byte', async () => {
  const asPublic = b64uDecode(RFC_8291.asPublic);
  const asKeyPair = {
    privateKey: await crypto.subtle.importKey('jwk', {
      kty: 'EC',
      crv: 'P-256',
      d: RFC_8291.asPrivate,
      x: b64uEncode(asPublic.slice(1, 33)),
      y: b64uEncode(asPublic.slice(33, 65)),
      ext: true,
    }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
    publicKey: await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
  };

  const body = await encryptPayload({
    uaPublic: b64uDecode(RFC_8291.uaPublic),
    authSecret: b64uDecode(RFC_8291.authSecret),
    plaintext: enc.encode(RFC_8291.plaintext),
    asKeyPair,
    salt: b64uDecode(RFC_8291.salt),
  });

  assert.equal(b64uEncode(body), RFC_8291.expected);
  // The header the RFC describes: salt(16) | rs(4) | idlen(1) | keyid(65) = 86 octets.
  assert.equal(body[20], 65);
  assert.equal(new DataView(body.buffer, 16, 4).getUint32(0), 4096);
  assert.equal(body.length, 86 + enc.encode(RFC_8291.plaintext).length + 1 + 16);
});

test('a fresh subscription round-trips: the device can read what the server encrypted', async () => {
  const device = await fakeSubscription();
  const payload = notificationFor(watchRecord(), ALERTS, 'ar');
  const body = await encryptPayload({
    uaPublic: device.uaPublic,
    authSecret: device.authSecret,
    plaintext: enc.encode(JSON.stringify(payload)),
  });
  const opened = await decryptPush(body, device);
  const received = JSON.parse(opened.text);
  assert.equal(received.title, payload.title);
  assert.equal(received.level, 'high');
  assert.equal(opened.idLength, 65);
  assert.notEqual(opened.salt.join(','), '0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0', 'the salt must be random, not zero');
});

test('two sends of the same alert produce different ciphertext', async () => {
  const device = await fakeSubscription();
  const args = { uaPublic: device.uaPublic, authSecret: device.authSecret, plaintext: enc.encode('same text') };
  const first = await encryptPayload(args);
  const second = await encryptPayload(args);
  assert.notEqual(b64uEncode(first), b64uEncode(second), 'a fresh ephemeral key and salt every message');
  assert.equal((await decryptPush(first, device)).text, 'same text');
  assert.equal((await decryptPush(second, device)).text, 'same text');
});

test('a malformed subscription is refused before anything is sent', async () => {
  assert.throws(() => validateSubscription({ endpoint: ENDPOINT, keys: { p256dh: 'AAAA', auth: 'AAAA' } }), /p256dh/);
  assert.throws(() => validateSubscription({ endpoint: ENDPOINT, keys: {} }), /required/);
  await assert.rejects(
    encryptPayload({ uaPublic: new Uint8Array(10), authSecret: new Uint8Array(16), plaintext: enc.encode('x') }),
    /p256dh/,
  );
});

/* --------------------------------------------------------------- vapid */

test('VAPID: the JWT is ES256, carries the endpoint origin, and verifies', async () => {
  const env = await pushEnv();
  const now = Date.UTC(2026, 11, 11, 12, 0, 0);
  const token = await vapidToken(env, ENDPOINT, { now });
  const [header, body, signature] = token.split('.');
  assert.equal(header.split('.').length, 1);

  const decodedHeader = JSON.parse(dec.decode(b64uDecode(header)));
  assert.deepEqual(decodedHeader, { typ: 'JWT', alg: 'ES256' });

  const decodedBody = JSON.parse(dec.decode(b64uDecode(body)));
  assert.equal(decodedBody.aud, 'https://fcm.googleapis.com');
  assert.equal(decodedBody.sub, 'mailto:push@kashif.example');
  const exp = decodedBody.exp;
  assert.ok(exp > now / 1000, 'exp is in the future');
  assert.ok(exp <= now / 1000 + 24 * 60 * 60, 'RFC 8292 forbids more than 24 hours');

  const verified = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    env._vapid.verifyKey,
    b64uDecode(signature),
    enc.encode(`${header}.${body}`),
  );
  assert.equal(verified, true, 'the signature must check out against the public key we publish');
});

test('VAPID: one signature per push service per run, not per device', async () => {
  const env = await pushEnv();
  const cache = new Map();
  const first = await vapidToken(env, ENDPOINT, { cache });
  const second = await vapidToken(env, ENDPOINT, { cache });
  assert.equal(first, second, 'the second device on FCM reuses the token');
  const other = await vapidToken(env, ENDPOINT_2, { cache });
  assert.notEqual(first, other, 'Mozilla gets its own audience');
  assert.equal(JSON.parse(dec.decode(b64uDecode(other.split('.')[1]))).aud, 'https://updates.push.services.mozilla.com');
});

test('VAPID: without keys the server refuses to pretend it can push', async () => {
  await assert.rejects(vapidToken({}, ENDPOINT), (err) => err.code === 'push_not_configured');
  await assert.rejects(vapidToken({ VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y' }, ENDPOINT), (err) => err.code === 'push_not_configured');
});

test('push endpoints are limited to real push services', async () => {
  assert.equal(endpointAllowed(ENDPOINT), true);
  assert.equal(endpointAllowed(ENDPOINT_2), true);
  assert.equal(endpointAllowed(ENDPOINT_3), true);
  assert.equal(endpointAllowed('https://example.com/collect'), false);
  assert.equal(endpointAllowed('http://fcm.googleapis.com/x'), false, 'plain http is refused');
  assert.equal(endpointAllowed('https://127.0.0.1/x'), false, 'no IP literals');
  assert.equal(endpointAllowed('https://localhost/x'), false);
  assert.equal(endpointAllowed('not a url'), false);
  assert.equal(endpointAllowed('https://example.com/x', { PUSH_ALLOWED_HOSTS: '*' }), true);
  assert.equal(endpointAllowed('https://push.example.org/x', { PUSH_ALLOWED_HOSTS: 'example.org' }), true);
});

/* --------------------------------------------------------- the payload */

test('notification: Arabic by default, one tag per watch, no token and no address', () => {
  const payload = notificationFor(watchRecord({ id: 'w_abc' }), ALERTS, 'ar');
  assert.equal(payload.title, 'كاشف: تنبيه خطير على عنوانك');
  assert.ok(payload.body.includes('تصريح صرف غير محدود'));
  assert.equal(payload.tag, 'kashif-w_abc');
  assert.equal(payload.level, 'high');
  assert.equal(payload.url, '/?tab=watch');
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes('deadbeef'), 'never the token hash');
  assert.ok(!serialized.includes(EVM_ADDRESS), 'never the watched address');
  assert.ok(Buffer.byteLength(serialized) < PUSH_LIMITS.maxPayloadBytes);
});

test('notification: English when the device asked for English, and long text is clipped', () => {
  const english = notificationFor(watchRecord(), ALERTS, 'en');
  assert.equal(english.title, 'Kashif: urgent on your watched address');
  assert.ok(english.body.startsWith('New unlimited approval'));

  const long = notificationFor(watchRecord(), [{
    level: 'info',
    ar: 'ا'.repeat(600),
    en: 'x'.repeat(600),
  }], 'ar');
  assert.ok(Array.from(long.body).length <= 200, 'the body stays readable on a lock screen');
});

test('notification: several alerts become one notification that says how many', () => {
  const many = [ALERTS[0], { ...ALERTS[0], id: 'b', level: 'info', ar: 'عملية جديدة على ethereum.' }];
  const payload = notificationFor(watchRecord(), many, 'ar');
  assert.equal(payload.count, 2);
  assert.ok(payload.body.includes('+1'));
});

/* -------------------------------------------------------------- storage */

test('subscribe: the watch token is the only thing that can attach a device', async () => {
  const env = await pushEnv();
  const device = await fakeSubscription();
  const watch = watchRecord();
  env.WATCH_KV._map.set(`w:${watch.id}`, JSON.stringify(watch));

  const ok = await addDevice(env, watch, { subscription: device.subscription, lang: 'ar', ua: 'Mozilla/5.0' });
  assert.equal(ok.devices, 1);
  assert.ok(ok.device.id.startsWith('d_'));

  const stored = await loadDevices(env, watch.id);
  assert.equal(stored.subs.length, 1);
  assert.equal(stored.subs[0].endpoint, ENDPOINT);
  assert.equal(stored.subs[0].lang, 'ar');

  // Same browser again: one record, not two, and it keeps its id.
  const again = await addDevice(env, watch, { subscription: device.subscription, lang: 'en' });
  assert.equal(again.devices, 1);
  assert.equal((await loadDevices(env, watch.id)).subs[0].lang, 'en');
});

test('subscribe: a device with no valid keys or an unknown push service is refused', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  await assert.rejects(
    addDevice(env, watch, { subscription: { endpoint: 'https://example.com/x', keys: { p256dh: b64uEncode(new Uint8Array(65)), auth: b64uEncode(new Uint8Array(16)) } } }),
    (err) => err.code === 'push_bad_endpoint',
  );
  await assert.rejects(
    addDevice(env, watch, { subscription: { endpoint: ENDPOINT, keys: { p256dh: 'short', auth: 'short' } } }),
    (err) => err.code === 'push_bad_subscription',
  );
  assert.equal(await loadDevices(env, watch.id), null, 'a refused subscription writes nothing');
});

test('subscribe: the per-watch device cap holds', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  for (let i = 0; i < PUSH_LIMITS.maxDevicesPerWatch; i += 1) {
    const device = await fakeSubscription(`https://fcm.googleapis.com/fcm/send/device-${i}`);
    await addDevice(env, watch, { subscription: device.subscription });
  }
  const extra = await fakeSubscription('https://fcm.googleapis.com/fcm/send/device-extra');
  await assert.rejects(addDevice(env, watch, { subscription: extra.subscription }), (err) => err.code === 'push_device_limit');
});

test('unsubscribe: one device leaves, the last one takes the record with it', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const first = await fakeSubscription(ENDPOINT);
  const second = await fakeSubscription(ENDPOINT_2);
  await addDevice(env, watch, { subscription: first.subscription });
  await addDevice(env, watch, { subscription: second.subscription });

  const one = await removeDevice(env, watch.id, ENDPOINT);
  assert.deepEqual(one, { removed: true, devices: 1 });

  const last = await removeDevice(env, watch.id, ENDPOINT_2);
  assert.deepEqual(last, { removed: true, devices: 0 });
  assert.equal(env.WATCH_KV._map.has(`pu:${watch.id}`), false, 'no empty record is left behind');

  const missing = await removeDevice(env, watch.id, ENDPOINT);
  assert.equal(missing.removed, false, 'unsubscribing twice is not an error');
});

/* ------------------------------------------------------------- delivery */

test('delivery: a healthy device costs zero KV writes', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const device = await fakeSubscription();
  await addDevice(env, watch, { subscription: device.subscription });
  const before = env.WATCH_KV.writesTo('pu:');

  const service = pushService({ status: 201 });
  const result = await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });

  assert.equal(result.sent, 1);
  assert.equal(result.failed, 0);
  assert.equal(result.pruned, 0);
  assert.equal(env.WATCH_KV.writesTo('pu:'), before, '96 cron runs a day must not burn the write budget');
});

test('delivery: the request carries the headers a push service needs', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const device = await fakeSubscription();
  await addDevice(env, watch, { subscription: device.subscription });

  const service = pushService({ status: 201 });
  await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });
  const call = service.calls[0];

  assert.equal(call.init.method, 'POST');
  assert.equal(call.url, ENDPOINT);
  assert.equal(call.headers['content-encoding'], 'aes128gcm');
  assert.equal(call.headers['content-type'], 'application/octet-stream');
  assert.equal(call.headers.ttl, String(PUSH_LIMITS.ttlSeconds));
  assert.equal(call.headers.urgency, 'high', 'an unlimited approval is not a normal-urgency alert');
  assert.ok(call.headers.authorization.startsWith('vapid t='));
  assert.ok(call.headers.authorization.includes(`, k=${env.VAPID_PUBLIC_KEY}`));

  const opened = await decryptPush(call.body, device);
  const payload = JSON.parse(opened.text);
  assert.equal(payload.watch, watch.id);
  assert.ok(payload.body.length > 0);
});

test('delivery: a device that is gone (410) is dropped with exactly one write', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const gone = await fakeSubscription(ENDPOINT);
  const alive = await fakeSubscription(ENDPOINT_2);
  await addDevice(env, watch, { subscription: gone.subscription });
  await addDevice(env, watch, { subscription: alive.subscription });
  const before = env.WATCH_KV.writesTo('pu:');

  const service = pushService({ status: (call) => (call === 1 ? 410 : 201) });
  const result = await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });

  assert.equal(result.sent, 1);
  assert.equal(result.pruned, 1);
  assert.equal(env.WATCH_KV.writesTo('pu:'), before + 1);
  const stored = await loadDevices(env, watch.id);
  assert.equal(stored.subs.length, 1);
  assert.equal(stored.subs[0].endpoint, ENDPOINT_2);
});

test('delivery: a failing service is retried, then the device is dropped on the third strike', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const device = await fakeSubscription();
  await addDevice(env, watch, { subscription: device.subscription });
  const service = pushService({ status: 500 });

  const first = await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });
  assert.equal(first.failed, 1);
  assert.equal(first.pruned, 0);
  assert.equal((await loadDevices(env, watch.id)).subs[0].fails, 1);

  await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });
  const third = await deliverAlerts(env, watch, ALERTS, { fetchImpl: service });
  assert.equal(third.pruned, 1);
  assert.equal(await loadDevices(env, watch.id), null, 'three failures in a row and we stop trying');
});

test('delivery: a network error is a failure, not a crash', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const device = await fakeSubscription();
  await addDevice(env, watch, { subscription: device.subscription });

  const result = await deliverAlerts(env, watch, ALERTS, { fetchImpl: async () => { throw new Error('socket hang up'); } });
  assert.equal(result.failed, 1);
  assert.equal(result.sent, 0);
});

test('delivery: the per-run cap keeps one bad cycle inside the CPU budget', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  for (let i = 0; i < 4; i += 1) {
    const device = await fakeSubscription(`https://fcm.googleapis.com/fcm/send/cap-${i}`);
    await addDevice(env, watch, { subscription: device.subscription });
  }
  const service = pushService({ status: 201 });
  const result = await deliverAlerts(env, watch, ALERTS, { fetchImpl: service, maxPerRun: 2 });
  assert.equal(result.sent, 2);
  assert.equal(result.capped, 2);
  assert.equal(service.calls.length, 2);
});

test('delivery: two watches alerting in one run share the single run budget', async () => {
  const env = await pushEnv();
  const budget = { remaining: 3 };
  const first = watchRecord({ id: 'w_first' });
  const second = watchRecord({ id: 'w_second' });

  for (const [watch, endpoints] of [[first, [ENDPOINT, ENDPOINT_2]], [second, [ENDPOINT_3, 'https://fcm.googleapis.com/fcm/send/fourth']]]) {
    for (const endpoint of endpoints) {
      const device = await fakeSubscription(endpoint);
      await addDevice(env, watch, { subscription: device.subscription });
    }
  }

  const service = pushService({ status: 201 });
  const a = await deliverAlerts(env, first, ALERTS, { fetchImpl: service, budget });
  const b = await deliverAlerts(env, second, ALERTS, { fetchImpl: service, budget });

  assert.equal(a.sent + b.sent, 3, 'the whole run sends three, not three per watch');
  assert.equal(a.capped + b.capped, 1);
  assert.equal(budget.remaining, 0);
  assert.equal(service.calls.length, 3, 'and the CPU cost is bounded by the run, not by the number of watches');
});

test('delivery: unconfigured or deviceless is a quiet no-op', async () => {
  const watch = watchRecord();
  const bare = { WATCH_KV: kvStub() };
  assert.equal((await deliverAlerts(bare, watch, ALERTS, { fetchImpl: pushService() })).skipped, 'not_configured');

  const env = await pushEnv();
  assert.equal((await deliverAlerts(env, watch, ALERTS, { fetchImpl: pushService() })).skipped, 'no_devices');
  assert.equal((await deliverAlerts(env, watch, [], { fetchImpl: pushService() })).skipped, 'no_alerts');
});

/* ---------------------------------------------------------------- routes */

function jsonRequest(path, body, headers = {}) {
  return new Request(`https://api.example.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.90', ...headers },
    body: JSON.stringify(body),
  });
}

test('GET /v1/push/key publishes the key the app subscribes with, and 503s when unset', async () => {
  const env = await pushEnv();
  const res = await worker.fetch(new Request('https://api.example.com/v1/push/key', { headers: { 'cf-connecting-ip': '203.0.113.91' } }), env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.public_key, env.VAPID_PUBLIC_KEY);
  assert.equal(b64uDecode(body.public_key).length, 65);

  const bare = await worker.fetch(new Request('https://api.example.com/v1/push/key', { headers: { 'cf-connecting-ip': '203.0.113.92' } }), { WATCH_KV: kvStub() });
  assert.equal(bare.status, 503);
  assert.equal((await bare.json()).error.code, 'push_not_configured');
});

test('POST /v1/push/subscribe needs the watch token, and a wrong one changes nothing', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  env.WATCH_KV._map.set(`w:${watch.id}`, JSON.stringify(watch));
  const device = await fakeSubscription();

  const wrong = await worker.fetch(jsonRequest('/v1/push/subscribe', {
    watch_id: watch.id, token: 'wrong-token', subscription: device.subscription,
  }), env);
  assert.equal(wrong.status, 404);
  assert.equal(await loadDevices(env, watch.id), null);

  const right = await worker.fetch(jsonRequest('/v1/push/subscribe', {
    watch_id: watch.id, token: 'right-token', subscription: device.subscription, lang: 'en',
  }, { 'user-agent': 'Mozilla/5.0 (Android)' }), { ...env, WATCH_KV: withToken(env.WATCH_KV, watch) });
  assert.equal(right.status, 201);
  const created = await right.json();
  assert.equal(created.ok, true);
  assert.equal(created.devices, 1);
});

test('POST /v1/push/subscribe is refused without VAPID keys, and GET is not allowed', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const kv = withToken(env.WATCH_KV, watch);
  const device = await fakeSubscription();

  const unconfigured = await worker.fetch(jsonRequest('/v1/push/subscribe', {
    watch_id: watch.id, token: 'right-token', subscription: device.subscription,
  }), { WATCH_KV: kv });
  assert.equal(unconfigured.status, 503);
  assert.equal((await unconfigured.json()).error.code, 'push_not_configured');

  const get = await worker.fetch(new Request('https://api.example.com/v1/push/subscribe', { headers: { 'cf-connecting-ip': '203.0.113.93' } }), { ...env, WATCH_KV: kv });
  assert.equal(get.status, 405);
});

test('POST /v1/push/unsubscribe removes the device and reports what is left', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const kv = withToken(env.WATCH_KV, watch);
  const device = await fakeSubscription();

  await worker.fetch(jsonRequest('/v1/push/subscribe', { watch_id: watch.id, token: 'right-token', subscription: device.subscription }), { ...env, WATCH_KV: kv });
  const res = await worker.fetch(jsonRequest('/v1/push/unsubscribe', { watch_id: watch.id, token: 'right-token', endpoint: ENDPOINT }), { ...env, WATCH_KV: kv });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.removed, true);
  assert.equal(body.devices, 0);
});

test('deleting a watch deletes its push devices too', async () => {
  const env = await pushEnv();
  const watch = watchRecord();
  const kv = withToken(env.WATCH_KV, watch);
  const device = await fakeSubscription();
  await worker.fetch(jsonRequest('/v1/push/subscribe', { watch_id: watch.id, token: 'right-token', subscription: device.subscription }), { ...env, WATCH_KV: kv });
  assert.ok(await loadDevices(env, watch.id));

  const removed = await worker.fetch(new Request(`https://api.example.com/v1/watch/${watch.id}?token=right-token`, {
    method: 'DELETE', headers: { 'cf-connecting-ip': '203.0.113.94' },
  }), { ...env, WATCH_KV: kv });
  assert.equal(removed.status, 200);
  assert.equal(await loadDevices(env, watch.id), null, 'no subscription outlives the watch it belonged to');
});

const TOKEN_HASH = await hashToken('right-token');

/** Stores a watch whose token hashes to the value the record already carries. */
function withToken(kv, record) {
  // hashToken('right-token') for the fixed test token, computed once here so the
  // record matches what getWatch() will hash at request time.
  kv._map.set(`w:${record.id}`, JSON.stringify({ ...record, token_hash: TOKEN_HASH }));
  return kv;
}


/* ------------------------------------------------------------------ cron */

test('cycle: onAlerts fires only when a diff produced alerts', async () => {
  const env = await pushEnv();
  const watch = watchRecord({ snapshot: { chains: { ethereum: { native: '1.0', tokens: [], approvals: [], tx_hashes: [] } } } });
  env.WATCH_KV._map.set(`w:${watch.id}`, JSON.stringify(watch));

  const seen = [];
  const inspect = async () => ({
    checked_at: new Date().toISOString(),
    total_usd_estimate: null,
    chains: [{ chain: 'ethereum', native: { balance: '2.0', usd: null }, tokens: [], approvals: { available: true, items: [] }, history: { items: [] }, fees: { recent_native: '0' } }],
  });

  await runWatchCycle(env, { inspect, onAlerts: ({ record, alerts }) => { seen.push({ id: record.id, alerts }); } });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].id, watch.id);
  assert.ok(seen[0].alerts.some((a) => a.kind === 'balance_change'));
});

test('cycle: a push that throws never costs the user the stored alert', async () => {
  const env = await pushEnv();
  const watch = watchRecord({ snapshot: { chains: { ethereum: { native: '1.0', tokens: [], approvals: [], tx_hashes: [] } } } });
  env.WATCH_KV._map.set(`w:${watch.id}`, JSON.stringify(watch));

  const inspect = async () => ({
    checked_at: new Date().toISOString(),
    total_usd_estimate: null,
    chains: [{ chain: 'ethereum', native: { balance: '3.0', usd: null }, tokens: [], approvals: { available: true, items: [] }, history: { items: [] }, fees: { recent_native: '0' } }],
  });

  const result = await runWatchCycle(env, { inspect, onAlerts: () => { throw new Error('push exploded'); } });
  assert.equal(result.checked, 1);
  const stored = JSON.parse(env.WATCH_KV._map.get(`w:${watch.id}`));
  assert.ok(stored.alerts.length >= 1, 'the alert is in the record even though the push hook threw');
});

test('end to end: the scheduled cycle pushes the alert to the device', async () => {
  stubUpstreams();
  const env = await pushEnv();
  const watch = watchRecord({
    last_checked_at: '2026-12-11T00:00:00.000Z',
    snapshot: { chains: { ethereum: { native: '1.0', native_usd: null, tokens: [], approvals: [], tx_hashes: [], fees_recent: '0' } } },
  });
  env.WATCH_KV._map.set(`w:${watch.id}`, JSON.stringify(watch));

  const device = await fakeSubscription();
  await addDevice(env, watch, { subscription: device.subscription, lang: 'ar' });

  const service = pushService({ status: 201 });
  __setPushFetch(service);

  const waits = [];
  await scheduled({ cron: '*/15 * * * *' }, env, { waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
  __setPushFetch(null);

  assert.equal(service.calls.length, 1, 'one alert, one notification');
  const opened = await decryptPush(service.calls[0].body, device);
  const payload = JSON.parse(opened.text);
  assert.equal(payload.watch, watch.id);
  assert.ok(payload.title.includes('كاشف'));
  assert.ok(payload.body.includes('الرصيد'), 'the Arabic balance alert, ready for a lock screen');
});

/* --------------------------------------------------------------- helpers */

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
}

/** The few upstreams a single Ethereum read touches, and nothing else. */
function stubUpstreams() {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init.body ? JSON.parse(init.body) : null;
    if (body && body.jsonrpc) {
      if (body.method === 'eth_getBalance') return jsonResponse({ jsonrpc: '2.0', id: 1, result: '0x14d1120d7b160000' });
      if (body.method === 'eth_getTransactionCount') return jsonResponse({ jsonrpc: '2.0', id: 1, result: '0x1' });
      return jsonResponse({ jsonrpc: '2.0', id: 1, result: `0x${'0'.repeat(64)}` });
    }
    if (url.includes('coingecko')) return jsonResponse({ ethereum: { usd: 2000 } });
    if (url.includes('blockscout')) return jsonResponse({ items: [] });
    if (url.includes('mcp-keyless')) return new Response('', { status: 503 });
    throw new Error(`unstubbed upstream ${url}`);
  };
}

test('the health endpoint advertises push without leaking the private key', async () => {
  const env = await pushEnv();
  const res = await worker.fetch(new Request('https://api.example.com/health', { headers: { 'cf-connecting-ip': '203.0.113.95' } }), env);
  const body = await res.json();
  assert.equal(body.push.configured, true);
  assert.equal(body.push.public_key, env.VAPID_PUBLIC_KEY);
  assert.ok(body.features.includes('web-push'));
  assert.ok(!JSON.stringify(body).includes(env.VAPID_PRIVATE_KEY), 'the private key never leaves the secret store');
});
