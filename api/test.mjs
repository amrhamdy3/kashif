/**
 * Unit tests for kashif-api.
 * Run: node --test test.mjs   (Node 20+, no dependencies)
 *
 * Every upstream is stubbed: no network, no keys, deterministic values. Fixtures
 * mirror the real shapes of JSON-RPC, Blockscout v2, mempool.space, Solana RPC,
 * TronGrid, CoinGecko and the Etherscan MCP tools (get_token_transfers, get_logs).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { formatUnits, detectKind, __clearCache, scheduled } from './worker.js';
import { runWatchCycle, buildReport, diffSnapshots, snapshotFromWallet, WATCH_LIMITS } from './watch.js';

/* ------------------------------------------------------------- fixtures */

const EVM_ADDRESS = '0x1111111111111111111111111111111111111111';
const EVM_SECOND = '0x2222222222222222222222222222222222222222';
const EVM_THIRD = '0x3333333333333333333333333333333333333333';
const BTC_ADDRESS = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const SOL_ADDRESS = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const TRON_ADDRESS = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
const ZEC_T_ADDRESS = 't1MASi45ub7Qe4ZE36UT5G6cU4ud8Fhhe4d';
const ZEC_Z_ADDRESS = 'zs1eS4F3cw9KTAb8dLcukC7edhDQ7cn5d4gEYkbUrMWeWQLGsCmrG6dLaYyNoVKf58ZTBqNAYT3j5q';
const XMR_ADDRESS = '4cdsyuMNmPfYetW5v6JXmj54omLidkuVKnRyjP2WPBg8Y4ErK9pGSSxY6BVScJy9uUxcJnTPkyRFA6CAFjF1YveCHK1ATbQ';

const USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const FAKE_USDC = '0xDead000000000000000000000000000000000001';
const PHISH_TOKEN = '0xDead000000000000000000000000000000000002';
const SPENDER_UNLIMITED = '0x9999999999999999999999999999999999999999';
const SPENDER_REVOKED = '0x8888888888888888888888888888888888888888';

const BALANCES = {
  [EVM_ADDRESS]: '0x14d1120d7b160000', // 1.5 ETH
  [EVM_SECOND]: '0x0',
  [EVM_THIRD]: '0xde0b6b3a7640000', // 1 ETH
};

const pad = (hex) => hex.toLowerCase().replace(/^0x/, '').padStart(64, '0');

const rpcResponse = (method, params) => {
  const address = String(params?.[0] || '');
  if (method === 'eth_getBalance') return { jsonrpc: '2.0', id: 1, result: BALANCES[address] ?? '0x0' };
  if (method === 'eth_getTransactionCount') return { jsonrpc: '2.0', id: 1, result: '0x2a' };
  if (method === 'eth_call') {
    const call = params?.[0] || {};
    const to = String(call.to || '').toLowerCase();
    const data = String(call.data || '');
    const selector = data.slice(0, 10);

    if (selector === '0x70a08231') {
      const holder = `0x${data.slice(-40)}`;
      if (holder !== EVM_ADDRESS.toLowerCase()) return { jsonrpc: '2.0', id: 1, result: `0x${'0'.repeat(64)}` };
      if (to === USDC.toLowerCase()) return { jsonrpc: '2.0', id: 1, result: `0x${(12345678n).toString(16).padStart(64, '0')}` };
      if (to === FAKE_USDC.toLowerCase()) return { jsonrpc: '2.0', id: 1, result: `0x${(1000000n).toString(16).padStart(64, '0')}` };
      if (to === PHISH_TOKEN.toLowerCase()) return { jsonrpc: '2.0', id: 1, result: `0x${(5n * 10n ** 18n).toString(16).padStart(64, '0')}` };
      return { jsonrpc: '2.0', id: 1, result: `0x${'0'.repeat(64)}` };
    }

    if (selector === '0xdd62ed3e') {
      const spender = `0x${data.slice(-40)}`;
      if (spender === SPENDER_UNLIMITED.toLowerCase()) {
        return { jsonrpc: '2.0', id: 1, result: `0x${(2n ** 256n - 1n).toString(16)}` };
      }
      return { jsonrpc: '2.0', id: 1, result: `0x${'0'.repeat(64)}` };
    }

    return { jsonrpc: '2.0', id: 1, result: `0x${'0'.repeat(64)}` };
  }
  return { jsonrpc: '2.0', id: 1, result: null };
};

const blockscoutTx = (hash, value, from, to) => ({
  hash,
  timestamp: '2026-12-10T10:00:00.000000Z',
  block_number: 21_000_000,
  value,
  fee: { value: '21000000000000' },
  status: 'ok',
  method: 'transfer',
  from: { hash: from },
  to: { hash: to },
});

const MCP_TRANSFERS = [
  { contractAddress: USDC, tokenSymbol: 'USDC', tokenName: 'USD Coin', tokenDecimal: '6', from: '0xaaa', to: EVM_ADDRESS, value: '12345678' },
  { contractAddress: FAKE_USDC, tokenSymbol: 'USDC', tokenName: 'USD Coin', tokenDecimal: '6', from: '0xbbb', to: EVM_ADDRESS, value: '1000000' },
  { contractAddress: PHISH_TOKEN, tokenSymbol: 'BONUS', tokenName: 'Claim your airdrop at claim-rewards.xyz', tokenDecimal: '18', from: '0xccc', to: EVM_ADDRESS, value: '5' },
];

const MCP_LOGS = [
  { address: USDC, topics: ['0xapproval', `0x${pad(EVM_ADDRESS)}`, `0x${pad(SPENDER_UNLIMITED)}`], data: '0xff', timeStamp: '1796000000' },
  { address: FAKE_USDC, topics: ['0xapproval', `0x${pad(EVM_ADDRESS)}`, `0x${pad(SPENDER_REVOKED)}`], data: '0x01', timeStamp: '1796000001' },
];

