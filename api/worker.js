/**
 * kashif-api — read-only multi-chain wallet inspector.
 *
 * What it reveals that a plain wallet screen hides:
 *   - the real balance, split into priced assets and unpriced/unverified tokens
 *   - tokens that are probably fake or phishing (spam airdrops, lookalike symbols)
 *   - live ERC-20 allowances, including unlimited approvals that can drain tokens
 *   - the fees each recent transaction actually paid
 *
 * Hard rule: public addresses only. This service never asks for, accepts, stores
 * or transmits a private key, seed phrase, keystore file or signature. There is
 * no write path, no signing code and no wallet connection.
 *
 * Runtime: Cloudflare Workers (free plan). No dependencies, no required keys.
 */

import {
  WATCH_LIMITS,
  createWatch,
  getWatch,
  deleteWatch,
  publicView,
  buildReport,
  runWatchCycle,
} from './watch.js';
import { PUSH_LIMITS, pushConfigured } from './push.js';
import {
  addDevice,
  removeDevice,
  dropWatch,
  deliverAlerts,
  pushStatus,
} from './push-store.js';

const VERSION = '2.4.8';
const SERVICE = 'kashif-api';

/**
 * Etherscan V2 key, copied from env.ETHERSCAN_API_KEY at the start of every
 * request. Empty means the keyless readers below are all there is.
 */
let etherscanApiKey = '';

/* ------------------------------------------------------------------ chains */

