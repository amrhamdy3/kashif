/**
 * Watchtower: registered public addresses, periodic re-checks, plain-language
 * alerts and a weekly report.
 *
 * What is stored: the public address you chose to watch, its chain list, a hash
 * of the read token, a compact snapshot and the alerts raised from it. No keys,
 * no seed phrases, no accounts, no email, no personal data.
 */

export const WATCH_LIMITS = {
  maxWatches: 10,
  perRun: 3,          // watches re-checked per cron invocation (subrequest budget)
  maxAlerts: 60,
  maxChains: 6,
  inactivityDays: 30, // an unread watch older than this is pruned
};

const KEY = (id) => `w:${id}`;

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export function newId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `w_${toHex(bytes)}`;
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)));
  return toHex(digest);
}

function kv(env) {
  const store = env?.WATCH_KV;
  if (!store) {
    const err = new Error('watch storage is not configured (bind WATCH_KV)');
    err.code = 'watch_not_configured';
    throw err;
  }
  return store;
}

/* -------------------------------------------------------------- snapshots */

export function snapshotFromWallet(wallet) {
  const chains = {};
  for (const chain of wallet.chains || []) {
    const tokens = (chain.tokens || []).map((t) => ({
      address: String(t.address).toLowerCase(),
      symbol: t.symbol || '',
      balance: t.balance,
      verified: Boolean(t.verified),
      suspicious: Boolean(t.suspicious),
    }));
    const approvals = (chain.approvals?.items || []).map((a) => ({
      token: String(a.token).toLowerCase(),
      spender: String(a.spender).toLowerCase(),
      allowance: a.allowance,
      unlimited: Boolean(a.unlimited),
    }));
    chains[chain.chain] = {
      native: chain.native?.balance ?? '0',
      native_usd: chain.native?.usd ?? null,
      tokens,
      approvals,
      approvals_available: Boolean(chain.approvals?.available),
      tx_hashes: (chain.history?.items || []).map((tx) => tx.hash).filter(Boolean).slice(0, 25),
      fees_recent: chain.fees?.recent_native ?? '0',
    };
  }
  return { at: new Date().toISOString(), total_usd: wallet.total_usd_estimate ?? null, chains };
}