let fetchLog = [];

function jsonResponse(obj, headers = {}) {
  return new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json', ...headers } });
}

function stubFetch() {
  __clearCache();
  fetchLog = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init.body ? JSON.parse(init.body) : null;
    fetchLog.push({ url, body });

    if (url.includes('mcp-keyless.etherscan.io')) {
      if (body?.method === 'initialize') {
        return jsonResponse({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'etherscan-mcp' } } }, { 'mcp-session-id': 'test-session' });
      }
      if (body?.method === 'notifications/initialized') return new Response('', { status: 202 });
      if (body?.method === 'tools/call') {
        const name = body.params?.name;
        const rows = name === 'get_token_transfers' ? MCP_TRANSFERS : name === 'get_logs' ? MCP_LOGS : [];
        const text = JSON.stringify({ ok: true, status: '1', message: 'OK', result: rows });
        return jsonResponse({ jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text }] } });
      }
      return jsonResponse({ jsonrpc: '2.0', id: 3, result: {} });
    }

    if (url.includes('api.blockchair.com/zcash/dashboards/address/')) {
      return jsonResponse({
        data: {
          [ZEC_T_ADDRESS]: {
            address: { balance: '150000000', received: '400000000', spent: '250000000', transaction_count: 7 },
            transactions: ['zec-tx-1', 'zec-tx-2'],
          },
        },
        context: { code: 200, state: 3665757 },
      });
    }
    if (url.includes('coingecko')) {
      return jsonResponse({ bitcoin: { usd: 50000 }, ethereum: { usd: 2000 }, solana: { usd: 100 }, tron: { usd: 0.25 }, binancecoin: { usd: 500 }, 'polygon-ecosystem-token': { usd: 0.5 } });
    }
    if (url.includes('blockscout')) {
      return jsonResponse({
        items: [
          blockscoutTx('0xaaa', '1000000000000000000', EVM_ADDRESS, '0x9999999999999999999999999999999999999997'),
          blockscoutTx('0xbbb', '500000000000000000', '0x8888888888888888888888888888888888888887', EVM_ADDRESS),
        ],
      });
    }
    if (url.includes('mempool.space/api/address/') && url.endsWith('/txs')) {
      return jsonResponse([
        {
          txid: 'btc-tx-1',
          status: { confirmed: true, block_height: 800000, block_time: 1796000000 },
          fee: 1500,
          vin: [{ prevout: { scriptpubkey_address: BTC_ADDRESS, value: 200000 } }],
          vout: [
            { scriptpubkey_address: 'bc1qother', value: 150000 },
            { scriptpubkey_address: BTC_ADDRESS, value: 48500 },
          ],
        },
      ]);
    }
    if (url.includes('mempool.space/api/address/')) {
      return jsonResponse({
        address: BTC_ADDRESS,
        chain_stats: { funded_txo_sum: 500000000, spent_txo_sum: 200000000, tx_count: 42 },
        mempool_stats: { funded_txo_sum: 1000000, spent_txo_sum: 0 },
      });
    }
    if (url.includes('mainnet-beta.solana.com')) {
      if (body?.method === 'getBalance') return jsonResponse({ jsonrpc: '2.0', id: 1, result: { context: { slot: 1 }, value: 2500000000 } });
      if (body?.method === 'getAccountInfo') return jsonResponse({ jsonrpc: '2.0', id: 1, result: { context: { slot: 1 }, value: { lamports: 2500000000 } } });
      if (body?.method === 'getSignaturesForAddress') {
        return jsonResponse({ jsonrpc: '2.0', id: 1, result: [{ signature: 'sig-1', slot: 480127303, blockTime: 1796976010, confirmationStatus: 'finalized', err: null, memo: null }] });
      }
      return jsonResponse({ jsonrpc: '2.0', id: 1, result: null });
    }
    if (url.includes('trongrid.io/v1/accounts/') && url.includes('/transactions')) {
      return jsonResponse({
        data: [
          {
            txID: 'tron-tx-1',
            block_timestamp: 1796000000000,
            raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { amount: 2500000, owner_address: '41abc', to_address: '41def' } } }] },
            ret: [{ contractRet: 'SUCCESS', fee: 1100000 }],
          },
        ],
      });
    }
    if (url.includes('trongrid.io/v1/accounts/')) {
      return jsonResponse({ data: [{ address: '41abc', balance: 12500000, trc20: [{ TContract: '5000000' }] }] });
    }
    if (Array.isArray(body)) {
      return jsonResponse(body.map((row) => ({ ...rpcResponse(row.method, row.params), id: row.id })));
    }
    if (body && body.jsonrpc) return jsonResponse(rpcResponse(body.method, body.params));

    throw new Error(`unstubbed url ${url}`);
  };
}

function request(path, { headers = {}, env = {} } = {}) {
  return worker.fetch(new Request(`https://api.example.com${path}`, { headers }), env);
}

const baseHeaders = { 'cf-connecting-ip': '203.0.113.7' };

/* ---------------------------------------------------------------- tests */

test('formatUnits handles wei, decimals and trimming', () => {
  assert.equal(formatUnits('0', 18), '0');
  assert.equal(formatUnits('1000000000000000000', 18), '1');
  assert.equal(formatUnits('1500000000000000000', 18), '1.5');
  assert.equal(formatUnits('12345678', 6), '12.345678');
  assert.equal(formatUnits('1', 18), '0');
  assert.equal(formatUnits('1000000000000000001', 18, 8), '1');
  assert.equal(formatUnits('0x14d1120d7b160000', 18), '1.5');
  assert.equal(formatUnits(undefined, 18), '0');
});