const TOKENS = {
  ethereum: [
    { symbol: 'USDC', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    { symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
    { symbol: 'DAI', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
    { symbol: 'WETH', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 },
  ],
  base: [{ symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 }],
  arbitrum: [
    { symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
    { symbol: 'USDT0', address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
  ],
  optimism: [
    { symbol: 'USDC', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
    { symbol: 'USDT', address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6 },
  ],
  polygon: [
    { symbol: 'USDC', address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
    { symbol: 'USDT0', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
  ],
  bnb: [{ symbol: 'USDT', address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 }],
};

const CHAINS = {
  ethereum: { id: 'ethereum', name: 'Ethereum', kind: 'evm', chainId: 1, symbol: 'ETH', decimals: 18, price: 'ethereum',
    rpc: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://rpc.mevblocker.io', 'https://rpc.flashbots.net'], history: 'https://eth.blockscout.com', tokens: TOKENS.ethereum },
  base: { id: 'base', name: 'Base', kind: 'evm', chainId: 8453, symbol: 'ETH', decimals: 18, price: 'ethereum',
    rpc: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.drpc.org', 'https://1rpc.io/base'], history: null, tokens: TOKENS.base },
  arbitrum: { id: 'arbitrum', name: 'Arbitrum One', kind: 'evm', chainId: 42161, symbol: 'ETH', decimals: 18, price: 'ethereum',
    rpc: ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc', 'https://arbitrum.drpc.org', 'https://1rpc.io/arb'], history: null, tokens: TOKENS.arbitrum },
  optimism: { id: 'optimism', name: 'OP Mainnet', kind: 'evm', chainId: 10, symbol: 'ETH', decimals: 18, price: 'ethereum',
    rpc: ['https://optimism-rpc.publicnode.com', 'https://mainnet.optimism.io', 'https://optimism.drpc.org'], history: 'https://optimism.blockscout.com', tokens: TOKENS.optimism },
  polygon: { id: 'polygon', name: 'Polygon', kind: 'evm', chainId: 137, symbol: 'POL', decimals: 18, price: 'polygon-ecosystem-token',
    rpc: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://polygon.gateway.tenderly.co', 'https://polygon.api.onfinality.io/public'], history: null, tokens: TOKENS.polygon },
  bnb: { id: 'bnb', name: 'BNB Chain', kind: 'evm', chainId: 56, symbol: 'BNB', decimals: 18, price: 'binancecoin',
    rpc: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org', 'https://1rpc.io/bnb'], history: null, tokens: TOKENS.bnb },
  bitcoin: { id: 'bitcoin', name: 'Bitcoin', kind: 'bitcoin', symbol: 'BTC', decimals: 8, price: 'bitcoin', api: 'https://mempool.space/api' },
  // The public mainnet-beta endpoint answers Cloudflare's worker IPs with 403,
  // so the read tries a keyless mirror first and keeps mainnet-beta as a fallback.
  solana: { id: 'solana', name: 'Solana', kind: 'solana', symbol: 'SOL', decimals: 9, price: 'solana',
    api: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'] },
  tron: { id: 'tron', name: 'Tron', kind: 'tron', symbol: 'TRX', decimals: 6, price: 'tron', api: 'https://api.trongrid.io' },
  // Zcash: transparent (t1/t3) reads are possible from a public explorer.
  // Shielded (zs1/zc) cannot be read by anyone without the viewing key, so we
  // say that instead of showing a zero.
  zcash: {
    id: 'zcash', name: 'Zcash', kind: 'zcash', symbol: 'ZEC', decimals: 8, price: 'zcash',
    api: ['https://api.blockchair.com/zcash', 'https://api.blockchair.com/zcash'],
  },
  // Monero: no free public endpoint can report a balance for an address. The
  // chain entry exists so the app can explain that instead of failing.
  monero: { id: 'monero', name: 'Monero', kind: 'monero', symbol: 'XMR', decimals: 12, price: 'monero' },
};

const CHAIN_IDS = Object.keys(CHAINS);
const MAX_CHAINS = 9;
const FALLBACK_TOKEN_CALLS = 6;
const MAX_TX = 25;
const DEFAULT_TX = 10;
const MAX_TOKENS = 40;
const MAX_APPROVALS = 25;

// Canonical symbols per chain, for lookalike detection.
const CANONICAL = Object.fromEntries(
  Object.entries(TOKENS).map(([chain, list]) => [chain, list.map((t) => ({ ...t, symbol: t.symbol.toUpperCase() }))]),
);
const KNOWN_SYMBOLS = new Set(['USDC', 'USDT', 'USDT0', 'DAI', 'WETH', 'WBTC', 'BTC', 'ETH', 'BNB', 'POL', 'MATIC']);

// keccak256("Approval(address,address,uint256)") — verified against live logs
const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';

/* ---------------------------------------------------------------- plumbing */

const cache = new Map();
const hits = new Map();

function cacheGet(key) {
  const row = cache.get(key);
  if (!row) return undefined;
  if (row.expires < Date.now()) { cache.delete(key); return undefined; }
  return row.value;
}

function cacheSet(key, value, ttlMs) {
  if (cache.size > 800) cache.clear();
  cache.set(key, { expires: Date.now() + ttlMs, value });
}

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const bad = (code, message, extra) => new HttpError(400, code, message, extra);

/* -------------------------------------------- per-request subrequest budget
 * The free plan allows 50 subrequests per invocation, and one wallet read fans
 * out over up to nine chains plus prices. Running past the cap does not fail
 * one call: it throws on whichever fetch happens to be next, which is how the
 * history read and the Base RPCs died in the same request. So the budget is
 * counted here, and every caller degrades instead of blowing up.
 */
const SUBREQUEST_CAP = 44;
const CACHE_ORIGIN = 'https://kashif-cache.internal';

let subrequestCount = 0;
let budgetSpent = false;

class BudgetError extends Error {
  constructor() {
    super('per-request subrequest budget reached (free-plan cap); ask for fewer chains or retry');
    this.budget = true;
  }
}

function resetSubrequestBudget() { budgetSpent = false; }
function subrequestStats() { return { cap: 'platform', over_limit: budgetSpent }; }

async function budgetedFetch(input, init) {
  // The platform enforces the real per-request limit; this only turns the
  // runtime's error into something a caller can degrade on. A counter here was
  // wrong: isolates serve concurrent requests, so one request's count tripped
  // another's and healthy chains were reported as skipped.
  try {
    return await fetch(input, init);
  } catch (err) {
    if (/too many subrequests/i.test(String(err && err.message))) { budgetSpent = true; throw new BudgetError(); }
    throw err;
  }
}

/* Colo cache: survives between invocations, so a repeated read costs nothing. */
async function cacheGetJson(keyUrl) {
  try {
    const hit = await caches.default.match(new Request(keyUrl));
    if (!hit) return null;
    return await hit.json();
  } catch { return null; }
}

async function cachePutJson(keyUrl, value, ttlSeconds) {
  try {
    const res = new Response(JSON.stringify(value), {
      headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${Math.max(15, ttlSeconds)}` },
    });
    await caches.default.put(new Request(keyUrl), res);
  } catch { /* caching is an optimisation, never a failure */ }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export const USER_AGENT = 'Kashif/2.4.7 (read-only wallet inspector; +https://github.com/amrhamdy3/amrhamdy)';

async function fetchJson(url, { timeout = 9000, method = 'GET', body, headers = {} } = {}) {
  const res = await budgetedFetch(url, {
    method,
    headers: {
      'user-agent': USER_AGENT,
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  if (!res.ok) throw new Error(`upstream ${res.status} from ${new URL(url).host}`);
  if (parsed === null) throw new Error(`upstream returned non-JSON from ${new URL(url).host}`);
  return parsed;
}

/* ------------------------------------------------------------- formatting */

export function formatUnits(raw, decimals, maxFrac = 6) {
  let value;
  try { value = BigInt(String(raw ?? '0')); } catch { value = 0n; }
  const negative = value < 0n;
  if (negative) value = -value;
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  let frac = (value % base).toString().padStart(decimals, '0');
  frac = frac.slice(0, maxFrac).replace(/0+$/, '');
  const out = frac ? `${whole}.${frac}` : `${whole}`;
  return negative ? `-${out}` : out;
}

function hexToBigInt(hex) {
  if (typeof hex !== 'string' || hex === '0x' || hex === '') return 0n;
  try { return BigInt(hex); } catch { return 0n; }
}

function toUsd(amount, price) {
  if (amount === null || amount === undefined) return null;
  if (price === null || price === undefined || !Number.isFinite(price)) return null;
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * price * 100) / 100;
}

/* -------------------------------------------------------------- addresses */

// Order matters: a Tron address (T + 33 base58) also matches the loose Solana
// shape, so Tron is tested first. Solana keys encode to 43-44 base58 chars.
const ADDRESS_RULES = {
  evm: { re: /^0x[0-9a-fA-F]{40}$/, label: 'EVM (0x + 40 hex)' },
  bitcoin: { re: /^(bc1[a-zA-HJ-NP-Z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/, label: 'Bitcoin (bc1... / 1... / 3...)' },
  // Transparent t-addresses and shielded z-addresses are both valid Zcash input;
  // only the transparent ones can be read.
  zcash: {
    re: /^(t[13][1-9A-HJ-NP-Za-km-z]{33}|z[s|t]?[1-9A-HJ-NP-Za-km-z]{50,100})$/,
    label: 'Zcash (t1... / t3... transparent, zs1... shielded)',
  },
  tron: { re: /^T[1-9A-HJ-NP-Za-km-z]{33}$/, label: 'Tron (T + 33 base58)' },
  monero: { re: /^([48][1-9A-HJ-NP-Za-km-z]{94}|4[1-9A-HJ-NP-Za-km-z]{105})$/, label: 'Monero (95-char address, or 106-char integrated)' },
  solana: { re: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, label: 'Solana (base58, 32-44 chars)' },
};

export function isShieldedZcash(address) {
  return /^z/i.test(String(address || '').trim());
}

export function isIntegratedMonero(address) {
  const value = String(address || '').trim();
  return value.length === 106 && value.startsWith('4');
}

export function detectKind(address) {
  if (typeof address !== 'string') return null;
  const value = address.trim();
  for (const [kind, rule] of Object.entries(ADDRESS_RULES)) {
    if (rule.re.test(value)) return kind;
  }
  return null;
}

function chainsForAddress(address) {
  const kind = detectKind(address);
  if (!kind) return [];
  return CHAIN_IDS.filter((id) => CHAINS[id].kind === kind);
}

/* --------------------------------------------------------------- prices */

const PRICE_PAIRS = {
  kraken: {
    ethereum: 'ETHUSD', bitcoin: 'XBTUSD', solana: 'SOLUSD',
    tron: 'TRXUSD', binancecoin: 'BNBUSD', 'polygon-ecosystem-token': 'POLUSD',
    zcash: 'ZECUSD', monero: 'XMRUSD',
  },
  coinbase: {
    ethereum: 'ETH-USD', bitcoin: 'BTC-USD', solana: 'SOL-USD',
    tron: 'TRX-USD', binancecoin: 'BNB-USD', 'polygon-ecosystem-token': 'POL-USD',
    zcash: 'ZEC-USD', monero: 'XMR-USD',
  },
};

const PRICE_FRESH_MS = 300_000;   // a price this young is used as-is
const PRICE_MAX_AGE_MS = 86_400_000; // older than a day: not worth showing at all

/** id -> { value, at, source }: the last price we actually saw, kept for fallback. */
const priceCache = new Map();

// Kraken answers XETHZUSD / XXBTZUSD for the two big ones; normalise those keys.
function normalizeKrakenKey(key) {
  return String(key).replace(/^X/, '').replace(/ZUSD$/, 'USD');
}

async function pricesFromCoingecko(ids) {
  const data = await fetchJson(
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(','))}&vs_currencies=usd`,
    { timeout: 4000 },
  );
  const out = {};
  for (const id of ids) {
    const value = Number(data?.[id]?.usd);
    if (Number.isFinite(value)) out[id] = value;
  }
  if (!Object.keys(out).length) throw new Error('coingecko: no prices');
  return out;
}

async function pricesFromKraken(ids) {
  const wanted = ids.filter((id) => PRICE_PAIRS.kraken[id]);
  if (!wanted.length) throw new Error('kraken: no matching pairs');
  const pairs = wanted.map((id) => PRICE_PAIRS.kraken[id]).join(',');
  const data = await fetchJson(`https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pairs)}`, { timeout: 4000 });
  if (Array.isArray(data?.error) && data.error.length) throw new Error(`kraken: ${data.error[0]}`);
  const byPair = {};
  for (const [key, value] of Object.entries(data?.result || {})) {
    const last = Number(value?.c?.[0]);
    if (!Number.isFinite(last)) continue;
    byPair[normalizeKrakenKey(key)] = last;
    byPair[key] = last;
  }
  const out = {};
  for (const id of wanted) {
    const value = byPair[PRICE_PAIRS.kraken[id]];
    if (Number.isFinite(value)) out[id] = value;
  }
  if (!Object.keys(out).length) throw new Error('kraken: no prices');
  return out;
}

async function pricesFromCoinbase(ids) {
  const out = {};
  for (const id of ids.slice(0, 4)) {
    const pair = PRICE_PAIRS.coinbase[id];
    if (!pair) continue;
    try {
      const data = await fetchJson(`https://api.coinbase.com/v2/prices/${pair}/spot`, { timeout: 4000 });
      const value = Number(data?.data?.amount);
      if (Number.isFinite(value)) out[id] = value;
    } catch { /* try the next coin */ }
  }
  if (!Object.keys(out).length) throw new Error('coinbase: no prices');
  return out;
}

const PRICE_SOURCES = [
  { name: 'coingecko', fn: pricesFromCoingecko },
  { name: 'kraken', fn: pricesFromKraken },
  { name: 'coinbase', fn: pricesFromCoinbase },
];

async function trySource(source, ids) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await source.fn(ids);
    } catch {
      if (attempt === 0) await sleep(200);
    }
  }
  return {};
}

/**
 * Prices never block the answer. Each source is tried in order with a short
 * timeout and one retry; if every source fails, the last price we actually saw
 * is returned with its timestamp and stale: true, so the app can show its age.
 * A null only happens when there is no earlier price to fall back on.
 */
async function getPrices(ids, { freshMs = PRICE_FRESH_MS } = {}) {
  const wanted = [...new Set(ids.filter(Boolean))].sort();
  const values = {};
  const meta = {};
  if (!wanted.length) return { values, meta };

  const cacheKey = `${CACHE_ORIGIN}/prices/${wanted.join(',')}`;
  const cachedPrices = await cacheGetJson(cacheKey);
  if (cachedPrices && cachedPrices.values && cachedPrices.meta) return cachedPrices;

  const missing = [];
  const now = Date.now();
  for (const id of wanted) {
    const cached = priceCache.get(id);
    if (cached && now - cached.at < freshMs) {
      values[id] = cached.value;
      meta[id] = { at: new Date(cached.at).toISOString(), stale: false, source: cached.source };
    } else {
      missing.push(id);
    }
  }

  const remaining = [...missing];
  for (const source of PRICE_SOURCES) {
    if (!remaining.length) break;
    const got = await trySource(source, remaining);
    for (const id of [...remaining]) {
      if (!Number.isFinite(got[id])) continue;
      const at = Date.now();
      values[id] = got[id];
      priceCache.set(id, { value: got[id], at, source: source.name });
      meta[id] = { at: new Date(at).toISOString(), stale: false, source: source.name };
      remaining.splice(remaining.indexOf(id), 1);
    }
  }

  for (const id of remaining) {
    const cached = priceCache.get(id);
    if (cached && Number.isFinite(cached.value) && Date.now() - cached.at < PRICE_MAX_AGE_MS) {
      values[id] = cached.value;
      meta[id] = { at: new Date(cached.at).toISOString(), stale: true, source: cached.source };
    } else {
      values[id] = null;
      meta[id] = { at: null, stale: true, source: null };
    }
  }

  const priced = { values, meta };
  await cachePutJson(cacheKey, priced, Math.floor(freshMs / 1000));
  return priced;
}

/* ------------------------------------------------------- etherscan mcp */

const MCP_URL = 'https://mcp-keyless.etherscan.io/mcp';
const MCP_HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

let mcpSession = null;

function parseSse(text, contentType) {
  if (!contentType || !contentType.includes('text/event-stream')) {
    try { return JSON.parse(text); } catch { return null; }
  }
  const payloads = text
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  for (let i = payloads.length - 1; i >= 0; i -= 1) {
    try { return JSON.parse(payloads[i]); } catch { /* try the previous chunk */ }
  }
  try { return JSON.parse(payloads.join('')); } catch { return null; }
}

async function mcpPost(payload, sid) {
  const res = await budgetedFetch(MCP_URL, {
    method: 'POST',
    headers: { ...MCP_HEADERS, ...(sid ? { 'mcp-session-id': sid } : {}) },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`etherscan mcp ${res.status}`);
  return { sid: res.headers.get('mcp-session-id') || sid, body: parseSse(text, res.headers.get('content-type')) };
}

async function mcpConnect() {
  const init = await mcpPost({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kashif-api', version: VERSION } },
  });
  if (!init.sid) throw new Error('etherscan mcp: no session id');
  await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }, init.sid).catch(() => {});
  mcpSession = { sid: init.sid, at: Date.now() };
  return mcpSession;
}

/**
 * Calls one read-only Etherscan tool through MCP. Best effort by design: every
 * caller degrades to balances-only when this fails.
 */
async function mcpCall(tool, args, { retryOnEmpty = true } = {}) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const session = mcpSession && Date.now() - mcpSession.at < 300_000 ? mcpSession : await mcpConnect();
      const { body } = await mcpPost(
        { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args } },
        session.sid,
      );
      if (body?.error) throw new Error(body.error.message || 'mcp tool error');
      const text = body?.result?.content?.[0]?.text;
      if (!text) throw new Error('mcp: empty result');
      const parsed = JSON.parse(text);
      // The proxy answers HTTP 200 with {ok:false} when its own rate limit is
      // hit. Without this, a throttled read looked like "no transactions" and
      // the app printed a confident zero.
      if (parsed?.ok === false) throw new Error(String(parsed?.error || 'mcp error'));
      if (parsed?.status === '0' && /No (transactions|records|logs) found/i.test(String(parsed?.message || parsed?.result || ''))) {
        return { ok: true, rows: [] };
      }
      if (parsed?.status === '0') throw new Error(String(parsed?.result || parsed?.message || 'mcp status 0'));
      const rows = Array.isArray(parsed?.result) ? parsed.result : [];
      // The public endpoint sometimes answers "ok" with nothing. One retry, then
      // the caller is told the answer was empty so it can say so honestly.
      if (!rows.length && retryOnEmpty && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return { ok: true, rows, empty: rows.length === 0 };
    } catch (err) {
      mcpSession = null;
      if (attempt === 1) return { ok: false, error: err.message, rows: [] };
    }
  }
  return { ok: false, error: 'mcp unavailable', rows: [] };
}

/* ------------------------------------------------------------------ EVM */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * JSON-RPC with failover: every chain carries several independent public
 * endpoints, each gets one retry (a 429 is usually momentary), then we move to
 * the next endpoint. Only when all of them fail does the chain report an error.
 */
const rpcCooldown = new Map(); // url -> timestamp until which it is skipped

async function rpcCall(chain, method, params) {
  const all = chain.rpc || [];
  const now = Date.now();
  // A failing endpoint is skipped for a while, so a rate-limited provider costs
  // one round trip per isolate instead of one per token balance.
  const endpoints = all.filter((url) => (rpcCooldown.get(url) || 0) <= now);
  if (!endpoints.length) endpoints.push(...all);
  let lastReason = 'no endpoint configured';

  for (const url of endpoints) {
    for (let attempt = 0; attempt < 1; attempt += 1) {
      try {
        const body = await fetchJson(url, { method: 'POST', timeout: 8000, body: { jsonrpc: '2.0', id: 1, method, params } });
        if (body.error) throw new Error(body.error.message || 'rpc error');
        rpcCooldown.delete(url);
        return body.result;
      } catch (err) {
        lastReason = err?.message || 'rpc error';
        if (attempt === 0) await sleep(120);
      }
      rpcCooldown.set(url, Date.now() + 30_000);
    }
  }

  const host = (() => {
    try { return new URL(all[0]).host; } catch { return 'rpc'; }
  })();
  throw new Error(`all ${all.length} RPC endpoints for ${chain.id} failed (last: ${lastReason} via ${host})`);
}

/**
 * Many eth_call reads in one HTTP request. The public endpoints support JSON-RPC
 * batches, and this is what took the token phase from ~9 s to under a second on
 * an address holding 39 tokens.
 */
async function rpcBatch(chain, calls) {
  if (!calls.length) return [];
  const all = chain.rpc || [];
  const now = Date.now();
  const endpoints = all.filter((url) => (rpcCooldown.get(url) || 0) <= now);
  if (!endpoints.length) endpoints.push(...all);

  const payload = calls.map((call, index) => ({
    jsonrpc: '2.0',
    id: index + 1,
    method: 'eth_call',
    params: [call, 'latest'],
  }));

  let lastReason = 'no endpoint';
  for (const url of endpoints) {
    try {
      const res = await budgetedFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT, accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`upstream ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('endpoint does not answer batches');
      const byId = new Map(data.map((row) => [row.id, row]));
      rpcCooldown.delete(url);
      return calls.map((_, index) => byId.get(index + 1)?.result ?? null);
    } catch (err) {
      lastReason = err?.message || 'batch failed';
      rpcCooldown.set(url, Date.now() + 30_000);
    }
  }
  throw new Error(`batch failed on all ${all.length} RPC endpoints for ${chain.id} (last: ${lastReason})`);
}

/** Never let one slow dependency hold the whole answer. */
function withDeadline(promise, ms, fallback) {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

async function evmHistoryRoutescan(chain, address, limit) {
  if (!chain.chainId) throw new Error('no chain id for a history read');
  const url = `https://api.routescan.io/v2/network/mainnet/evm/${chain.chainId}/address/${address}/transactions?limit=${Math.min(50, Math.max(1, limit))}`;
  const data = await fetchJson(url, { timeout: 9000 });
  const items = Array.isArray(data?.items) ? data.items : [];
  const lower = address.toLowerCase();
  return {
    items: items.slice(0, limit).map((tx) => {
      const gasUsed = hexToBigInt(tx.gasUsed || '0');
      const gasPrice = hexToBigInt(tx.gasPrice || '0');
      const feeWei = gasUsed && gasPrice ? gasUsed * gasPrice : 0n;
      return {
        hash: tx.id,
        at: tx.timestamp || null,
        block: tx.blockNumber ?? null,
        direction: String(tx.from || '').toLowerCase() === lower ? 'out' : 'in',
        from: tx.from || null,
        to: tx.to || null,
        value: formatUnits(hexToBigInt(tx.value || '0'), 18, 6),
        fee: feeWei ? formatUnits(feeWei, 18, 8) : null,
        status: tx.status === false ? 'failed' : 'ok',
        method: null,
        native: chain.symbol,
        source: 'routescan',
      };
    }),
    available: true,
  };
}

/** One Etherscan txlist row, in the shape the app already renders. */
function etherscanTx(tx, address, chain, source) {
  const lower = address.toLowerCase();
  const feeWei = BigInt(String(tx.gasUsed || '0')) * BigInt(String(tx.gasPrice || '0'));
  return {
    hash: tx.hash,
    at: tx.timeStamp ? new Date(Number(tx.timeStamp) * 1000).toISOString() : null,
    block: tx.blockNumber ? Number(tx.blockNumber) : null,
    direction: String(tx.from || '').toLowerCase() === lower ? 'out' : 'in',
    from: tx.from || null,
    to: tx.to || null,
    value: formatUnits(BigInt(String(tx.value || '0')), 18, 6),
    fee: feeWei ? formatUnits(feeWei, 18, 8) : null,
    status: String(tx.isError) === '1' || String(tx.txreceipt_status) === '0' ? 'failed' : 'ok',
    method: tx.functionName ? String(tx.functionName).split('(')[0] : null,
    native: chain.symbol,
    source,
  };
}

/**
 * Etherscan V2 over REST, with the account's free key. One key covers every
 * chain Etherscan's free plan lists (Ethereum, Arbitrum and Polygon today); a
 * chain outside the plan answers NOTOK and the caller moves on.
 */
async function evmHistoryEtherscan(chain, address, limit) {
  if (!chain.chainId) throw new Error('no chain id for a history read');
  const url = `https://api.etherscan.io/v2/api?chainid=${chain.chainId}&module=account&action=txlist`
    + `&address=${encodeURIComponent(address)}&page=1&offset=${Math.min(50, Math.max(1, limit))}&sort=desc`
    + `&apikey=${encodeURIComponent(etherscanApiKey)}`;
  const data = await fetchJson(url, { timeout: 12000 });
  if (String(data?.status) === '0') {
    const message = `${data?.message || ''} ${typeof data?.result === 'string' ? data.result : ''}`.trim();
    // An address with no native transfers is an empty list, not a failure.
    if (/no transactions found/i.test(message)) return { items: [], available: true };
    throw new Error(message || 'etherscan status 0');
  }
  const rows = Array.isArray(data?.result) ? data.result : [];
  return { items: rows.slice(0, limit).map((tx) => etherscanTx(tx, address, chain, 'etherscan')), available: true };
}

/**
 * The same txlist through Etherscan's keyless MCP endpoint, which answers for
 * every EVM chain we list, including the ones the free REST plan leaves out. The
 * endpoint is shared and rate limited, so it is the second reader, not the first.
 */
async function evmHistoryMcp(chain, address, limit) {
  if (!chain.chainId) throw new Error('no chain id for a history read');
  const result = await mcpCall('get_transactions', {
    address,
    chainid: String(chain.chainId),
    page: 1,
    offset: Math.min(50, Math.max(1, limit)),
    sort: 'desc',
  });
  if (!result.ok) throw new Error(result.error || 'etherscan mcp unavailable');
  return { items: (result.rows || []).slice(0, limit).map((tx) => etherscanTx(tx, address, chain, 'etherscan-mcp')), available: true };
}

async function evmHistory(chain, address, limit) {
  // Etherscan answers for every EVM chain we list: the keyed REST API where the
  // free plan covers the chain, the keyless MCP everywhere else. The keyless
  // explorers stay as a last resort, since Blockscout put a browser challenge in
  // front of its API (403 to anything that is not a browser) and Routescan's free
  // tier now answers Ethereum mainnet only.
  const readers = [];
  if (etherscanApiKey) readers.push(() => evmHistoryEtherscan(chain, address, limit));
  readers.push(() => evmHistoryMcp(chain, address, limit));
  if (chain.history) {
    readers.push(() => evmHistoryRoutescan(chain, address, limit));
    readers.push(() => evmHistoryBlockscout(chain, address, limit));
  }
  let lastError = null;
  for (const read of readers) {
    try {
      return await read();
    } catch (err) {
      lastError = err;
    }
  }
  return { items: [], available: false, note: `history source unavailable (${lastError?.message || 'no source'})` };
}

async function evmHistoryBlockscout(chain, address, limit) {
  const data = await fetchJson(`${chain.history}/api/v2/addresses/${address}/transactions`, { timeout: 12000 });
  const items = Array.isArray(data?.items) ? data.items : [];
  const lower = address.toLowerCase();
  return {
    items: items.slice(0, limit).map((tx) => ({
      hash: tx.hash,
      at: tx.timestamp || null,
      block: tx.block_number ?? tx.block ?? null,
      direction: String(tx.from?.hash || '').toLowerCase() === lower ? 'out' : 'in',
      from: tx.from?.hash || null,
      to: tx.to?.hash || null,
      value: formatUnits(hexToBigInt(tx.value), 18, 6),
      fee: tx.fee?.value ? formatUnits(hexToBigInt(tx.fee.value), 18, 8) : null,
      status: tx.status === 'ok' ? 'ok' : (tx.status || null),
      method: tx.method || null,
      native: chain.symbol,
    })),
    available: true,
  };
}

/** Transfers give us the token contracts an address has actually touched. */
async function evmTokenCandidates(chain, address) {
  const result = await mcpCall('get_token_transfers', {
    address,
    chainid: String(chain.chainId),
    page: 1,
    offset: 100,
  });
  if (!result.ok) return { ok: false, error: result.error, rows: [], empty: false };
  const seen = new Map();
  for (const row of result.rows) {
    const contract = String(row.contractAddress || '').toLowerCase();
    if (!contract || seen.has(contract)) continue;
    seen.set(contract, {
      address: row.contractAddress,
      symbol: row.tokenSymbol || '',
      name: row.tokenName || '',
      decimals: Number(row.tokenDecimal ?? 18),
    });
  }
  return { ok: true, rows: [...seen.values()], empty: result.empty === true };
}

function classifyToken(token, chainId) {
  const strong = [];
  const weak = [];
  const canonical = CANONICAL[chainId] || [];
  const symbol = String(token.symbol || '').trim();
  const name = String(token.name || '').trim();
  const lower = token.address.toLowerCase();

  const sameSymbol = canonical.find((t) => t.symbol === symbol.toUpperCase());
  const isCanonical = canonical.some((t) => t.address.toLowerCase() === lower);
  if (sameSymbol && !isCanonical) strong.push('uses the symbol of a well-known token from another contract');
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|io|xyz|app|site|finance|org|net)\b/i.test(`${symbol} ${name}`)) {
    strong.push('name or symbol contains a link');
  }
  if (/claim|airdrop|reward|voucher|visit|verify|bonus|gift|winner/i.test(`${symbol} ${name}`)) {
    strong.push('name or symbol uses a claim/airdrop lure');
  }
  if (!symbol && !name) strong.push('no token metadata');
  if (token.usd === null) weak.push('no market price');

  const reasons = [...strong, ...weak];
  const suspicious = !isCanonical && strong.length > 0;
  return {
    verified: isCanonical,
    suspicious,
    // Unverified: not a known contract, but no strong scam signal either. It is
    // kept out of the "real balance" group and shown separately, never priced.
    unverified: !isCanonical && !suspicious,
    unpriced: !isCanonical && token.usd === null,
    reasons,
    strong_reasons: strong,
  };
}

/** Balance reads for many tokens in one batched round trip. */
async function tokenBalances(chain, address, tokenList) {
  const holder = address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const calls = tokenList.map((token) => ({ to: token.address, data: `0x70a08231${holder}` }));
  try {
    return await rpcBatch(chain, calls);
  } catch {
    // A provider without batch support still works, just slower.
    // A provider without batch support still works, but one call per token runs
    // past the per-invocation limit on a busy address, so only the first few are
    // read that way and the rest are reported as not read this time.
    return Promise.all(calls.map((call, index) => (index < FALLBACK_TOKEN_CALLS
      ? rpcCall(chain, 'eth_call', [call, 'latest']).catch(() => null)
      : Promise.resolve(null))));
  }
}

async function evmTokens(chain, address, candidates) {
  const known = (chain.tokens || []).map((t) => ({ ...t, name: t.symbol }));
  const byAddress = new Map(known.map((t) => [t.address.toLowerCase(), t]));
  for (const row of candidates.rows || []) {
    const key = row.address.toLowerCase();
    if (!byAddress.has(key)) byAddress.set(key, { ...row, decimals: Number.isFinite(row.decimals) ? row.decimals : 18 });
  }

  const list = [...byAddress.values()].slice(0, MAX_TOKENS);
  const raw = await tokenBalances(chain, address, list);

  const tokens = [];
  list.forEach((token, index) => {
    const value = raw[index];
    if (value === null || value === undefined) return;
    const amount = hexToBigInt(value);
    if (amount === 0n) return;
    const balance = formatUnits(amount, token.decimals, 6);
    const isCanonical = known.some((t) => t.address.toLowerCase() === token.address.toLowerCase());
    const entry = {
      symbol: token.symbol || '',
      name: token.name || '',
      address: token.address,
      decimals: token.decimals,
      balance,
      usd: null,
      source: isCanonical ? 'registry' : 'transfer-history',
    };
    if (isCanonical && ['USDC', 'USDT', 'USDT0', 'DAI'].includes(String(entry.symbol).toUpperCase())) {
      const n = Number(balance);
      if (Number.isFinite(n)) entry.usd = Math.round(n * 100) / 100;
    }
    Object.assign(entry, classifyToken({ ...entry, usd: entry.usd }, chain.id));
    tokens.push(entry);
  });

  tokens.sort((a, b) => Number(b.usd ?? 0) - Number(a.usd ?? 0) || Number(b.balance) - Number(a.balance));
  return {
    tokens,
    discovery: !candidates.ok ? 'registry-only' : candidates.empty ? 'empty-response' : 'transfer-history',
    note: !candidates.ok
      ? `token discovery limited (${candidates.error})`
      : candidates.empty
        ? 'the transfer log came back empty; unknown tokens may be missing from this view'
        : null,
  };
}

/** The approval log: candidate (token, spender) pairs, one MCP call. */
async function evmApprovalLogs(chain, address) {
  return mcpCall('get_logs', {
    chainid: String(chain.chainId),
    fromBlock: '0',
    toBlock: 'latest',
    topic0: APPROVAL_TOPIC,
    topic1: `0x${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`,
    page: 1,
    offset: 100,
  });
}

/** Live ERC-20 allowances: log candidates confirmed with batched allowance(). */
async function evmApprovals(chain, address, logs) {
  if (!logs.ok) {
    return { available: false, items: [], count: 0, unlimited: 0, note: `approval scan unavailable (${logs.error})` };
  }

  const pairs = new Map();
  for (const log of logs.rows) {
    const token = String(log.address || '').toLowerCase();
    const spenderTopic = log.topics?.[2] || '';
    const spender = spenderTopic ? `0x${spenderTopic.slice(-40)}`.toLowerCase() : null;
    if (!token || !spender) continue;
    pairs.set(`${token}:${spender}`, { token, spender, last_seen: log.timeStamp ? Number(log.timeStamp) : null });
  }

  const list = [...pairs.values()].slice(0, MAX_APPROVALS);
  const holder = address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const calls = list.map((pair) => ({
    to: pair.token,
    data: `0xdd62ed3e${holder}${pair.spender.replace(/^0x/, '').padStart(64, '0')}`,
  }));

  let raw;
  try {
    raw = await rpcBatch(chain, calls);
  } catch {
    raw = await Promise.all(calls.map((call, index) => (index < FALLBACK_TOKEN_CALLS
      ? rpcCall(chain, 'eth_call', [call, 'latest']).catch(() => null)
      : Promise.resolve(null))));
  }

  const items = [];
  list.forEach((pair, index) => {
    const value = raw[index];
    if (value === null || value === undefined) return;
    const allowance = hexToBigInt(value);
    if (allowance === 0n) return;
    const unlimited = allowance >= 2n ** 255n;
    items.push({
      token: pair.token,
      spender: pair.spender,
      allowance: unlimited ? 'unlimited' : formatUnits(allowance, 18, 6),
      unlimited,
      last_seen: pair.last_seen ? new Date(pair.last_seen * 1000).toISOString() : null,
      risk: unlimited ? 'high' : 'medium',
    });
  });

  items.sort((a, b) => Number(b.unlimited) - Number(a.unlimited));
  const incomplete = logs.empty === true;
  return {
    available: true,
    items,
    count: items.length,
    unlimited: items.filter((i) => i.unlimited).length,
    incomplete,
    note: items.length
      ? 'live allowances confirmed on-chain; ERC-20 only in this version'
      : incomplete
        ? 'the approval log came back empty; treat this as "not checked", not "safe"'
        : 'no live ERC-20 approvals found',
  };
}

async function inspectEvm(chain, address, limit, timings = null) {
  // Phase 1: everything that costs one round trip, all at once.
  const t0 = Date.now();
  const [balanceHex, nonceHex, candidates, logs] = await Promise.all([
    rpcCall(chain, 'eth_getBalance', [address, 'latest']),
    rpcCall(chain, 'eth_getTransactionCount', [address, 'latest']).catch(() => '0x0'),
    withDeadline(evmTokenCandidates(chain, address), 6000, { ok: false, error: 'transfer log timed out', rows: [], empty: false }),
    withDeadline(evmApprovalLogs(chain, address), 6000, { ok: false, error: 'approval log timed out', rows: [], empty: false }),
  ]);
  if (timings) {
    timings[`${chain.id}_phase1_ms`] = Date.now() - t0;
    timings[`${chain.id}_candidates`] = (candidates.rows || []).length;
  }

  // Phase 2: the batched reads and the history, still in parallel.
  const t1 = Date.now();
  const [tokenResult, approvalResult, historyResult] = await Promise.all([
    evmTokens(chain, address, candidates).catch((err) => ({ tokens: [], discovery: 'failed', note: err.message })),
    evmApprovals(chain, address, logs).catch((err) => ({ available: false, items: [], count: 0, unlimited: 0, note: err.message })),
    evmHistory(chain, address, limit).catch((err) => ({ items: [], available: false, note: `history source unavailable (${err.message})` })),
  ]);
  if (timings) {
    timings[`${chain.id}_phase2_ms`] = Date.now() - t1;
    timings[`${chain.id}_token_count`] = tokenResult.tokens?.length ?? 0;
  }

  const history = historyResult;
  const feesPaid = history.items.reduce((sum, tx) => sum + Number(tx.fee || 0), 0);

  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    chain_id: chain.chainId,
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: formatUnits(hexToBigInt(balanceHex), chain.decimals, 8) },
    tokens: tokenResult.tokens,
    token_discovery: tokenResult.discovery,
    token_note: tokenResult.note,
    approvals: approvalResult,
    nonce: Number(hexToBigInt(nonceHex)),
    fees: { recent_native: feesPaid ? String(Number(feesPaid.toFixed(8))) : '0', tx_count: history.items.length },
    history,
  };
}

/* -------------------------------------------------------------- Bitcoin */

async function inspectBitcoin(chain, address, limit) {
  const base = chain.api;
  const info = await fetchJson(`${base}/address/${address}`, { timeout: 9000 });
  const funded = BigInt(info?.chain_stats?.funded_txo_sum ?? 0);
  const spent = BigInt(info?.chain_stats?.spent_txo_sum ?? 0);
  const pendingIn = BigInt(info?.mempool_stats?.funded_txo_sum ?? 0);
  const pendingOut = BigInt(info?.mempool_stats?.spent_txo_sum ?? 0);

  let items = [];
  let historyAvailable = true;
  let note = null;
  try {
    const txs = await fetchJson(`${base}/address/${address}/txs`, { timeout: 12000 });
    items = (Array.isArray(txs) ? txs : []).slice(0, limit).map((tx) => {
      const inValue = (tx.vin || []).reduce(
        (sum, vin) => (vin.prevout?.scriptpubkey_address === address ? sum + BigInt(vin.prevout.value || 0) : sum), 0n);
      const outValue = (tx.vout || []).reduce(
        (sum, vout) => (vout.scriptpubkey_address === address ? sum + BigInt(vout.value || 0) : sum), 0n);
      const delta = outValue - inValue;
      return {
        hash: tx.txid,
        at: tx.status?.block_time ? new Date(tx.status.block_time * 1000).toISOString() : null,
        confirmed: Boolean(tx.status?.confirmed),
        block: tx.status?.block_height ?? null,
        direction: delta < 0n ? 'out' : 'in',
        delta: formatUnits(delta, 8, 8),
        fee: tx.fee != null ? formatUnits(BigInt(tx.fee), 8, 8) : null,
        native: chain.symbol,
      };
    });
  } catch (err) {
    historyAvailable = false;
    note = `history source unavailable (${err.message})`;
  }

  const feesPaid = items.reduce((sum, tx) => sum + Number(tx.fee || 0), 0);

  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: formatUnits(funded - spent, chain.decimals, 8) },
    pending: formatUnits(pendingIn - pendingOut, chain.decimals, 8),
    tx_count: info?.chain_stats?.tx_count ?? null,
    tokens: [],
    approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Bitcoin' },
    fees: { recent_native: feesPaid ? String(Number(feesPaid.toFixed(8))) : '0', tx_count: items.length },
    history: { items, available: historyAvailable, note },
  };
}

/* --------------------------------------------------------------- Solana */

async function inspectSolana(chain, address, limit) {
  const endpoints = Array.isArray(chain.api) ? chain.api : [chain.api];
  // The keyless Solana endpoints rate-limit a shared egress IP, so a read can be
  // refused once and answer a moment later. Each call gets two passes, and every
  // refusal is recorded so a real outage reads differently from a busy endpoint.
  const rpc = async (method, params) => {
    const reasons = [];
    for (let pass = 0; pass < 2; pass += 1) {
      for (const url of endpoints) {
        try {
          const body = await fetchJson(url, { method: 'POST', timeout: 9000, body: { jsonrpc: '2.0', id: 1, method, params } });
          if (body && !body.error) return body;
          reasons.push(`${new URL(url).host}: ${body?.error?.message || 'rpc error'}`);
        } catch (err) {
          reasons.push(`${new URL(url).host}: ${err?.message || 'request failed'}`);
        }
      }
      if (pass === 0) await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error(`solana rpc failed (${method}) on ${endpoints.length} endpoint(s), 2 passes: ${reasons.slice(-3).join('; ')}`);
  };

  // A refused balance is reported as a failed chain, never as a zero balance:
  // a confident "0 SOL" is the one wrong answer a wallet view must not show.
  const balance = await rpc('getBalance', [address]);
  const account = await rpc('getAccountInfo', [address, { encoding: 'base64' }]).catch(() => null);

  let items = [];
  let historyAvailable = true;
  let note = null;
  try {
    const sigs = await rpc('getSignaturesForAddress', [address, { limit }]);
    if (Array.isArray(sigs?.result)) {
      items = sigs.result.map((row) => ({
        hash: row.signature,
        at: row.blockTime ? new Date(row.blockTime * 1000).toISOString() : null,
        confirmed: row.confirmationStatus === 'finalized',
        slot: row.slot,
        error: row.err ? 'failed' : null,
        memo: row.memo || null,
        native: chain.symbol,
        note: 'signature only; transfer amounts are not decoded in this version',
      }));
    } else if (sigs?.error) {
      historyAvailable = false;
      note = `history source unavailable (${sigs.error.message || 'rpc error'})`;
    }
  } catch (err) {
    historyAvailable = false;
    note = `history source unavailable (${err.message})`;
  }

  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: formatUnits(BigInt(balance.result.value ?? 0), chain.decimals, 9) },
    exists: Boolean(account?.result?.value),
    tokens: [],
    approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Solana' },
    fees: { recent_native: '0', tx_count: items.length, note: 'fees are not decoded per signature in this version' },
    history: { items, available: historyAvailable, note },
  };
}

/* ----------------------------------------------------------------- Tron */

async function inspectTron(chain, address, limit) {
  const base = chain.api;
  const account = await fetchJson(`${base}/v1/accounts/${address}`, { timeout: 9000 });
  const row = Array.isArray(account?.data) ? account.data[0] : null;
  const sun = BigInt(row?.balance ?? 0);

  // TronGrid lists every TRC20 contract with no symbol or decimals, so v1 counts them.
  let trc20Count = 0;
  if (Array.isArray(row?.trc20)) {
    for (const entry of row.trc20) {
      for (const raw of Object.values(entry)) if (raw && raw !== '0') trc20Count += 1;
    }
  }

  let items = [];
  let historyAvailable = true;
  let note = null;
  try {
    const txs = await fetchJson(`${base}/v1/accounts/${address}/transactions?limit=${limit}&only_confirmed=true`, { timeout: 12000 });
    const rows = Array.isArray(txs?.data) ? txs.data : [];
    const hexAddress = row?.address || null;
    items = rows.slice(0, limit).map((tx) => {
      const contract = tx.raw_data?.contract?.[0] || {};
      const value = contract.parameter?.value || {};
      const outgoing = hexAddress && value.owner_address === hexAddress;
      const fee = tx.ret?.[0]?.fee != null ? formatUnits(BigInt(tx.ret[0].fee), 6, 6) : null;
      return {
        hash: tx.txID,
        at: tx.block_timestamp ? new Date(tx.block_timestamp).toISOString() : null,
        direction: outgoing ? 'out' : 'in',
        value: value.amount != null ? formatUnits(BigInt(value.amount), 6, 6) : null,
        type: contract.type || null,
        status: tx.ret?.[0]?.contractRet || null,
        fee,
        native: chain.symbol,
      };
    });
  } catch (err) {
    historyAvailable = false;
    note = `history source unavailable (${err.message})`;
  }

  const feesPaid = items.reduce((sum, tx) => sum + Number(tx.fee || 0), 0);

  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    activated: Boolean(row),
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: formatUnits(sun, chain.decimals, 6) },
    tokens: [],
    trc20_contracts: trc20Count,
    approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Tron' },
    fees: { recent_native: feesPaid ? String(Number(feesPaid.toFixed(6))) : '0', tx_count: items.length },
    history: { items, available: historyAvailable, note },
  };
}

/* ------------------------------------------------------- Zcash (ZEC) */

const ZEC_SHORT = {
  ar: 'ده عنوان محمي (shielded): الرصيد والسجل مشفّرين على السلسلة، ومفيش أي مصدر عام يقدر يقراهم من غير مفتاح العرض. كاشف مش بيخمّن رقم.',
  en: 'This is a shielded z-address: the balance and history are encrypted on-chain, and no public source can read them without the viewing key. Kashif does not guess a number.',
};

async function zecDashboard(chain, address, limit) {
  const endpoints = Array.isArray(chain.api) ? chain.api : [chain.api];
  let lastReason = 'no endpoint';
  for (const base of endpoints) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const data = await fetchJson(`${base}/dashboards/address/${address}?limit=${limit}`, { timeout: 9000 });
        if (data?.context?.code && data.context.code !== 200) throw new Error(String(data.context.error || `code ${data.context.code}`));
        const rows = data?.data || {};
        const row = rows[address] || rows[address.toLowerCase()] || Object.values(rows)[0];
        if (!row) throw new Error('empty dashboard');
        return row;
      } catch (err) {
        lastReason = err?.message || 'failed';
        if (attempt === 0) await sleep(150);
      }
    }
  }
  throw new Error(`zcash source unavailable (${lastReason})`);
}