function alert(kind, level, chain, ar, en, extra = {}) {
  return { id: `${kind}-${chain}-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), kind, level, chain, ar, en, ...extra };
}

/** Compares two snapshots and returns the alerts worth telling a person about. */
export function diffSnapshots(prev, next) {
  const alerts = [];
  if (!prev) return alerts;

  for (const [chainId, now] of Object.entries(next.chains || {})) {
    const before = prev.chains?.[chainId];
    if (!before) continue;

    // balance moved
    if (String(before.native) !== String(now.native)) {
      const delta = Number(now.native) - Number(before.native);
      const dir = delta > 0 ? 'زاد' : 'قل';
      const dirEn = delta > 0 ? 'increased' : 'decreased';
      alerts.push(alert(
        'balance_change', 'info', chainId,
        `الرصيد ${dir} على ${chainId}: بقى ${now.native} (كان ${before.native}).`,
        `Balance ${dirEn} on ${chainId}: now ${now.native} (was ${before.native}).`,
        { delta: String(Number(delta.toFixed(8))) },
      ));
    }

    // new outgoing/incoming transactions
    const beforeHashes = new Set(before.tx_hashes || []);
    const fresh = (now.tx_hashes || []).filter((hash) => !beforeHashes.has(hash));
    if (fresh.length) {
      alerts.push(alert(
        'new_transactions', 'info', chainId,
        `${fresh.length} عملية جديدة على ${chainId}.`,
        `${fresh.length} new transaction${fresh.length > 1 ? 's' : ''} on ${chainId}.`,
        { count: fresh.length, hashes: fresh.slice(0, 5) },
      ));
    }

    // tokens that appeared
    const beforeTokens = new Set((before.tokens || []).map((t) => t.address));
    const newTokens = (now.tokens || []).filter((t) => !beforeTokens.has(t.address));
    for (const token of newTokens) {
      if (token.suspicious) {
        alerts.push(alert(
          'suspicious_token', 'high', chainId,
          `ظهر توكن مشبوه جديد في المحفظة على ${chainId}: ${token.symbol || token.address.slice(0, 10)}. غالباً إسقاط جوي مزيف؛ متضغطش على أي لينك بتاعه ومتتفاعلش معاه.`,
          `A suspicious token appeared on ${chainId}: ${token.symbol || token.address.slice(0, 10)}. Likely a fake airdrop: do not click its links or interact with it.`,
          { token: token.address, symbol: token.symbol },
        ));
      } else {
        alerts.push(alert(
          'new_token', 'warning', chainId,
          `توكن جديد بقى في المحفظة على ${chainId}: ${token.symbol || token.address.slice(0, 10)} برصيد ${token.balance}.`,
          `A new token balance appeared on ${chainId}: ${token.symbol || token.address.slice(0, 10)} with ${token.balance}.`,
          { token: token.address, symbol: token.symbol },
        ));
      }
    }

    // approvals that appeared or went away
    const key = (a) => `${a.token}:${a.spender}`;
    const beforeApprovals = new Map((before.approvals || []).map((a) => [key(a), a]));
    const nowApprovals = new Map((now.approvals || []).map((a) => [key(a), a]));

    for (const [k, approval] of nowApprovals) {
      const old = beforeApprovals.get(k);
      if (!old) {
        alerts.push(alert(
          approval.unlimited ? 'new_unlimited_approval' : 'new_approval',
          approval.unlimited ? 'high' : 'warning',
          chainId,
          approval.unlimited
            ? `تصريح صرف غير محدود جديد على ${chainId}: العقد ${approval.spender.slice(0, 10)} يقدر يسحب التوكن ${approval.token.slice(0, 10)} كله في أي وقت.`
            : `تصريح صرف جديد على ${chainId} للعقد ${approval.spender.slice(0, 10)} بقيمة ${approval.allowance}.`,
          approval.unlimited
            ? `New unlimited approval on ${chainId}: contract ${approval.spender.slice(0, 10)} can move all of token ${approval.token.slice(0, 10)} at any time.`
            : `New token approval on ${chainId} for contract ${approval.spender.slice(0, 10)}, allowance ${approval.allowance}.`,
          { token: approval.token, spender: approval.spender },
        ));
      } else if (old.allowance !== approval.allowance && approval.unlimited) {
        alerts.push(alert(
          'approval_raised', 'high', chainId,
          `تصريح صرف قديم على ${chainId} اتغيّر لغير محدود للعقد ${approval.spender.slice(0, 10)}.`,
          `An existing approval on ${chainId} was raised to unlimited for contract ${approval.spender.slice(0, 10)}.`,
          { token: approval.token, spender: approval.spender },
        ));
      }
    }

    for (const [k, approval] of beforeApprovals) {
      if (!nowApprovals.has(k) && approval.unlimited) {
        alerts.push(alert(
          'approval_removed', 'info', chainId,
          `تصريح صرف غير محدود اتشال على ${chainId} (${approval.token.slice(0, 10)}). تمام.`,
          `An unlimited approval was removed on ${chainId} (${approval.token.slice(0, 10)}). Good.`,
          { token: approval.token, spender: approval.spender },
        ));
      }
    }
  }

  return alerts;
}

/* ------------------------------------------------------------------ store */

export async function countWatches(env) {
  const store = kv(env);
  const list = await store.list({ prefix: 'w:', limit: 1000 });
  return list.keys.length;
}

export async function createWatch(env, { address, chains, inspect }) {
  const store = kv(env);
  const total = await countWatches(env);
  if (total >= WATCH_LIMITS.maxWatches) {
    const err = new Error(`watch limit reached (${WATCH_LIMITS.maxWatches} addresses on the free plan)`);
    err.code = 'watch_limit';
    throw err;
  }

  const id = newId();
  const token = newToken();
  const wallet = await inspect(address, chains, 5);
  const record = {
    id,
    address,
    chains,
    token_hash: await hashToken(token),
    created_at: new Date().toISOString(),
    last_checked_at: wallet.checked_at,
    checks: 1,
    snapshot: snapshotFromWallet(wallet),
    alerts: [],
  };
  await store.put(KEY(id), JSON.stringify(record));
  return { id, token, record };
}

async function load(env, id) {
  const store = kv(env);
  const raw = await store.get(KEY(id));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function save(env, record) {
  const store = kv(env);
  if (record.alerts.length > WATCH_LIMITS.maxAlerts) {
    record.alerts = record.alerts.slice(0, WATCH_LIMITS.maxAlerts);
  }
  await store.put(KEY(record.id), JSON.stringify(record));
}

export async function getWatch(env, id, token) {
  const record = await load(env, id);
  if (!record) return null;
  if (!token) return null;
  const hash = await hashToken(token);
  if (hash !== record.token_hash) return null;
  return record;
}

export async function deleteWatch(env, id, token) {
  const record = await getWatch(env, id, token);
  if (!record) return null;
  const store = kv(env);
  await store.delete(KEY(id));
  return record;
}

export function publicView(record, { withAlerts = true } = {}) {
  if (!record) return null;
  return {
    id: record.id,
    address: record.address,
    chains: record.chains,
    created_at: record.created_at,
    last_checked_at: record.last_checked_at,
    checks: record.checks,
    total_usd: record.snapshot?.total_usd ?? null,
    chains_state: Object.fromEntries(
      Object.entries(record.snapshot?.chains || {}).map(([id, chain]) => [id, {
        native: chain.native,
        native_usd: chain.native_usd,
        tokens: (chain.tokens || []).length,
        suspicious_tokens: (chain.tokens || []).filter((t) => t.suspicious).length,
        unlimited_approvals: (chain.approvals || []).filter((a) => a.unlimited).length,
      }]),
    ),
    alerts: withAlerts ? record.alerts || [] : undefined,
  };
}

/* -------------------------------------------------------------------- cron */

/**
 * Re-checks the watches that have waited longest. `inspect(address, chains, limit)`
 * is injected so the same logic is testable without the network.
 *
 * `onAlerts({ record, alerts })` is the push hook: it runs after the record is
 * saved, so a push that fails can never cost the user their alert. A throw from
 * the hook is swallowed for the same reason.
 */
export async function runWatchCycle(env, { inspect, now = Date.now(), perRun = WATCH_LIMITS.perRun, onAlerts = null } = {}) {
  const store = kv(env);
  const list = await store.list({ prefix: 'w:', limit: 1000 });
  const records = [];
  for (const key of list.keys) {
    const raw = await store.get(key.name);
    if (raw) {
      try { records.push(JSON.parse(raw)); } catch { /* skip a corrupt record */ }
    }
  }
  records.sort((a, b) => new Date(a.last_checked_at).getTime() - new Date(b.last_checked_at).getTime());

  const results = [];
  for (const record of records.slice(0, perRun)) {
    try {
      const wallet = await inspect(record.address, record.chains, 5);
      const next = snapshotFromWallet(wallet);
      const alerts = diffSnapshots(record.snapshot, next);
      record.snapshot = next;
      record.last_checked_at = wallet.checked_at;
      record.checks = (record.checks || 0) + 1;
      if (alerts.length) record.alerts = [...alerts, ...(record.alerts || [])].slice(0, WATCH_LIMITS.maxAlerts);
      await save(env, record);
      if (alerts.length && typeof onAlerts === 'function') {
        try {
          await onAlerts({ record, alerts });
        } catch { /* the alert is already stored; a failed push must not fail the cycle */ }
      }
      results.push({ id: record.id, alerts: alerts.length });
    } catch (err) {
      results.push({ id: record.id, error: err.message });
    }
  }
  return { checked: results.length, results, remaining: Math.max(0, records.length - perRun) };
}

/* ------------------------------------------------------------------ report */

export function buildReport(record, lang = 'ar') {
  const snapshot = record.snapshot || { chains: {} };
  const alerts = record.alerts || [];
  const high = alerts.filter((a) => a.level === 'high');
  const warnings = alerts.filter((a) => a.level === 'warning');

  const perChain = Object.entries(snapshot.chains).map(([id, chain]) => ({
    chain: id,
    native: chain.native,
    native_usd: chain.native_usd,
    tokens: (chain.tokens || []).length,
    suspicious: (chain.tokens || []).filter((t) => t.suspicious).length,
    unlimited: (chain.approvals || []).filter((a) => a.unlimited).length,
  }));

  const totalUnlimited = perChain.reduce((sum, c) => sum + c.unlimited, 0);
  const totalSuspicious = perChain.reduce((sum, c) => sum + c.suspicious, 0);

  if (lang === 'en') {
    const lines = [
      `Weekly report for ${record.address}`,
      `Checks so far: ${record.checks || 0}. Last check: ${record.last_checked_at}.`,
      `Estimated value now: ${snapshot.total_usd === null || snapshot.total_usd === undefined ? 'not priced' : `$${snapshot.total_usd}`}.`,
      '',
      'Balances:',
      ...perChain.map((c) => `- ${c.chain}: ${c.native}${c.native_usd ? ` ($${c.native_usd})` : ''}, ${c.tokens} token(s), ${c.suspicious} suspicious, ${c.unlimited} unlimited approval(s)`),
      '',
      high.length ? `Urgent (${high.length}):` : 'Urgent: nothing.',
      ...high.map((a) => `- ${a.en}`),
      warnings.length ? `Worth a look (${warnings.length}):` : 'Worth a look: nothing.',
      ...warnings.map((a) => `- ${a.en}`),
      '',
      totalUnlimited ? 'Next step: revoke the unlimited approvals you do not recognise (the approvals screen has a revoke link).' : 'Next step: nothing urgent. Keep the watch running.',
      totalSuspicious ? 'Fake tokens: leave them alone. Do not sell, swap or click links in their names.' : '',
    ];
    return lines.filter((line) => line !== '').join('\n');
  }

  const lines = [
    `تقرير الأسبوع لعنوان ${record.address}`,
    `عدد الفحوصات: ${record.checks || 0}. آخر فحص: ${record.last_checked_at}.`,
    `القيمة التقديرية دلوقتي: ${snapshot.total_usd === null || snapshot.total_usd === undefined ? 'مفيش تسعير' : `$${snapshot.total_usd}`}.`,
    '',
    'الأرصدة:',
    ...perChain.map((c) => `- ${c.chain}: ${c.native}${c.native_usd ? ` ($${c.native_usd})` : ''}، ${c.tokens} توكن، منهم ${c.suspicious} مشبوه، و${c.unlimited} تصريح صرف غير محدود`),
    '',
    high.length ? `مهم وعاجل (${high.length}):` : 'مهم وعاجل: مفيش.',
    ...high.map((a) => `- ${a.ar}`),
    warnings.length ? `يستحق نظرة (${warnings.length}):` : 'يستحق نظرة: مفيش.',
    ...warnings.map((a) => `- ${a.ar}`),
    '',
    totalUnlimited ? 'الخطوة الجاية: الغي تصاريح الصرف غير المحدودة اللي مش عارفها (شاشة التصاريح فيها لينك الإلغاء).' : 'الخطوة الجاية: مفيش حاجة عاجلة. سيب المراقبة شغالة.',
    totalSuspicious ? 'التوكنات المزيفة: سيبها. متبيعش ومتبدلش ومتضغطش على أي لينك في اسمها.' : '',
  ];
  return lines.filter((line) => line !== '').join('\n');
}