test('detectKind recognises each supported address family', () => {
  assert.equal(detectKind(EVM_ADDRESS), 'evm');
  assert.equal(detectKind(BTC_ADDRESS), 'bitcoin');
  assert.equal(detectKind(SOL_ADDRESS), 'solana');
  assert.equal(detectKind(TRON_ADDRESS), 'tron');
  assert.equal(detectKind('hello'), null);
  assert.equal(detectKind('0x123'), null);
});

test('GET /health advertises a read-only service', async () => {
  stubFetch();
  const res = await request('/health', { headers: baseHeaders });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.read_only, true);
  assert.equal(body.service, 'kashif-api');
  assert.ok(body.features.includes('erc20-approvals'));
});

test('GET /v1/chains lists every chain with address types', async () => {
  stubFetch();
  const body = await (await request('/v1/chains', { headers: baseHeaders })).json();
  const ids = body.chains.map((c) => c.id);
  for (const id of ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'bnb', 'bitcoin', 'solana', 'tron']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.equal(body.chains.find((c) => c.id === 'ethereum').approvals, true);
  assert.equal(body.chains.find((c) => c.id === 'bitcoin').approvals, false);
});

test('rejects an address that is not valid on any chain', async () => {
  stubFetch();
  const res = await request(`/v1/wallet/${encodeURIComponent('not-an-address')}`, { headers: baseHeaders });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'bad_address');
  assert.ok(body.error.formats.evm);
});

test('rejects an unknown chain name', async () => {
  stubFetch();
  const res = await request(`/v1/wallet/${EVM_ADDRESS}?chains=doge`, { headers: baseHeaders });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'unknown_chain');
});

test('rejects a chain that does not match the address type', async () => {
  stubFetch();
  const res = await request(`/v1/wallet/${EVM_ADDRESS}?chains=bitcoin`, { headers: baseHeaders });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'wrong_chain_kind');
});

test('EVM wallet: native balance, priced token, USD total', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.native.balance, '1.5');
  assert.equal(chain.native.usd, 3000);
  const usdc = chain.tokens.find((t) => t.address === USDC);
  assert.equal(usdc.balance, '12.345678');
  assert.equal(usdc.usd, 12.35);
  assert.equal(usdc.verified, true);
  assert.equal(usdc.suspicious, false);
  assert.equal(body.total_usd_estimate, 3012.35);
});

test('fake tokens are discovered and flagged', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const tokens = body.chains[0].tokens;

  const lookalike = tokens.find((t) => t.address === FAKE_USDC);
  assert.ok(lookalike, 'lookalike USDC should be listed');
  assert.equal(lookalike.verified, false);
  assert.equal(lookalike.suspicious, true);
  assert.ok(lookalike.reasons.some((r) => /well-known token/.test(r)));

  const phishing = tokens.find((t) => t.address === PHISH_TOKEN);
  assert.equal(phishing.suspicious, true);
  assert.ok(phishing.reasons.some((r) => /link/.test(r)));
  assert.ok(phishing.reasons.some((r) => /claim\/airdrop lure/.test(r)));

  assert.equal(body.chains[0].token_discovery, 'transfer-history');
  assert.ok(body.alerts.some((a) => a.kind === 'suspicious_tokens'));
});

test('zero balances are dropped even when the token is discovered', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_SECOND}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(body.chains[0].tokens.length, 0);
  assert.equal(body.chains[0].native.balance, '0');
});

test('live approvals: unlimited flagged, revoked dropped', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const approvals = body.chains[0].approvals;
  assert.equal(approvals.available, true);
  assert.equal(approvals.count, 1);
  assert.equal(approvals.unlimited, 1);
  assert.equal(approvals.items[0].spender, SPENDER_UNLIMITED.toLowerCase());
  assert.equal(approvals.items[0].allowance, 'unlimited');
  assert.equal(approvals.items[0].risk, 'high');
  assert.ok(!approvals.items.some((i) => i.spender === SPENDER_REVOKED.toLowerCase()), 'revoked approval must be dropped');
  assert.ok(body.alerts.some((a) => a.level === 'high' && a.kind === 'unlimited_approvals'));
});

test('fees paid are summed from the recent transactions', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const fees = body.chains[0].fees;
  assert.equal(fees.tx_count, 2);
  assert.equal(fees.recent_native, '0.000042');
  assert.equal(fees.recent_usd, 0.08);
});

test('EVM wallet: recent transactions are classified in/out', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum&limit=5`, { headers: baseHeaders })).json();
  const history = body.chains[0].history;
  assert.equal(history.available, true);
  assert.equal(history.items[0].direction, 'out');
  assert.equal(history.items[1].direction, 'in');
  assert.equal(history.items[0].fee, '0.000021');
});

test('without the Etherscan tools the wallet still answers from balances only', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('mcp-keyless')) throw new Error('mcp down');
    return realFetch(input, init);
  };
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(body.chains.length, 1);
  assert.equal(body.chains[0].token_discovery, 'registry-only');
  assert.equal(body.chains[0].approvals.available, false);
  assert.ok(body.chains[0].approvals.note.includes('unavailable'));
  assert.ok(body.chains[0].tokens.some((t) => t.address === USDC), 'registry token still listed');
});

test('one failing chain does not sink the whole response', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/base-rpc|mainnet\.base\.org|base\.drpc|1rpc\.io\/base/.test(url)) throw new Error('connect timeout');
    return realFetch(input, init);
  };
  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum,base`, { headers: baseHeaders })).json();
  assert.equal(body.chains.length, 1);
  assert.equal(body.chains[0].chain, 'ethereum');
  assert.equal(body.errors[0].chain, 'base');
});