async function inspectZcash(chain, address, limit) {
  if (isShieldedZcash(address)) {
    return {
      chain: chain.id,
      name: chain.name,
      kind: chain.kind,
      native: { symbol: chain.symbol, decimals: chain.decimals, balance: null, usd: null },
      shielded: true,
      viewable: false,
      tokens: [],
      approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Zcash' },
      fees: { recent_native: null, tx_count: 0 },
      history: { items: [], available: false, note: 'shielded: nothing to read publicly' },
      note_ar: ZEC_SHORT.ar,
      note_en: ZEC_SHORT.en,
    };
  }

  const row = await zecDashboard(chain, address, limit);
  const info = row.address || row;
  const balanceSats = BigInt(info.balance ?? 0);
  const txs = Array.isArray(row.transactions) ? row.transactions : [];

  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: formatUnits(balanceSats, chain.decimals, 8) },
    shielded: false,
    viewable: true,
    tokens: [],
    approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Zcash' },
    fees: { recent_native: null, tx_count: txs.length },
    tx_count: info.transaction_count ?? null,
    received: info.received != null ? formatUnits(BigInt(info.received), chain.decimals, 8) : null,
    history: {
      available: true,
      items: txs.slice(0, limit).map((tx) => {
        // The public explorer returns bare transaction hashes in this view. One
        // extra call per transaction would be rate-limited immediately, so the
        // hash is listed and the amount is explicitly not claimed.
        if (typeof tx === 'string') {
          return {
            hash: tx,
            at: null,
            direction: null,
            delta: null,
            native: chain.symbol,
            note: 'transaction hash only; the per-transaction amount is not decoded in this version',
          };
        }
        const delta = BigInt(tx.balance_change ?? 0);
        return {
          hash: tx.hash,
          at: tx.time ? new Date(`${tx.time.replace(' ', 'T')}Z`).toISOString() : null,
          direction: delta < 0n ? 'out' : 'in',
          delta: formatUnits(delta, chain.decimals, 8),
          native: chain.symbol,
        };
      }),
      note: 'transparent t-addresses only; shielded notes are not visible here',
    },
  };
}

