/**
 * Push subscription storage and delivery for the watchtower.
 *
 * The whole account-free promise stays intact: a device proves it may receive
 * alerts for a watch by presenting that watch's token, exactly like reading the
 * watch does. What is stored is the push endpoint the browser gave us, its two
 * public values, a language and a user-agent string. No account, no email, no
 * address of a person.
 *
 * KV budget (free plan: 1,000 writes/day, 100,000 reads/day):
 *   subscribe            1 write
 *   unsubscribe          1 write (a delete when it was the last device)
 *   language change      1 write
 *   one cron delivery    1 read, 0 writes while the device is healthy
 * A successful send writes nothing, which is what keeps 96 cron runs a day from
 * eating the write budget.
 */

import {
  PUSH_LIMITS,
  notificationFor,
  pushConfigured,
  pushError,
  sendPush,
  endpointAllowed,
  validateSubscription,
} from './push.js';

const KEY = (watchId) => `pu:${watchId}`;

/** Delivery goes through one seam so the tests can watch it without the network. */
let pushFetch = (...args) => fetch(...args);
export function __setPushFetch(fn) {
  pushFetch = typeof fn === 'function' ? fn : ((...args) => fetch(...args));
}

function kv(env) {
  const store = env?.WATCH_KV;
  if (!store) throw pushError('push_not_configured', 'push storage is not configured on this deployment (bind WATCH_KV)');
  return store;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** One device id per endpoint, so subscribing twice updates instead of duplicating. */
export async function deviceId(endpoint) {
  return `d_${(await sha256Hex(endpoint)).slice(0, 20)}`;
}

export async function loadDevices(env, watchId) {
  const raw = await kv(env).get(KEY(watchId));
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (!Array.isArray(record.subs)) return null;
    return record;
  } catch {
    return null;
  }
}

async function saveDevices(env, watchId, record) {
  const store = kv(env);
  if (!record.subs.length) {
    await store.delete(KEY(watchId));
    return;
  }
  await store.put(KEY(watchId), JSON.stringify(record));
}

export function publicDevice(sub) {
  return {
    id: sub.id,
    lang: sub.lang,
    ua: sub.ua || null,
    created_at: sub.at,
    last_ok_at: sub.last_ok_at || null,
    fails: sub.fails || 0,
  };
}

/**
 * Registers this browser for this watch. `watch` is the record already checked
 * against the token by the caller, so a wrong token can never attach a device.
 */
export async function addDevice(env, watch, { subscription, lang = 'ar', ua = '', now = new Date() } = {}) {
  const { endpoint, p256dh, auth } = validateSubscription(subscription);
  if (!endpointAllowed(endpoint, env)) {
    throw pushError('push_bad_endpoint', 'that push endpoint is not a known push service');
  }
  const id = await deviceId(endpoint);
  const record = (await loadDevices(env, watch.id)) || { v: 1, watch: watch.id, at: now.toISOString(), subs: [] };
  const entry = {
    id,
    endpoint,
    p256dh,
    auth,
    lang: lang === 'en' ? 'en' : 'ar',
    ua: String(ua || '').slice(0, 120),
    at: now.toISOString(),
    fails: 0,
  };
  const existing = record.subs.findIndex((sub) => sub.id === id);
  if (existing >= 0) {
    // Same browser asking again: refresh the keys and language, keep the history.
    record.subs[existing] = { ...record.subs[existing], ...entry, at: record.subs[existing].at || entry.at };
  } else {
    if (record.subs.length >= PUSH_LIMITS.maxDevicesPerWatch) {
      throw pushError('push_device_limit', `this watch already has ${PUSH_LIMITS.maxDevicesPerWatch} devices receiving alerts; stop one first`);
    }
    record.subs.push(entry);
  }
  record.at = now.toISOString();
  await saveDevices(env, watch.id, record);
  return { device: publicDevice(entry), devices: record.subs.length };
}