test('Bitcoin wallet: balance, pending delta, net tx amount, fees', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${BTC_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.chain, 'bitcoin');
  assert.equal(chain.native.balance, '3');
  assert.equal(chain.pending, '0.01');
  assert.equal(chain.native.usd, 150000);
  assert.equal(chain.history.items[0].delta, '-0.001515');
  assert.equal(chain.fees.recent_native, '0.000015');
});

test('Solana wallet: lamports to SOL and signature list', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${SOL_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.chain, 'solana');
  assert.equal(chain.native.balance, '2.5');
  assert.equal(chain.exists, true);
  assert.equal(chain.history.items[0].hash, 'sig-1');
});

test('Tron wallet: sun to TRX, TRC20 count only, transfers and fees', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${TRON_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.native.balance, '12.5');
  assert.equal(chain.tokens.length, 0);
  assert.equal(chain.trc20_contracts, 1);
  assert.equal(chain.history.items[0].value, '2.5');
  assert.equal(chain.fees.recent_native, '1.1');
});

test('default chain set follows the address family', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${BTC_ADDRESS}`, { headers: baseHeaders })).json();
  assert.deepEqual(body.chains.map((c) => c.chain), ['bitcoin']);
  assert.equal(body.errors.length, 0);
});

test('GET /v1/tx returns only history for one chain', async () => {
  stubFetch();
  const body = await (await request(`/v1/tx/ethereum/${EVM_ADDRESS}?limit=1`, { headers: baseHeaders })).json();
  assert.equal(body.chain, 'ethereum');
  assert.equal(body.history.items.length, 1);
});

test('GET /v1/tx?chain=&address= is the router-friendly shape', async () => {
  stubFetch();
  const res = await request(`/v1/tx?chain=ethereum&address=${EVM_ADDRESS}&limit=1`, { headers: baseHeaders });
  assert.equal(res.status, 200);
  const missing = await request(`/v1/tx?address=${EVM_ADDRESS}`, { headers: baseHeaders });
  assert.equal(missing.status, 400);
});

test('repeated identical reads are served from the in-process cache', async () => {
  stubFetch();
  await request(`/v1/wallet/${EVM_THIRD}?chains=ethereum`, { headers: baseHeaders });
  const firstCount = fetchLog.length;
  const res = await request(`/v1/wallet/${EVM_THIRD}?chains=ethereum`, { headers: baseHeaders });
  assert.equal(res.headers.get('x-cache'), 'hit');
  assert.equal(fetchLog.length, firstCount, 'no upstream calls on a cache hit');
});

test('CORS preflight and headers', async () => {
  stubFetch();
  const preflight = await worker.fetch(new Request('https://api.example.com/v1/wallet', { method: 'OPTIONS' }), {});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET, POST, DELETE, OPTIONS');
  const res = await request('/health', { headers: baseHeaders });
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('API_KEY locks the API except for the allowed browser origin', async () => {
  stubFetch();
  const env = { API_KEY: 'secret-key', ALLOWED_ORIGIN: 'https://kashif.example.pages.dev' };
  assert.equal((await request('/health', { headers: baseHeaders, env })).status, 401);
  assert.equal((await request('/health', { headers: { ...baseHeaders, 'x-api-key': 'secret-key' }, env })).status, 200);
  assert.equal((await request('/health', { headers: { ...baseHeaders, origin: 'https://kashif.example.pages.dev' }, env })).status, 200);
  assert.equal((await request('/health', { headers: { ...baseHeaders, origin: 'https://evil.example' }, env })).status, 401);
});

test('rate limit returns 429 after the per-minute budget', async () => {
  stubFetch();
  const env = { RATE_LIMIT_PER_MIN: '2' };
  const headers = { 'cf-connecting-ip': '198.51.100.9' };
  const codes = [];
  for (let i = 0; i < 3; i += 1) codes.push((await request('/health', { headers, env })).status);
  assert.deepEqual(codes, [200, 200, 429]);
});

test('unknown route and wrong method are reported as JSON', async () => {
  stubFetch();
  const notFound = await request('/v1/nope', { headers: baseHeaders });
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).error.code, 'not_found');
  const wrongMethod = await worker.fetch(new Request('https://api.example.com/health', { method: 'POST' }), {});
  assert.equal(wrongMethod.status, 405);
});

test('no signing surface: wallet reads are GET only, and PUT/PATCH never pass', async () => {
  stubFetch();
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const res = await worker.fetch(new Request('https://api.example.com/v1/wallet', { method }), {});
    assert.equal(res.status, 405, `${method} on /v1/wallet must be rejected`);
  }
  for (const method of ['PUT', 'PATCH']) {
    const res = await worker.fetch(new Request('https://api.example.com/v1/watch', { method }), {});
    assert.equal(res.status, 405, `${method} must be rejected`);
  }
  // The one write path stores a public address, nothing else.
  const post = await worker.fetch(new Request('https://api.example.com/v1/watch', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address: EVM_ADDRESS }),
  }), {});
  assert.equal(post.status, 503, 'without KV the watch feature reports itself unconfigured');
});

/* ------------------------------------------------------ watchtower tests */

function kvStub() {
  const map = new Map();
  return {
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })) };
    },
    _map: map,
  };
}

const LOOKALIKE = '0x1111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1111';

test('watch: create, read, and remove with the token as the only key', async () => {
  stubFetch();
  const env = { WATCH_KV: kvStub() };
  const create = await worker.fetch(new Request('https://api.example.com/v1/watch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.30' },
    body: JSON.stringify({ address: EVM_ADDRESS, chains: ['ethereum'] }),
  }), env);
  assert.equal(create.status, 201);
  const created = await create.json();
  assert.ok(created.watch.id.startsWith('w_'));
  assert.ok(created.watch.token.length >= 32);
  assert.equal(created.watch.address, EVM_ADDRESS);
  assert.equal(created.watch.chains[0], 'ethereum');
  assert.ok(created.watch.chains_state.ethereum.native);

  const id = created.watch.id;
  const read = await worker.fetch(new Request(`https://api.example.com/v1/watch/${id}?token=${created.watch.token}`), env);
  assert.equal(read.status, 200);
  const badToken = await worker.fetch(new Request(`https://api.example.com/v1/watch/${id}?token=wrong`), env);
  assert.equal(badToken.status, 404);

  const removed = await worker.fetch(new Request(`https://api.example.com/v1/watch/${id}?token=${created.watch.token}`, { method: 'DELETE' }), env);
  assert.equal(removed.status, 200);
  const gone = await worker.fetch(new Request(`https://api.example.com/v1/watch/${id}?token=${created.watch.token}`), env);
  assert.equal(gone.status, 404);
});