/* ------------------------------------------------------ Monero (XMR) */

const XMR_NOTE = {
  ar: 'مونيرو مش زي باقي الشبكات: الرصيد والسجل مش على السلسلة بشكل علني، ومفيش أي واجهة عامة مجانية بترجّع رصيد عنوان من غير مفتاح العرض. عشان كده كاشف بيتحقق من شكل العنوان بس، ومش بيعرض أرقام. مفتاح العرض (view key) مقروء فقط ومش بيتبعت للسيرفر ولا بيتخزن؛ النسخة اللي بتقرأ بيه لسه محتاجة مصدر بيانات محفظة (light wallet server) وده الخطوة الجاية.',
  en: 'Monero is not like the other chains: balances and history are not public, and no free public endpoint returns a balance for an address without the viewing key. So Kashif validates the address format only and shows no numbers. A view key is read-only and is never sent to this server or stored; the version that can read with it needs a light wallet server and is the next step.',
};

async function inspectMonero(chain, address) {
  return {
    chain: chain.id,
    name: chain.name,
    kind: chain.kind,
    native: { symbol: chain.symbol, decimals: chain.decimals, balance: null, usd: null },
    shielded: true,
    viewable: false,
    integrated: isIntegratedMonero(address),
    address_valid: true,
    tokens: [],
    approvals: { available: false, items: [], count: 0, unlimited: 0, note: 'not applicable on Monero' },
    fees: { recent_native: null, tx_count: 0 },
    history: { items: [], available: false, note: 'no public read path without a view key and a wallet server' },
    note_ar: XMR_NOTE.ar,
    note_en: XMR_NOTE.en,
  };
}