export async function removeDevice(env, watchId, endpoint, { now = new Date() } = {}) {
  const record = await loadDevices(env, watchId);
  if (!record) return { removed: false, devices: 0 };
  const id = await deviceId(endpoint);
  const before = record.subs.length;
  record.subs = record.subs.filter((sub) => sub.id !== id && sub.endpoint !== endpoint);
  if (record.subs.length === before) return { removed: false, devices: before };
  record.at = now.toISOString();
  await saveDevices(env, watchId, record);
  return { removed: true, devices: record.subs.length };
}

/** Called when the watch itself is deleted, so no subscription is left behind. */
export async function dropWatch(env, watchId) {
  await kv(env).delete(KEY(watchId));
}

/**
 * Sends one notification per device for the alerts a cycle just produced.
 * Never throws: a broken push service must not break the watchtower.
 */
export async function deliverAlerts(env, watch, alerts, { now = new Date(), maxPerRun = PUSH_LIMITS.maxPerRun, budget = null, fetchImpl = null } = {}) {
  const result = { watch: watch?.id || null, sent: 0, failed: 0, pruned: 0, devices: 0, skipped: null, capped: 0 };
  if (!Array.isArray(alerts) || !alerts.length) {
    result.skipped = 'no_alerts';
    return result;
  }
  if (!pushConfigured(env)) {
    result.skipped = 'not_configured';
    return result;
  }

  let record;
  try {
    record = await loadDevices(env, watch.id);
  } catch (err) {
    result.skipped = 'storage_unavailable';
    return result;
  }
  if (!record || !record.subs.length) {
    result.skipped = 'no_devices';
    return result;
  }

  const send = fetchImpl || pushFetch;
  const tokenCache = new Map();
  // One budget for the whole cron invocation, not per watch: three watches
  // alerting in the same run must not multiply the CPU cost by three.
  const allowance = budget || { remaining: maxPerRun };
  const keep = [];
  let changed = false;

  for (const sub of record.subs) {
    if (allowance.remaining <= 0) {
      result.capped += 1;
      keep.push(sub);
      continue;
    }
    allowance.remaining -= 1;
    const payload = notificationFor(watch, alerts, sub.lang, { at: now });
    // Stored flat, sent in the shape a PushSubscription uses.
    const target = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    try {
      const response = await sendPush(env, target, payload, { fetchImpl: send, now: now.getTime(), tokenCache });
      if (response.ok) {
        result.sent += 1;
        keep.push({ ...sub, fails: 0 }); // in memory only: a healthy send writes nothing
        continue;
      }
      if (response.gone) {
        result.pruned += 1;
        changed = true;
        continue;
      }
      const fails = (sub.fails || 0) + 1;
      result.failed += 1;
      if (fails >= PUSH_LIMITS.maxFails) {
        result.pruned += 1;
        changed = true;
        continue;
      }
      if (fails !== (sub.fails || 0)) changed = true;
      keep.push({ ...sub, fails });
    } catch (err) {
      const fails = (sub.fails || 0) + 1;
      result.failed += 1;
      if (fails >= PUSH_LIMITS.maxFails || err?.code === 'push_bad_subscription' || err?.code === 'push_bad_endpoint') {
        result.pruned += 1;
        changed = true;
        continue;
      }
      changed = true;
      keep.push({ ...sub, fails });
    }
  }

  record.subs = keep;
  result.devices = keep.length;
  if (changed) {
    record.at = now.toISOString();
    try {
      await saveDevices(env, watch.id, record);
    } catch {
      result.skipped = result.skipped || 'storage_write_failed';
    }
  }
  return result;
}

/** What the health endpoint reports, without leaking a key. */
export function pushStatus(env) {
  return {
    configured: pushConfigured(env),
    subject_set: Boolean(env?.VAPID_SUBJECT || env?.APP_ORIGIN || env?.ALLOWED_ORIGIN),
    public_key: pushConfigured(env) ? String(env.VAPID_PUBLIC_KEY) : null,
    max_devices_per_watch: PUSH_LIMITS.maxDevicesPerWatch,
    ttl_seconds: PUSH_LIMITS.ttlSeconds,
  };
}