test('watch: refuses registration past the free-plan cap', async () => {
  stubFetch();
  const env = { WATCH_KV: kvStub() };
  for (let i = 0; i < WATCH_LIMITS.maxWatches; i += 1) {
    env.WATCH_KV._map.set(`w:seed${i}`, JSON.stringify({ id: `w_seed${i}`, address: EVM_ADDRESS, chains: ['ethereum'], last_checked_at: new Date().toISOString(), snapshot: { chains: {} }, alerts: [] }));
  }
  const res = await worker.fetch(new Request('https://api.example.com/v1/watch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.31' },
    body: JSON.stringify({ address: EVM_ADDRESS, chains: ['ethereum'] }),
  }), env);
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, 'watch_limit');
});

test('watch: cycle raises alerts for balance moves, new tokens and new approvals', async () => {
  const before = snapshotFromWallet({
    total_usd_estimate: 100,
    chains: [{
      chain: 'ethereum', native: { balance: '1', usd: 2000 }, tokens: [], fees: { recent_native: '0' },
      approvals: { available: true, items: [] }, history: { items: [{ hash: '0xold' }] },
    }],
  });
  const after = snapshotFromWallet({
    total_usd_estimate: 150,
    chains: [{
      chain: 'ethereum', native: { balance: '1.5', usd: 3000 },
      tokens: [{ address: PHISH_TOKEN, symbol: 'BONUS', balance: '5', verified: false, suspicious: true }],
      fees: { recent_native: '0' },
      approvals: { available: true, items: [{ token: USDC, spender: SPENDER_UNLIMITED, allowance: 'unlimited', unlimited: true }] },
      history: { items: [{ hash: '0xnew' }, { hash: '0xold' }] },
    }],
  });
  const alerts = diffSnapshots(before, after);
  const kinds = alerts.map((a) => a.kind);
  assert.ok(kinds.includes('balance_change'));
  assert.ok(kinds.includes('new_transactions'));
  assert.ok(kinds.includes('suspicious_token'));
  assert.ok(kinds.includes('new_unlimited_approval'));
  const high = alerts.filter((a) => a.level === 'high');
  assert.ok(high.length >= 2);
  assert.ok(high.every((a) => a.ar && a.en), 'every alert carries plain Arabic and English');
});

test('watch: cron cycle persists new alerts and a fresh snapshot', async () => {
  const env = { WATCH_KV: kvStub() };
  const record = {
    id: 'w_test1',
    address: EVM_ADDRESS,
    chains: ['ethereum'],
    token_hash: 'x',
    created_at: new Date().toISOString(),
    last_checked_at: new Date(Date.now() - 3_600_000).toISOString(),
    checks: 1,
    snapshot: snapshotFromWallet({
      total_usd_estimate: 100,
      chains: [{ chain: 'ethereum', native: { balance: '1', usd: 2000 }, tokens: [], fees: {}, approvals: { available: true, items: [] }, history: { items: [] } }],
    }),
    alerts: [],
  };
  env.WATCH_KV._map.set('w:w_test1', JSON.stringify(record));

  const inspect = async () => ({
    checked_at: new Date().toISOString(),
    total_usd_estimate: 120,
    chains: [{
      chain: 'ethereum', native: { balance: '1.2', usd: 2400 },
      tokens: [{ address: PHISH_TOKEN, symbol: 'BONUS', balance: '5', verified: false, suspicious: true }],
      fees: { recent_native: '0' },
      approvals: { available: true, items: [{ token: USDC, spender: SPENDER_UNLIMITED, allowance: 'unlimited', unlimited: true }] },
      history: { items: [{ hash: '0xnew' }] },
    }],
  });

  const result = await runWatchCycle(env, { inspect });
  assert.equal(result.checked, 1);
  assert.ok(result.results[0].alerts >= 3);
  const stored = JSON.parse(env.WATCH_KV._map.get('w:w_test1'));
  assert.equal(stored.checks, 2);
  assert.ok(stored.alerts.length >= 3);
  assert.equal(stored.snapshot.chains.ethereum.native, '1.2');
});

test('watch: weekly report is plain Arabic with the numbers that matter', async () => {
  const record = {
    id: 'w_test2',
    address: EVM_ADDRESS,
    chains: ['ethereum'],
    checks: 12,
    last_checked_at: '2026-12-11T12:00:00.000Z',
    snapshot: snapshotFromWallet({
      total_usd_estimate: 3050.5,
      chains: [{
        chain: 'ethereum', native: { balance: '1.5', usd: 3000 },
        tokens: [
          { address: USDC, symbol: 'USDC', balance: '50', verified: true, suspicious: false },
          { address: PHISH_TOKEN, symbol: 'BONUS', balance: '5', verified: false, suspicious: true },
        ],
        fees: {},
        approvals: { available: true, items: [{ token: USDC, spender: SPENDER_UNLIMITED, allowance: 'unlimited', unlimited: true }] },
        history: { items: [] },
      }],
    }),
    alerts: [
      { level: 'high', kind: 'new_unlimited_approval', chain: 'ethereum', ar: 'تصريح صرف غير محدود جديد', en: 'New unlimited approval' },
      { level: 'warning', kind: 'new_token', chain: 'ethereum', ar: 'توكن جديد', en: 'New token' },
    ],
  };
  const ar = buildReport(record, 'ar');
  assert.ok(ar.includes(record.address));
  assert.ok(ar.includes('عدد الفحوصات'));
  assert.ok(ar.includes('تصريح صرف غير محدود'));
  assert.ok(ar.includes('الخطوة الجاية'));
  const en = buildReport(record, 'en');
  assert.ok(en.includes('Weekly report'));
  assert.ok(en.includes('Next step'));
});