/* --------------------------------------------------------------- inspect */

export async function inspectChain(chainId, address, limit, timings = null) {
  const chain = CHAINS[chainId];
  if (!chain) throw bad('unknown_chain', `unknown chain "${chainId}"`, { chains: CHAIN_IDS });
  if (chain.kind !== detectKind(address)) {
    throw bad('wrong_chain_kind', `"${address}" is not a valid ${chain.name} address`, {
      expected: ADDRESS_RULES[chain.kind].label,
    });
  }
  if (chain.kind === 'evm') return inspectEvm(chain, address, limit, timings);
  if (chain.kind === 'bitcoin') return inspectBitcoin(chain, address, limit);
  if (chain.kind === 'solana') return inspectSolana(chain, address, limit);
  if (chain.kind === 'zcash') return inspectZcash(chain, address, limit);
  if (chain.kind === 'monero') return inspectMonero(chain, address);
  return inspectTron(chain, address, limit);
}

function buildAlerts(chains) {
  const alerts = [];
  const push = (level, chain, kind, ar, en) => alerts.push({ level, chain, kind, message: en, message_ar: ar, message_en: en });

  for (const chain of chains) {
    if (chain.viewable === false) {
      push('info', chain.chain, 'not_publicly_readable',
        `${chain.name}: الرصيد مش مقروء علنًا، فكاشف مش بيعرض أرقام. ${chain.shielded ? 'العنوان محمي أو محتاج مفتاح عرض.' : ''}`.trim(),
        `${chain.name}: the balance is not publicly readable, so no numbers are shown. ${chain.shielded ? 'The address is shielded or needs a viewing key.' : ''}`.trim());
    }
    const suspicious = (chain.tokens || []).filter((t) => t.suspicious);
    if (suspicious.length) {
      const names = suspicious.slice(0, 3).map((t) => t.symbol || t.address.slice(0, 8)).join('، ');
      push('high', chain.chain, 'suspicious_tokens',
        `${suspicious.length} توكن على ${chain.name} شكله مزيف أو تصيّد (${names}). متضغطش على أي لينك في اسمه.`,
        `${suspicious.length} token(s) on ${chain.name} look fake or like phishing (${names}). Do not click any link in their names.`);
    }
    const unverified = (chain.tokens || []).filter((t) => t.unverified);
    if (unverified.length) {
      push('warning', chain.chain, 'unverified_tokens',
        `${unverified.length} توكن على ${chain.name} مش معروف ومش مسعّر — غالباً إسقاط جوي. مش محسوب في رصيدك الحقيقي.`,
        `${unverified.length} token(s) on ${chain.name} are unknown and unpriced, likely airdrop spam. Left out of your real balance.`);
    }
    const unlimited = chain.approvals?.items?.filter((a) => a.unlimited) || [];
    if (unlimited.length) {
      push('high', chain.chain, 'unlimited_approvals',
        `${unlimited.length} تصريح صرف غير محدود ساري على ${chain.name}: العقد ده يقدر يسحب التوكن كله في أي وقت.`,
        `${unlimited.length} unlimited token approval(s) still live on ${chain.name}: that contract can move the whole balance at any time.`);
    }
    const unpriced = (chain.tokens || []).filter((t) => t.unverified);
    if (unpriced.length) {
      push('info', chain.chain, 'unpriced_tokens',
        `${unpriced.length} توكن على ${chain.name} برصيد من غير سعر، فمش داخل في الإجمالي.`,
        `${unpriced.length} token(s) on ${chain.name} hold a balance but have no price, so they are left out of the total.`);
    }
  }
  return alerts;
}

