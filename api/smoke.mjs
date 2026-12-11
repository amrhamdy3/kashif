/**
 * Live smoke test: runs the real worker against the real public providers.
 * Run: node smoke.mjs
 *
 * Not part of `npm test` (that suite is offline and deterministic). This one
 * proves the parsing matches the providers' live response shapes today.
 */

import worker from './worker.js';

const CASES = [
  { label: 'Ethereum (deep)', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=ethereum&limit=3' },
  { label: 'Base', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=base&limit=3' },
  { label: 'Arbitrum', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=arbitrum&limit=3' },
  { label: 'OP Mainnet', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=optimism&limit=3' },
  { label: 'Polygon', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=polygon&limit=3' },
  { label: 'BNB Chain', path: '/v1/wallet/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045?chains=bnb&limit=3' },
  { label: 'Bitcoin', path: '/v1/wallet/1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?limit=3' },
  { label: 'Solana', path: '/v1/wallet/9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM?limit=3' },
  { label: 'Tron', path: '/v1/wallet/TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7?limit=3' },
  { label: 'pre-send lookalike check', path: '/v1/check?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96046&compare=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045&chain=ethereum' },
];

let failures = 0;

for (const testCase of CASES) {
  const started = Date.now();
  try {
    const res = await worker.fetch(new Request(`https://smoke.local${testCase.path}`), {});
    const body = await res.json();
    const ms = Date.now() - started;
    if (!body.ok) {
      failures += 1;
      console.log(`FAIL ${testCase.label} -> ${res.status} ${JSON.stringify(body.error)}`);
      continue;
    }

    if (testCase.path.startsWith('/v1/check')) {
      console.log(`OK   ${testCase.label} ${ms}ms risk=${body.risk} reasons=${body.reasons.map((r) => r.code).join(',')}`);
      continue;
    }

    const lines = body.chains.map((chain) => {
      const tokens = chain.tokens?.length ? ` tokens=${chain.tokens.length} (${chain.tokens.slice(0, 3).map((t) => `${t.balance} ${t.symbol}${t.suspicious ? '!' : ''}`).join(',')})` : '';
      const approvals = chain.approvals?.available ? ` approvals=${chain.approvals.count}/${chain.approvals.unlimited}u` : ' approvals=off';
      const hist = chain.history ? ` history=${chain.history.available ? chain.history.items.length : 'off'}` : '';
      return `${chain.chain}=${chain.native.balance} ${chain.native.symbol} ($${chain.native.usd ?? '?'})${tokens}${approvals} fees=${chain.fees?.recent_native ?? '?'}${hist}`;
    });
    const alerts = body.alerts?.length ? `\n     alerts=${body.alerts.map((a) => `${a.level}:${a.kind}`).join(',')}` : '';
    const errors = body.errors?.length ? `\n     errors=${JSON.stringify(body.errors)}` : '';
    console.log(`OK   ${testCase.label} ${ms}ms total_usd=${body.total_usd_estimate ?? '?'}\n     ${lines.join('\n     ')}${alerts}${errors}`);
    if (body.errors?.length) failures += 1;
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${testCase.label} -> ${err.message}`);
  }
}

console.log(failures ? `\n${failures} failing case(s)` : '\nall live cases passed');
process.exitCode = failures ? 1 : 0;