test('report route returns the text through the API', async () => {
  stubFetch();
  const env = { WATCH_KV: kvStub() };
  const created = await (await worker.fetch(new Request('https://api.example.com/v1/watch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.32' },
    body: JSON.stringify({ address: EVM_ADDRESS, chains: ['ethereum'] }),
  }), env)).json();
  const report = await worker.fetch(new Request(`https://api.example.com/v1/watch/${created.watch.id}/report?token=${created.watch.token}&lang=ar`), env);
  assert.equal(report.status, 200);
  const body = await report.json();
  assert.ok(body.report.includes('تقرير الأسبوع'));
});

test('pre-send check: a lookalike of a saved address is a hard stop', async () => {
  stubFetch();
  const res = await worker.fetch(new Request(`https://api.example.com/v1/check?address=${LOOKALIKE}&compare=${EVM_ADDRESS},${EVM_THIRD}&chain=ethereum`), {});
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.risk, 'high');
  assert.ok(body.reasons.some((r) => r.code === 'address_poisoning'));
  assert.ok(body.verdict_ar.includes('متوقفش'));
});

test('pre-send check: a saved address stays low risk, an unknown one is only advisory', async () => {
  stubFetch();
  const known = await (await worker.fetch(new Request(`https://api.example.com/v1/check?address=${EVM_ADDRESS}&compare=${EVM_ADDRESS}&chain=ethereum`), {})).json();
  assert.equal(known.risk, 'low');
  assert.ok(known.reasons.some((r) => r.code === 'known_contact'));

  const other = await (await worker.fetch(new Request(`https://api.example.com/v1/check?address=0xAbCd00000000000000000000000000000000AbCd&chain=ethereum`), {})).json();
  assert.equal(other.risk, 'low');
  assert.ok(other.reasons.some((r) => r.code === 'no_reference'));
});

test('pre-send check: an unused address and a contract both get a warning', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init?.body ? JSON.parse(init.body) : null;
    if (body?.method === 'eth_getCode') return jsonResponse({ jsonrpc: '2.0', id: 1, result: '0x60806040' });
    return realFetch(input, init);
  };
  const res = await worker.fetch(new Request(`https://api.example.com/v1/check?address=${EVM_SECOND}&chain=ethereum`), {});
  const body = await res.json();
  assert.equal(body.checks.is_contract, true);
  assert.ok(body.reasons.some((r) => r.code === 'is_contract'));
  assert.ok(['medium', 'high'].includes(body.risk));
});

test('scheduled handler runs the cycle without throwing', async () => {
  stubFetch();
  const env = { WATCH_KV: kvStub() };
  let waited = false;
  await scheduled({ scheduledTime: Date.now(), cron: '*/15 * * * *' }, env, { waitUntil: (p) => { waited = true; p.catch(() => {}); } });
  assert.equal(waited, true);
});

/* ------------------------------------------------- RPC failover + prices */

const RPC_HOSTS = /publicnode|drpc|mevblocker|flashbots|mainnet\.base\.org|arb1\.arbitrum\.io|mainnet\.optimism\.io|tenderly|onfinality|1rpc\.io|bsc-dataseed/;

test('RPC failover: a 429 on the first endpoint falls through to the next one', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  let firstEndpointCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('ethereum-rpc.publicnode.com')) {
      firstEndpointCalls += 1;
      return new Response('Too Many Requests', { status: 429 });
    }
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(body.chains.length, 1);
  assert.equal(body.chains[0].native.balance, '1.5');
  assert.equal(body.errors.length, 0);
  // Phase 1 fires a few reads at once, so the dead endpoint sees a couple of
  // tries (each request gets exactly one retry) and is then parked.
  assert.ok(firstEndpointCalls >= 2, 'the dead endpoint was actually tried');
  assert.equal(firstEndpointCalls % 2, 0, 'every try on it came in a retry pair');
  assert.ok(firstEndpointCalls <= 6, `the dead endpoint is parked quickly, saw ${firstEndpointCalls} calls`);
  const healthyCalls = fetchLog.filter((c) => /eth\.drpc|mevblocker|flashbots/.test(c.url));
  assert.ok(healthyCalls.length >= 1, 'the next endpoint served the request');
});

test('RPC failover: when every endpoint fails the chain reports one clean error', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init?.body ? JSON.parse(init.body) : null;
    if (body?.jsonrpc && RPC_HOSTS.test(url)) return new Response('Too Many Requests', { status: 429 });
    return realFetch(input, init);
  };

  const res = await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders });
  const body = await res.json();
  assert.equal(res.status, 200, 'the wallet endpoint still answers');
  assert.equal(body.chains.length, 0);
  assert.equal(body.errors.length, 1);
  assert.match(body.errors[0].error, /all 4 RPC endpoints for ethereum failed/);
  assert.match(body.errors[0].error, /429/, 'the last reason is kept');
});