async function inspectWallet(address, chainIds, limit, wantUsd, env = {}, debug = false) {
  const timings = debug ? {} : null;
  const startedAt = Date.now();

  // Prices do not depend on the chain reads, so they start at the same time.
  // Waiting for the chains first was what made the price timeout bite: the
  // sources had already given up before they were even asked.
  const priceIds = [...new Set(chainIds.map((id) => CHAINS[id]?.price).filter(Boolean))];
  const priceStartedAt = Date.now();
  const pricePromise = wantUsd
    ? getPrices(priceIds, { freshMs: clampInt(env.PRICE_FRESH_MS, PRICE_FRESH_MS, 0, PRICE_MAX_AGE_MS) })
    : Promise.resolve({ values: {}, meta: {} });

  // Two at a time, in the order the chains were asked for. Fanning all nine out
  // at once spent the whole subrequest budget on whatever raced first, which is
  // why the first chain's history died while later chains got balances.
  const results = [];
  for (let i = 0; i < chainIds.length; i += 2) {
    const wave = chainIds.slice(i, i + 2);
    const settled = await Promise.allSettled(wave.map((id) => inspectChain(id, address, limit, timings)));
    results.push(...settled);
    if (budgetSpent) {
      for (const id of chainIds.slice(i + 2)) {
        results.push({ status: 'rejected', reason: new BudgetError() });
      }
      break;
    }
  }
  if (timings) timings.chains_ms = Date.now() - startedAt;
  const chains = [];
  const errors = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') chains.push(result.value);
    else if (result.reason?.budget) errors.push({ chain: chainIds[index], skipped: 'subrequest_budget', error: result.reason.message });
    else errors.push({ chain: chainIds[index], error: result.reason?.message || 'failed' });
  });

  const priceResult = await pricePromise;
  const prices = priceResult.values;
  const priceMeta = priceResult.meta;
  if (timings) timings.prices_ms = Date.now() - priceStartedAt;

  let totalUsd = 0;
  let anyPriced = false;
  let unpricedValue = 0;
  for (const chain of chains) {
    const priceId = CHAINS[chain.chain]?.price;
    const price = prices[priceId] ?? null;
    const usd = toUsd(chain.native.balance, price);
    chain.native.usd = usd;
    chain.native.usd_meta = priceMeta[priceId] ?? null;
    if (usd !== null) { totalUsd += usd; anyPriced = true; }
    if (chain.fees) chain.fees.recent_usd = toUsd(chain.fees.recent_native, price);
    for (const token of chain.tokens || []) {
      if (token.usd === null || token.usd === undefined) {
        if (token.unverified && Number(token.balance) > 0) unpricedValue += 1;
      } else {
        totalUsd += token.usd;
        anyPriced = true;
      }
    }
  }

  return {
    ok: true,
    service: SERVICE,
    address,
    kind: detectKind(address),
    checked_at: new Date().toISOString(),
    total_usd_estimate: anyPriced ? Math.round(totalUsd * 100) / 100 : null,
    unpriced_token_count: unpricedValue,
    prices: wantUsd ? prices : undefined,
    price_meta: wantUsd ? priceMeta : undefined,
    stale_prices: wantUsd ? Object.values(priceMeta).some((m) => m && m.stale && m.at) : undefined,
    alerts: buildAlerts(chains),
    chains,
    errors,
    subrequests: subrequestStats(),
    timings: timings || undefined,
    notice: 'Read-only public on-chain data. No keys, no signing, no wallet connection. Balances can lag the chain by seconds; prices are indicative; approvals cover ERC-20 only.',
    version: VERSION,
  };
}

/* ---------------------------------------------------------------- routing */

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseChains(param, address) {
  const allowed = chainsForAddress(address);
  if (!param) return allowed.length ? allowed.slice(0, MAX_CHAINS) : CHAIN_IDS.slice(0, MAX_CHAINS);
  const wanted = String(param).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!wanted.length) throw bad('bad_chains', 'chains parameter is empty');
  const unknown = wanted.filter((id) => !CHAINS[id]);
  if (unknown.length) throw bad('unknown_chain', `unknown chain(s): ${unknown.join(', ')}`, { chains: CHAIN_IDS });
  const wrong = wanted.filter((id) => CHAINS[id].kind !== detectKind(address));
  if (wrong.length) {
    throw bad('wrong_chain_kind', `address type does not match: ${wrong.join(', ')}`, {
      address_kind: detectKind(address),
      valid_for_this_address: allowed,
    });
  }
  if (wanted.length > MAX_CHAINS) throw bad('too_many_chains', `at most ${MAX_CHAINS} chains per request`);
  return wanted;
}

function rateLimit(ip, limit, bucket = 'read', windowMs = 60_000) {
  if (!ip || limit <= 0) return true;
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const row = hits.get(key);
  if (!row || row.reset < now) { hits.set(key, { count: 1, reset: now + windowMs }); return true; }
  row.count += 1;
  return row.count <= limit;
}

export function __clearCache() {
  cache.clear();
  hits.clear();
  rpcCooldown.clear();
  priceCache.clear();
  mcpSession = null;
}

/* ------------------------------------------------- watchtower + pre-send */

async function safeWatch(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err?.code === 'watch_not_configured') {
      throw new HttpError(503, 'watch_not_configured', 'watch storage is not configured on this deployment (bind WATCH_KV)');
    }
    if (err?.code === 'watch_limit') throw new HttpError(429, 'watch_limit', err.message);
    throw err;
  }
}

async function safePush(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err?.code === 'push_not_configured') throw new HttpError(503, 'push_not_configured', err.message);
    if (err?.code === 'push_device_limit') throw new HttpError(429, 'push_device_limit', err.message);
    if (err?.code === 'push_bad_endpoint') throw new HttpError(400, 'push_bad_endpoint', err.message);
    if (err?.code === 'push_bad_subscription') throw new HttpError(400, 'push_bad_subscription', err.message);
    if (err?.code === 'push_payload_too_large') throw new HttpError(400, 'push_payload_too_large', err.message);
    throw err;
  }
}

const samePrefixSuffix = (a, b) => {
  const x = String(a).toLowerCase().replace(/^0x/, '');
  const y = String(b).toLowerCase().replace(/^0x/, '');
  if (x === y) return 'same';
  if (x.length < 10 || y.length < 10) return 'no';
  return x.slice(0, 4) === y.slice(0, 4) && x.slice(-4) === y.slice(-4) ? 'lookalike' : 'no';
};

/**
 * Pre-send check. `compare` holds the addresses this person already trusts, so a
 * fresh address that shares the first and last characters with one of them is
 * flagged as address poisoning before anything is sent.
 */
async function handleCheck(url, cors) {
  const address = (url.searchParams.get('address') || '').trim();
  if (!address) throw bad('missing_address', 'pass ?address=');
  const kind = detectKind(address);
  if (!kind) throw bad('bad_address', 'address is not a valid address for any supported chain');

  const compare = (url.searchParams.get('compare') || '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value && detectKind(value) === kind)
    .slice(0, 10);

  const reasons = [];
  let risk = 'low';
  const raise = (level, code, ar, en) => {
    reasons.push({ code, level, ar, en });
    const order = { low: 0, medium: 1, high: 2 };
    if (order[level] > order[risk]) risk = level;
  };

  let known = false;
  for (const candidate of compare) {
    const relation = samePrefixSuffix(address, candidate);
    if (relation === 'same') {
      known = true;
      break;
    }
    if (relation === 'lookalike') {
      raise('high', 'address_poisoning',
        `العنوان ده بيبدأ وينتهي بنفس حروف عنوان تاني عندك (${candidate.slice(0, 8)}…${candidate.slice(-6)}) لكنه مش هو. دي أشهر طريقة نصب: حد بيبعتلك تحويل صغير من عنوان شبهه عشان تنسخه بالغلط. متبعتش عليه حاجة قبل ما تتأكد.`,
        `This address starts and ends with the same characters as one of your saved addresses (${candidate.slice(0, 8)}…${candidate.slice(-6)}) but is a different address. That is the classic address-poisoning trick: a tiny transfer from a lookalike so you copy the wrong one. Do not send to it until you verify.`);
    }
  }
  if (known) {
    raise('low', 'known_contact', 'العنوان ده من العناوين المحفوظة عندك.', 'This address matches one of your saved addresses.');
  }
  if (!compare.length) {
    raise('low', 'no_reference',
      'مفيش عناوين محفوظة عندك للمقارنة. احفظ العنوان الصح مرة واحدة، وبعدها الفحص هيقدر يكشف العناوين المشابهة.',
      'You have no saved addresses to compare with. Save the correct one once and this check can catch lookalikes.');
  }

  const chainId = (url.searchParams.get('chain') || (kind === 'evm' ? 'ethereum' : kind)).toLowerCase();
  const chain = CHAINS[chainId];
  if (!chain || chain.kind !== kind) {
    throw bad('wrong_chain_kind', `"${chainId}" is not a ${kind} chain`, { chains: chainsForAddress(address) });
  }

  const checks = {};
  if (kind === 'evm') {
    const [balanceHex, nonceHex, code] = await Promise.all([
      rpcCall(chain, 'eth_getBalance', [address, 'latest']).catch(() => null),
      rpcCall(chain, 'eth_getTransactionCount', [address, 'latest']).catch(() => null),
      rpcCall(chain, 'eth_getCode', [address, 'latest']).catch(() => null),
    ]);
    checks.balance = balanceHex ? formatUnits(hexToBigInt(balanceHex), chain.decimals, 8) : null;
    checks.nonce = nonceHex ? Number(hexToBigInt(nonceHex)) : null;
    checks.is_contract = code ? code !== '0x' : null;
    if (checks.is_contract) {
      raise('medium', 'is_contract',
        'العنوان ده عقد (contract) مش محفظة شخص. لو بتبعت له تحويل عادي ممكن المبلغ يضيع.',
        'This is a contract address, not a person wallet. A plain transfer to it can be lost.');
    }
    if (checks.nonce === 0 && checks.balance === '0') {
      raise('medium', 'unused_address',
        'العنوان ده معملش أي معاملة قبل كده ومفيش فيه رصيد. اتأكد منه تاني قبل الإرسال.',
        'This address has never sent a transaction and holds no balance. Double-check it before sending.');
    }
  }

  const verdicts = {
    low: { ar: 'شكله سليم، بس راجع أول وآخر حروف العنوان بنفسك.', en: 'Looks fine, but check the first and last characters yourself.' },
    medium: { ar: 'فيه حاجة محتاجة تأكيد قبل ما تبعت.', en: 'Something needs confirming before you send.' },
    high: { ar: 'متوقفش: العنوان ده شبه عنوان تاني عندك. متبعتش قبل ما تتأكد من مصدر تاني.', en: 'Stop: this address looks like another one you use. Do not send until you verify from another source.' },
  };

  return json({
    ok: true,
    address,
    kind,
    chain: chain.id,
    risk,
    verdict_ar: verdicts[risk].ar,
    verdict_en: verdicts[risk].en,
    reasons,
    checks,
    compared_with: compare,
    notice: 'Advisory only: this reads public chain data. It cannot stop a transfer and never touches a key.',
    version: VERSION,
  }, 200, { ...cors, 'cache-control': 'no-store' });
}

async function handleCreateWatch(request, cors, env, ip) {
  const perHour = clampInt(env.WRITE_LIMIT_PER_HOUR, 6, 0, 100);
  if (!rateLimit(ip, perHour, 'write', 3_600_000)) {
    return json({ ok: false, error: { code: 'rate_limited', message: `watch registration is limited to ${perHour} per hour` } }, 429, { ...cors, 'retry-after': '3600' });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    throw bad('bad_json', 'send a JSON body: {"address": "0x...", "chains": ["ethereum"]}');
  }
  const address = String(body?.address || '').trim();
  if (!detectKind(address)) {
    throw bad('bad_address', 'address is not a valid address for any supported chain', {
      formats: Object.fromEntries(Object.entries(ADDRESS_RULES).map(([k, v]) => [k, v.label])),
    });
  }
  let chains = Array.isArray(body?.chains) ? body.chains.map((c) => String(c).toLowerCase()) : [];
  if (!chains.length) chains = chainsForAddress(address);
  const unknown = chains.filter((id) => !CHAINS[id]);
  if (unknown.length) throw bad('unknown_chain', `unknown chain(s): ${unknown.join(', ')}`, { chains: CHAIN_IDS });
  const wrong = chains.filter((id) => CHAINS[id].kind !== detectKind(address));
  if (wrong.length) throw bad('wrong_chain_kind', `address type does not match: ${wrong.join(', ')}`);
  if (chains.length > WATCH_LIMITS.maxChains) throw bad('too_many_chains', `at most ${WATCH_LIMITS.maxChains} chains per watch`);

  const created = await safeWatch(() => createWatch(env, {
    address,
    chains,
    inspect: (addr, ids, limit) => inspectWallet(addr, ids, limit, true, env),
  }));

  return json({
    ok: true,
    watch: { ...publicView(created.record), token: created.token },
    keep_safe: 'The token is the only way to read or remove this watch. It is stored in this app only; the server keeps a hash of it.',
    policy: 'Nothing is deleted silently: the watch stays until you remove it, or 30 days after the last read.',
    version: VERSION,
  }, 201, { ...cors, 'cache-control': 'no-store' });
}

/** Cron entry point: Cloudflare calls this on the schedule in wrangler.toml. */
/** Cron entry point: Cloudflare calls this on the schedule in wrangler.toml. */
export async function scheduled(event, env, ctx) {
  etherscanApiKey = String(env.ETHERSCAN_API_KEY || '');
  // One push budget for the whole run: the crypto has to fit in the free plan's
  // CPU per invocation, however many watches alert at once.
  const pushBudget = { remaining: PUSH_LIMITS.maxPerRun };
  const run = runWatchCycle(env, {
    inspect: (addr, ids, limit) => inspectWallet(addr, ids, limit, true, env),
    // Push is an extra channel for the same alert. The alert is already stored
    // before this runs, and deliverAlerts never throws.
    onAlerts: ({ record, alerts }) => deliverAlerts(env, record, alerts, { budget: pushBudget }),
  });
  if (ctx?.waitUntil) ctx.waitUntil(run);
  else await run;
}

/* ------------------------------------------------------------- web push */

async function handlePushKey(env, cors) {
  const status = pushStatus(env);
  if (!status.configured) {
    return json({
      ok: false,
      error: {
        code: 'push_not_configured',
        message: 'push is not configured on this deployment (set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)',
      },
    }, 503, { ...cors, 'cache-control': 'no-store' });
  }
  return json({
    ok: true,
    public_key: status.public_key,
    ttl_seconds: status.ttl_seconds,
    max_devices: status.max_devices_per_watch,
    note: 'Subscribe with this key as applicationServerKey, then POST the subscription to /v1/push/subscribe with the watch id and token.',
  }, 200, { ...cors, 'cache-control': 'public, max-age=300' });
}

async function readPushBody(request) {
  try {
    return await request.json();
  } catch {
    throw bad('bad_json', 'send a JSON body: {"watch_id": "w_…", "token": "…", "subscription": {…}}');
  }
}

async function handlePushSubscribe(request, cors, env, ip) {
  const perHour = clampInt(env.PUSH_WRITE_LIMIT_PER_HOUR, 20, 0, 200);
  if (!rateLimit(ip, perHour, 'push', 3_600_000)) {
    return json({ ok: false, error: { code: 'rate_limited', message: `push registration is limited to ${perHour} per hour` } }, 429, { ...cors, 'retry-after': '3600' });
  }
  if (!pushConfigured(env)) {
    throw new HttpError(503, 'push_not_configured', 'push is not configured on this deployment (set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)');
  }
  const body = await readPushBody(request);
  const watchId = String(body?.watch_id || '').trim();
  const token = String(body?.token || '');
  if (!watchId || !token) throw bad('missing_watch', 'watch_id and token are required: the token is what proves this device may receive alerts for that watch');

  const watch = await safeWatch(() => getWatch(env, watchId, token));
  if (!watch) throw new HttpError(404, 'watch_not_found', 'no watch with that id and token');

  const ua = request.headers.get('user-agent') || body?.ua || '';
  const result = await safePush(() => addDevice(env, watch, { subscription: body?.subscription, lang: body?.lang, ua }));

  return json({
    ok: true,
    device: result.device,
    devices: result.devices,
    policy: 'The device is stored against this watch only. Stop the watch, or unsubscribe from the app, and this record goes with it.',
  }, 201, { ...cors, 'cache-control': 'no-store' });
}

async function handlePushUnsubscribe(request, cors, env, ip) {
  const perHour = clampInt(env.PUSH_WRITE_LIMIT_PER_HOUR, 20, 0, 200);
  if (!rateLimit(ip, perHour, 'push', 3_600_000)) {
    return json({ ok: false, error: { code: 'rate_limited', message: `push registration is limited to ${perHour} per hour` } }, 429, { ...cors, 'retry-after': '3600' });
  }
  const body = await readPushBody(request);
  const watchId = String(body?.watch_id || '').trim();
  const token = String(body?.token || '');
  const endpoint = String(body?.endpoint || body?.subscription?.endpoint || '').trim();
  if (!watchId || !token || !endpoint) throw bad('missing_watch', 'watch_id, token and endpoint are required');

  const watch = await safeWatch(() => getWatch(env, watchId, token));
  if (!watch) throw new HttpError(404, 'watch_not_found', 'no watch with that id and token');

  const result = await safePush(() => removeDevice(env, watchId, endpoint));
  return json({ ok: true, removed: result.removed, devices: result.devices }, 200, { ...cors, 'cache-control': 'no-store' });
}


export default {
  async fetch(request, env = {}) {
    resetSubrequestBudget();
    const url = new URL(request.url);
    const origin = env.ALLOWED_ORIGIN || '*';
    etherscanApiKey = String(env.ETHERSCAN_API_KEY || '');
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'content-type, x-api-key',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
      vary: 'origin',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    // Reads are GET. The only writes are watch registration and removal, and
    // push subscription, which store nothing but a public address, a snapshot
    // and the push endpoint the browser handed us.
    const isWatchPath = url.pathname === '/v1/watch' || url.pathname.startsWith('/v1/watch/');
    const isPushWritePath = url.pathname === '/v1/push/subscribe' || url.pathname === '/v1/push/unsubscribe';
    const isWrite = (isWatchPath && (request.method === 'POST' || request.method === 'DELETE'))
      || (isPushWritePath && request.method === 'POST');
    if (!isWrite && request.method !== 'GET') {
      return json({ ok: false, error: { code: 'method_not_allowed', message: 'GET only' } }, 405, cors);
    }

    const ip = request.headers.get('cf-connecting-ip') || '';
    const perMinute = clampInt(env.RATE_LIMIT_PER_MIN, 60, 0, 10_000);
    if (!rateLimit(ip, perMinute)) {
      return json({ ok: false, error: { code: 'rate_limited', message: 'too many requests, retry in a minute' } }, 429, { ...cors, 'retry-after': '60' });
    }

    if (env.API_KEY) {
      const key = request.headers.get('x-api-key') || url.searchParams.get('key');
      const browserOk = env.ALLOWED_ORIGIN && request.headers.get('origin') === env.ALLOWED_ORIGIN;
      if (key !== env.API_KEY && !browserOk) {
        return json({ ok: false, error: { code: 'unauthorized', message: 'missing or wrong X-Api-Key' } }, 401, cors);
      }
    }

    try {
      const path = url.pathname.replace(/\/+$/, '') || '/';

      if (path === '/' || path === '/health') {
        return json({
          ok: true,
          service: SERVICE,
          version: VERSION,
          read_only: true,
          endpoints: [
            '/health', '/v1/chains', '/v1/wallet/{address}', '/v1/tx/{chain}/{address}',
            '/v1/check', '/v1/watch (POST)', '/v1/watch/{id}', '/v1/watch/{id}/report',
            '/v1/push/key', '/v1/push/subscribe (POST)', '/v1/push/unsubscribe (POST)',
          ],
          chains: CHAIN_IDS,
          features: ['balances', 'token-discovery', 'suspicious-token-flags', 'erc20-approvals', 'fees', 'watchtower', 'address-poisoning-check', 'web-push'],
          watch_limits: WATCH_LIMITS,
          push: pushStatus(env),
          time: new Date().toISOString(),
        }, 200, { ...cors, 'cache-control': 'no-store' });
      }

      if (path === '/v1/chains') {
        return json({
          ok: true,
          chains: CHAIN_IDS.map((id) => {
            const chain = CHAINS[id];
            return {
              id: chain.id,
              name: chain.name,
              kind: chain.kind,
              symbol: chain.symbol,
              chain_id: chain.chainId ?? null,
              address_type: ADDRESS_RULES[chain.kind].label,
              history: Boolean(chain.kind === 'evm' || chain.history),
              tokens: (chain.tokens || []).map((t) => t.symbol),
              approvals: chain.kind === 'evm',
              rpc_endpoints: (chain.rpc || []).length,
            };
          }),
        }, 200, { ...cors, 'cache-control': 'public, max-age=3600' });
      }

      if (path === '/v1/wallet') {
        const address = (url.searchParams.get('address') || '').trim();
        if (!address) throw bad('missing_address', 'pass ?address=');
        return await handleWallet(address, url, cors, env);
      }

      const walletMatch = path.match(/^\/v1\/wallet\/([^/]+)$/);
      if (walletMatch) return await handleWallet(decodeURIComponent(walletMatch[1]).trim(), url, cors, env);

      const txMatch = path.match(/^\/v1\/tx\/([^/]+)\/([^/]+)$/);
      if (txMatch) return await handleTx(txMatch[1].toLowerCase(), decodeURIComponent(txMatch[2]).trim(), url, cors);

      if (path === '/v1/tx') {
        const chainId = (url.searchParams.get('chain') || '').trim().toLowerCase();
        const address = (url.searchParams.get('address') || '').trim();
        if (!chainId) throw bad('missing_chain', 'pass ?chain=');
        if (!address) throw bad('missing_address', 'pass ?address=');
        return await handleTx(chainId, address, url, cors);
      }

      if (path === '/v1/check') {
        return await handleCheck(url, cors);
      }

      if (path === '/v1/push/key') {
        return await handlePushKey(env, cors);
      }

      if (path === '/v1/push/subscribe') {
        if (request.method !== 'POST') {
          return json({ ok: false, error: { code: 'method_not_allowed', message: 'POST /v1/push/subscribe with the watch id, token and subscription' } }, 405, cors);
        }
        return await handlePushSubscribe(request, cors, env, ip);
      }

      if (path === '/v1/push/unsubscribe') {
        if (request.method !== 'POST') {
          return json({ ok: false, error: { code: 'method_not_allowed', message: 'POST /v1/push/unsubscribe with the watch id, token and endpoint' } }, 405, cors);
        }
        return await handlePushUnsubscribe(request, cors, env, ip);
      }

      if (path === '/v1/watch') {
        if (request.method !== 'POST') {
          return json({ ok: false, error: { code: 'method_not_allowed', message: 'POST /v1/watch to register an address' } }, 405, cors);
        }
        return await handleCreateWatch(request, cors, env, ip);
      }

      const watchMatch = path.match(/^\/v1\/watch\/([A-Za-z0-9_]+)$/);
      if (watchMatch) {
        const id = watchMatch[1];
        const token = url.searchParams.get('token') || '';
        if (!token) throw new HttpError(401, 'missing_token', 'pass ?token=; the watch token is the only key to this watch');
        if (request.method === 'DELETE') {
          const removed = await safeWatch(() => deleteWatch(env, id, token));
          if (!removed) throw new HttpError(404, 'watch_not_found', 'no watch with that id and token');
          // The push subscriptions belonged to the watch: they go with it.
          await dropWatch(env, id).catch(() => {});
          return json({ ok: true, removed: { id: removed.id, address: removed.address }, policy: 'removed because you asked; nothing is kept, including the push devices attached to it' }, 200, cors);
        }
        const record = await safeWatch(() => getWatch(env, id, token));
        if (!record) throw new HttpError(404, 'watch_not_found', 'no watch with that id and token');
        return json({ ok: true, watch: publicView(record) }, 200, { ...cors, 'cache-control': 'no-store' });
      }

      const reportMatch = path.match(/^\/v1\/watch\/([A-Za-z0-9_]+)\/report$/);
      if (reportMatch) {
        const token = url.searchParams.get('token') || '';
        if (!token) throw new HttpError(401, 'missing_token', 'pass ?token=; the watch token is the only key to this watch');
        const record = await safeWatch(() => getWatch(env, reportMatch[1], token));
        if (!record) throw new HttpError(404, 'watch_not_found', 'no watch with that id and token');
        const lang = (url.searchParams.get('lang') || 'ar').toLowerCase() === 'en' ? 'en' : 'ar';
        return json({
          ok: true,
          watch_id: record.id,
          address: record.address,
          lang,
          generated_at: new Date().toISOString(),
          report: buildReport(record, lang),
          alerts_total: (record.alerts || []).length,
          high_alerts: (record.alerts || []).filter((a) => a.level === 'high').length,
        }, 200, { ...cors, 'cache-control': 'no-store' });
      }

      throw new HttpError(404, 'not_found', `no route for ${path}`);
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ ok: false, error: { code: err.code, message: err.message, ...(err.extra || {}) } }, err.status, cors);
      }
      return json({ ok: false, error: { code: 'internal_error', message: 'unexpected error' } }, 500, cors);
    }
  },
};