test('every EVM chain carries at least three independent RPC endpoints', async () => {
  stubFetch();
  const body = await (await request('/v1/chains', { headers: baseHeaders })).json();
  for (const chain of body.chains.filter((c) => c.kind === 'evm')) {
    assert.ok(chain.rpc_endpoints >= 3, `${chain.id} has only ${chain.rpc_endpoints}`);
  }
});

test('price fallback: CoinGecko 429 still yields a native USD value from Kraken', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('coingecko')) return new Response('rate limited', { status: 429 });
    if (url.includes('kraken.com')) {
      return jsonResponse({ error: [], result: { XETHZUSD: { c: ['2000.00', '1'] } } });
    }
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.native.balance, '1.5');
  assert.equal(chain.native.usd, 3000, 'native balance is priced from the fallback source');
  assert.ok(body.total_usd_estimate >= 3000);
});

test('price fallback: Coinbase covers a coin the other two do not', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('coingecko')) return new Response('rate limited', { status: 429 });
    if (url.includes('kraken.com')) return jsonResponse({ error: [], result: {} });
    if (url.includes('coinbase.com')) return jsonResponse({ data: { amount: '2000.00', base: 'ETH', currency: 'USD' } });
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(body.chains[0].native.usd, 3000);
});

test('empty Etherscan answers are retried once and then reported as not checked', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  let logCalls = 0;
  let transferCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init?.body ? JSON.parse(init.body) : null;
    if (url.includes('mcp-keyless') && body?.method === 'tools/call') {
      if (body.params?.name === 'get_logs') {
        logCalls += 1;
        const text = JSON.stringify({ ok: true, status: '1', message: 'OK', result: [] });
        return jsonResponse({ jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text }] } });
      }
      if (body.params?.name === 'get_token_transfers') {
        transferCalls += 1;
        const text = JSON.stringify({ ok: true, status: '1', message: 'OK', result: [] });
        return jsonResponse({ jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text }] } });
      }
    }
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const chain = body.chains[0];

  assert.equal(logCalls, 2, 'the empty approval log is asked for exactly once more');
  assert.equal(transferCalls, 2, 'the empty transfer log is asked for exactly once more');
  assert.equal(chain.approvals.available, true);
  assert.equal(chain.approvals.incomplete, true);
  assert.match(chain.approvals.note, /not checked/);
  assert.equal(chain.token_discovery, 'empty-response');
  assert.ok(chain.tokens.some((t) => t.address === USDC), 'known tokens are still listed from the registry');
});

test('a retry that does return rows recovers the approvals', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  let logCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init?.body ? JSON.parse(init.body) : null;
    if (url.includes('mcp-keyless') && body?.method === 'tools/call' && body.params?.name === 'get_logs') {
      logCalls += 1;
      const rows = logCalls === 1 ? [] : MCP_LOGS;
      const text = JSON.stringify({ ok: true, status: '1', message: 'OK', result: rows });
      return jsonResponse({ jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text }] } });
    }
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  const approvals = body.chains[0].approvals;
  assert.equal(logCalls, 2);
  assert.equal(approvals.unlimited, 1, 'the second attempt found the unlimited approval');
  assert.equal(approvals.incomplete, false);
});

/* ---------------------------------------------------- privacy coins tests */

test('detectKind handles Zcash and Monero address shapes', () => {
  assert.equal(detectKind(ZEC_T_ADDRESS), 'zcash');
  assert.equal(detectKind(ZEC_Z_ADDRESS), 'zcash');
  assert.equal(detectKind(XMR_ADDRESS), 'monero');
  assert.equal(detectKind('4' + 'A'.repeat(105)), 'monero', 'integrated addresses are 106 chars');
  assert.equal(detectKind('t1short'), null);
});

test('Zcash transparent: balance, received and transaction deltas', async () => {
  stubFetch();
  const body = await (await request(`/v1/wallet/${ZEC_T_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.chain, 'zcash');
  assert.equal(chain.shielded, false);
  assert.equal(chain.viewable, true);
  assert.equal(chain.native.symbol, 'ZEC');
  assert.equal(chain.native.balance, '1.5');
  assert.equal(chain.received, '4');
  assert.equal(chain.tx_count, 7);
  assert.equal(chain.history.available, true);
  assert.equal(chain.history.items[0].hash, 'zec-tx-1');
  assert.equal(chain.history.items[0].delta, null, 'a bare hash never invents an amount');
  assert.match(chain.history.items[0].note, /not decoded/);
});

test('Zcash shielded: no numbers, no guessing, plain explanation', async () => {
  stubFetch();
  const before = fetchLog.length;
  const body = await (await request(`/v1/wallet/${ZEC_Z_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.chain, 'zcash');
  assert.equal(chain.shielded, true);
  assert.equal(chain.viewable, false);
  assert.equal(chain.native.balance, null, 'a shielded balance is null, never 0');
  assert.equal(chain.native.usd, null);
  assert.equal(chain.history.available, false);
  assert.match(chain.note_en, /encrypted on-chain/);
  assert.ok(chain.note_ar.includes('محمي'));
  assert.equal(fetchLog.filter((c) => c.url.includes('blockchair')).length, 0, 'a shielded address must not hit any explorer');
  assert.ok(body.alerts.some((a) => a.kind === 'not_publicly_readable'));
  assert.equal(body.total_usd_estimate, null, 'nothing priced when nothing is visible');
});

test('Zcash source failure is reported as an error, never as a zero balance', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('blockchair')) return new Response('{"context":{"code":430,"error":"blacklisted"}}', { status: 430 });
    return realFetch(input, init);
  };
  const res = await request(`/v1/wallet/${ZEC_T_ADDRESS}`, { headers: baseHeaders });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.chains.length, 0, 'no chain row is invented');
  assert.equal(body.errors.length, 1);
  assert.match(body.errors[0].error, /zcash source unavailable/);
  assert.equal(body.total_usd_estimate, null);
});

test('Monero: format checked, nothing claimed, view key explained', async () => {
  stubFetch();
  const before = fetchLog.length;
  const body = await (await request(`/v1/wallet/${XMR_ADDRESS}`, { headers: baseHeaders })).json();
  const chain = body.chains[0];
  assert.equal(chain.chain, 'monero');
  assert.equal(chain.address_valid, true);
  assert.equal(chain.viewable, false);
  assert.equal(chain.native.balance, null);
  assert.equal(chain.integrated, false);
  assert.equal(chain.history.available, false);
  assert.match(chain.note_en, /viewing key/);
  assert.match(chain.note_en, /never sent to this server or stored/);
  assert.ok(chain.note_ar.includes('مفتاح العرض'));
  assert.equal(fetchLog.filter((c) => !c.url.includes('coingecko') && !c.url.includes('kraken') && !c.url.includes('coinbase')).length, 0, 'no chain call is made for Monero');
});

test('Monero integrated address is flagged, and a bad address is rejected', async () => {
  stubFetch();
  const integrated = '4' + 'A'.repeat(105);
  const body = await (await request(`/v1/wallet/${integrated}`, { headers: baseHeaders })).json();
  assert.equal(body.chains[0].integrated, true);

  const bad = await request('/v1/wallet/4shortaddress', { headers: baseHeaders });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'bad_address');
});

test('chains list advertises Zcash and Monero with their read limits', async () => {
  stubFetch();
  const body = await (await request('/v1/chains', { headers: baseHeaders })).json();
  const zec = body.chains.find((c) => c.id === 'zcash');
  const xmr = body.chains.find((c) => c.id === 'monero');
  assert.ok(zec && xmr);
  assert.equal(zec.symbol, 'ZEC');
  assert.equal(xmr.symbol, 'XMR');
  assert.equal(xmr.approvals, false);
});

/* ------------------------------------------------------- stale pricing */

const PRICE_HOSTS = /coingecko|kraken\.com|coinbase\.com/;

test('every price source failing falls back to the last cached price, marked stale', async () => {
  stubFetch();
  // 1) a normal read fills the price cache
  const first = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum&limit=3`, { headers: baseHeaders })).json();
  assert.equal(first.chains[0].native.usd, 3000);
  assert.equal(first.price_meta.ethereum.stale, false);
  const cachedAt = first.price_meta.ethereum.at;

  // 2) now every source is down, and the cached price is past its fresh window
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (PRICE_HOSTS.test(url)) return new Response('rate limited', { status: 429 });
    return realFetch(input, init);
  };

  const second = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum&limit=4`, {
    headers: baseHeaders,
    env: { PRICE_FRESH_MS: '0' }, // 0 = every cached price counts as stale
  })).json();

  const chain = second.chains[0];
  assert.equal(second.ok, true);
  assert.equal(chain.native.balance, '1.5');
  assert.equal(chain.native.usd, 3000, 'the last known price is used instead of null');
  assert.equal(chain.native.usd_meta.stale, true);
  assert.equal(chain.native.usd_meta.at, cachedAt, 'the timestamp of the price is kept');
  assert.equal(second.prices.ethereum, 2000);
  assert.equal(second.stale_prices, true);
  assert.ok(second.total_usd_estimate >= 3000, 'the total is still usable');
});

test('with no price source and no cache, USD is null and says so', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (PRICE_HOSTS.test(url)) throw new Error('network down');
    return realFetch(input, init);
  };

  const res = await request(`/v1/wallet/${EVM_THIRD}?chains=ethereum`, { headers: baseHeaders });
  const body = await res.json();
  assert.equal(res.status, 200, 'the wallet read still succeeds');
  const chain = body.chains[0];
  assert.equal(chain.native.balance, '1');
  assert.equal(chain.native.usd, null, 'nothing is invented');
  assert.equal(chain.native.usd_meta.stale, true);
  assert.equal(chain.native.usd_meta.at, null);
  assert.equal(chain.native.usd_meta.source, null);
  assert.equal(body.total_usd_estimate, null);
});

test('a price source gets one retry before the next source is tried', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  let coingeckoCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('coingecko')) {
      coingeckoCalls += 1;
      if (coingeckoCalls === 1) return new Response('boom', { status: 500 });
      return jsonResponse({ ethereum: { usd: 2000 } });
    }
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(coingeckoCalls, 2, 'exactly one retry on the same source');
  assert.equal(body.chains[0].native.usd, 3000);
  assert.equal(body.price_meta.ethereum.source, 'coingecko');
  assert.equal(body.price_meta.ethereum.stale, false);
});

test('pricing starts in parallel with the chain reads, not behind them', async () => {
  stubFetch();
  const realFetch = globalThis.fetch;
  const events = [];
  const CHAIN_HOST = /publicnode|drpc|mevblocker|flashbots|blockscout|mcp-keyless/;

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    events.push(url);
    if (url.includes('coingecko')) return jsonResponse({ ethereum: { usd: 2000 } });
    if (CHAIN_HOST.test(url)) await new Promise((resolve) => setTimeout(resolve, 60));
    return realFetch(input, init);
  };

  const body = await (await request(`/v1/wallet/${EVM_ADDRESS}?chains=ethereum`, { headers: baseHeaders })).json();
  assert.equal(body.chains[0].native.usd, 3000);

  const priceIndex = events.findIndex((url) => url.includes('coingecko'));
  const lastChainIndex = events.map((url) => CHAIN_HOST.test(url)).lastIndexOf(true);
  assert.ok(priceIndex >= 0, 'the price source was called');
  assert.ok(lastChainIndex >= 0, 'the chain sources were called');
  assert.ok(
    priceIndex < lastChainIndex,
    'the price request must be issued before the chain reads finish, otherwise a slow chain starves pricing',
  );
});