async function handleTx(chainId, address, url, cors) {
  if (!detectKind(address)) {
    throw bad('bad_address', 'address is not a valid address for any supported chain', {
      formats: Object.fromEntries(Object.entries(ADDRESS_RULES).map(([k, v]) => [k, v.label])),
    });
  }
  const limit = clampInt(url.searchParams.get('limit'), DEFAULT_TX, 1, MAX_TX);
  const key = `tx:${chainId}:${address}:${limit}`;
  const cached = cacheGet(key);
  if (cached) return json(cached, 200, { ...cors, 'cache-control': 'public, max-age=30', 'x-cache': 'hit' });
  const result = await inspectChain(chainId, address, limit);
  const body = { ok: true, chain: chainId, address, history: result.history, checked_at: new Date().toISOString(), version: VERSION };
  cacheSet(key, body, 30_000);
  return json(body, 200, { ...cors, 'cache-control': 'public, max-age=30', 'x-cache': 'miss' });
}

async function handleWallet(address, url, cors, env = {}) {
  if (!detectKind(address)) {
    throw bad('bad_address', 'address is not a valid address for any supported chain', {
      formats: Object.fromEntries(Object.entries(ADDRESS_RULES).map(([k, v]) => [k, v.label])),
    });
  }
  const chains = parseChains(url.searchParams.get('chains'), address);
  const limit = clampInt(url.searchParams.get('limit'), DEFAULT_TX, 1, MAX_TX);
  const wantUsd = url.searchParams.get('usd') !== '0';
  const key = `wallet:${address}:${chains.join(',')}:${limit}:${wantUsd}`;
  const cached = cacheGet(key);
  if (cached) return json(cached, 200, { ...cors, 'cache-control': 'public, max-age=20', 'x-cache': 'hit' });
  const body = await inspectWallet(address, chains, limit, wantUsd, env, url.searchParams.get('debug') === '1');
  cacheSet(key, body, 20_000);
  return json(body, 200, { ...cors, 'cache-control': 'public, max-age=20', 'x-cache': 'miss' });
}
