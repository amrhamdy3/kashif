/* كاشف / Kashif — read-only wallet inspector and watchtower. No keys, ever. */

const API_BASE = (window.WALLET_API_BASE || '').replace(/\/+$/, '');

const L = (ar, en) => (state.lang === 'ar' ? ar : en);
const $ = (id) => document.getElementById(id);

const state = {
  lang: new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : (localStorage.getItem('kashif.lang') || 'ar'),
  chains: [],
  selected: new Set(),
  busy: false,
  last: null,
  tab: 'wallet',
};

const EXPLORERS = {
  ethereum: (h) => `https://etherscan.io/tx/${h}`,
  base: (h) => `https://basescan.org/tx/${h}`,
  arbitrum: (h) => `https://arbiscan.io/tx/${h}`,
  optimism: (h) => `https://optimistic.etherscan.io/tx/${h}`,
  polygon: (h) => `https://polygonscan.com/tx/${h}`,
  bnb: (h) => `https://bscscan.com/tx/${h}`,
  bitcoin: (h) => `https://mempool.space/tx/${h}`,
  solana: (h) => `https://solscan.io/tx/${h}`,
  tron: (h) => `https://tronscan.org/#/transaction/${h}`,
  zcash: (h) => `https://blockchair.com/zcash/transaction/${h}`,
};

const CHAIN_IDS = {
  ethereum: 1, base: 8453, arbitrum: 42161, optimism: 10, polygon: 137, bnb: 56,
};

const DEFAULT_CHAINS = [
  { id: 'ethereum', name: 'Ethereum', symbol: 'ETH' },
  { id: 'base', name: 'Base', symbol: 'ETH' },
  { id: 'arbitrum', name: 'Arbitrum One', symbol: 'ETH' },
  { id: 'optimism', name: 'OP Mainnet', symbol: 'ETH' },
  { id: 'polygon', name: 'Polygon', symbol: 'POL' },
  { id: 'bnb', name: 'BNB Chain', symbol: 'BNB' },
  { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' },
  { id: 'solana', name: 'Solana', symbol: 'SOL' },
  { id: 'tron', name: 'Tron', symbol: 'TRX' },
  { id: 'zcash', name: 'Zcash', symbol: 'ZEC' },
  { id: 'monero', name: 'Monero', symbol: 'XMR' },
];

const store = {
  get(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  return Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
}

function short(value, head = 8, tail = 6) {
  const text = String(value || '');
  return text.length > head + tail + 1 ? `${text.slice(0, head)}…${text.slice(-tail)}` : text;
}

function icon(name, extra) {
  return `<svg aria-hidden="true"${extra ? ` class="${extra}"` : ''}><use href="#i-${name}"></use></svg>`;
}
function currentTheme() {
  const saved = store.get('kashif.theme', null);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const button = $('theme-toggle');
  if (!button) return;
  button.setAttribute('aria-label', theme === 'dark' ? L('الوضع النهاري', 'Switch to light') : L('الوضع الليلي', 'Switch to dark'));
  const use = button.querySelector('use');
  if (use) use.setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
}
function renderHome() {
  const box = $('view-home');
  if (!box) return;
  const ar = state.lang === 'ar';
  box.innerHTML = `
    <div class="hero">
      <div class="hero-copy">
        <p class="eyebrow">${ar ? 'كاشف · قراءة فقط' : 'Kashif · read-only'}</p>
        <h1 class="hero-title" id="home-title">${ar ? 'المحفظة بتخفي. كاشف بيوريك.' : 'Wallets hide. Kashif shows.'}</h1>
        <p class="hero-lede">${ar
          ? 'رصيد حقيقي مفصول عن التوكنات المزيفة، تصاريح صرف بتسحب من غير ما تعرف، ورسوم مخفية في كل عملية. كاشف يقرأ العنوان العام ويقولك الحقيقة كاملة، وما بيطلبش ولا بيلمس أي مفتاح.'
          : 'Your real balance, separated from fake tokens. Approvals that can drain you, and the fees hidden in every transaction. Kashif reads a public address and tells you the whole truth, and never asks for a key.'}</p>
        <div class="hero-cta">
          <button class="btn btn-primary" type="button" data-go="wallet">${ar ? 'افحص عنوان' : 'Inspect an address'}${icon('out')}</button>
          <button class="btn btn-ghost" type="button" data-go="watch">${ar ? 'راقب عنوان' : 'Watch an address'}${icon('radar')}</button>
        </div>
      </div>
      <form class="hero-form" id="hero-form" autocomplete="off">
        <div class="field">
          <label for="hero-address">${ar ? 'عنوان المحفظة' : 'Wallet address'}</label>
          <div class="row">
            <input id="hero-address" type="text" spellcheck="false" autocapitalize="off" placeholder="0x… / bc1… / T…" />
            <button class="btn btn-primary" type="submit">${ar ? 'افحص' : 'Check'}</button>
          </div>
        </div>
        <p class="hint">${ar ? 'عنوان عام بس. مفيش حساب، مفيش إيميل، مفيش مفتاح خاص.' : 'A public address only. No account, no email, no private key.'}</p>
      </form>
    </div>

    <div class="rule-line">${icon('lock')}<span>${ar
      ? 'كاشف ما بتوقّعش معاملات، وما بتتصلش بمحفظتك، وما فيهاش خانة للمفتاح الخاص أو عبارة الاسترداد. اللي بيطلب منك عبارة الاسترداد بياخد فلوسك.'
      : 'Kashif never signs a transaction, never connects to your wallet, and has no field for a private key or seed phrase. Whoever asks for your seed phrase is taking your money.'}</span></div>

    <div class="features">
      <article class="feature">
        <span class="glyph">${icon('wallet')}</span>
        <div><h3>${ar ? 'الرصيد الحقيقي' : 'The real balance'}</h3><p>${ar
          ? 'التوكنات المزيفة والمجهولة بتتشال من الإجمالي. أي عقد بيسّمّي نفسه USDC ومالوش سعر بيساوي صفر.'
          : 'Fake and unknown tokens are kept out of the total. A contract calling itself USDC with no price counts as zero.'}</p></div>
      </article>
      <article class="feature is-signal">
        <span class="glyph">${icon('alert')}</span>
        <div><h3>${ar ? 'تصاريح الصرف' : 'Token approvals'}</h3><p>${ar
          ? 'كل تصريح ساري على العنوان، وإذا كان غير محدود بيظهر لوحده مع لينك إلغاء — بعد ما يتأكد على الشبكة.'
          : 'Every live approval on the address. An unlimited one is called out on its own with a revoke link, after it is confirmed on-chain.'}</p></div>
      </article>
      <article class="feature">
        <span class="glyph">${icon('radar')}</span>
        <div><h3>${ar ? 'برج المراقبة' : 'Watchtower'}</h3><p>${ar
          ? 'سجّل عنوان، والسيرفر يفحصه كل ربع ساعة ويبعتلك أي تغيير: رصيد، توكن جديد، تصريح جديد أو ملغي.'
          : 'Register an address and the server re-checks it every 15 minutes, recording any change: balance, a new token, a new or revoked approval.'}</p></div>
      </article>
      <article class="feature">
        <span class="glyph">${icon('shield')}</span>
        <div><h3>${ar ? 'قبل ما تبعت' : 'Before you send'}</h3><p>${ar
          ? 'يقارن العنوان اللي هتبعت عليه بالعناوين اللي تعرفها، ويكشف العنوان الشبيه قبل ما الفلوس تروح.'
          : 'It compares the address you are sending to with the ones you know, and catches a lookalike before the money leaves.'}</p></div>
      </article>
      <article class="feature">
        <span class="glyph">${icon('fee')}</span>
        <div><h3>${ar ? 'الرسوم، مش تقدير' : 'Fees, not a guess'}</h3><p>${ar
          ? 'رسوم كل عملية على حدة، وإجمالي آخر عشر عمليات بالعملة الأصلية وبالدولار.'
          : 'The fee on every single transaction, plus the total for the last ten in native units and in dollars.'}</p></div>
      </article>
      <article class="feature">
        <span class="glyph">${icon('eye')}</span>
        <div><h3>${ar ? 'عملات الخصوصية بصراحة' : 'Privacy coins, honestly'}</h3><p>${ar
          ? 'Zcash الشفاف بيتقرا كامل. مونيرو بيقولك بصراحة إن الرصيد مش علني، وما بيحطش صفر مكان رقم مش معروف.'
          : 'Transparent Zcash reads in full. Monero says plainly that the balance is not public, and never puts a zero where a number is unknown.'}</p></div>
      </article>
    </div>

    <div class="section-head">
      <h2>${ar ? 'إزاي بيشتغل' : 'How it works'}</h2>
      <p>${ar ? 'تلات خطوات، من غير تسجيل ولا كلمة سر.' : 'Three steps, no sign-up and no password.'}</p>
    </div>
    <div class="steps">
      <div class="step"><div><h3>${ar ? 'الصق عنوان عام' : 'Paste a public address'}</h3><p>${ar
        ? 'أي عنوان من إيثيريوم أو بيتكوين أو سولانا أو ترون أو Zcash أو مونيرو.'
        : 'Any address on Ethereum, Bitcoin, Solana, Tron, Zcash or Monero.'}</p></div></div>
      <div class="step"><div><h3>${ar ? 'كاشف يقرأ من الشبكات' : 'Kashif reads the chains'}</h3><p>${ar
        ? 'قراءة مباشرة من مصادر عامة، مع بدائل لو المصدر الأول وقع. مفيش حساب، ومفيش بيانات بتتخزن عنك.'
        : 'Direct reads from public sources, with fallbacks if the first one fails. No account, and nothing stored about you.'}</p></div></div>
      <div class="step"><div><h3>${ar ? 'اقرا وسجّل مراقبة' : 'Read it, then watch it'}</h3><p>${ar
        ? 'النتيجة بتظهر على طول، ولو حبيت تسجّل مراقبة، كودها بيفضل في المتصفح ده بس.'
        : 'The result shows straight away. If you register a watch, its code stays in this browser only.'}</p></div></div>
    </div>
  `;

  box.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => {
      showTab(button.dataset.go);
      const field = button.dataset.go === 'wallet' ? $('address') : button.dataset.go === 'watch' ? $('watch-address') : null;
      if (field) field.focus();
    });
  });

  const form = $('hero-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = $('hero-address').value.trim();
      $('address').value = value;
      showTab('wallet');
      inspect(value);
    });
  }
}
function skeleton(count = 2) {
  return `<div class="skeleton">${Array.from({ length: count }).map(() => `
    <div class="sk-card">
      <div class="sk-line w-40"></div>
      <div class="sk-line w-80"></div>
      <div class="sk-line w-60"></div>
    </div>`).join('')}</div>`;
}
function emptyState(glyph, title, body, action) {
  return `<div class="empty-state">
    <span class="glyph">${icon(glyph)}</span>
    <h3>${esc(title)}</h3>
    <p>${esc(body)}</p>
    ${action || ''}
  </div>`;
}

/* --------------------------------------------------------------- language */

function applyLang() {
  const ar = state.lang === 'ar';
  document.documentElement.lang = ar ? 'ar' : 'en';
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  document.title = ar ? 'كاشف — محفظة قراءة فقط' : 'Kashif — read-only wallet';
  $('app-title').textContent = ar ? 'كاشف' : 'Kashif';
  $('app-tag').textContent = L('قراءة فقط · بدون مفاتيح', 'read-only · no keys');
  $('lang-label').textContent = ar ? 'EN' : 'ع';
  $('lang-toggle').setAttribute('aria-label', ar ? 'English' : 'العربية');
  $('install-label').textContent = L('تثبيت', 'Install');
  $('skip-link').textContent = L('تخطَّ إلى المحتوى', 'Skip to content');

  $('wallet-title').textContent = L('افحص عنوان', 'Inspect an address');
  $('wallet-lede').textContent = L(
    'الصق عنوان عام، وكاشف يجيب الرصيد الحقيقي من كل الشبكات، ويفصل التوكنات المزيفة، ويفحص تصاريح الصرف والرسوم.',
    'Paste a public address. Kashif reads the real balance across every chain, separates fake tokens, and checks approvals and fees.');
  $('address-label').textContent = L('عنوان المحفظة', 'Wallet address');
  $('address').placeholder = L('0x… أو bc1… أو T… أو عنوان سولانا', '0x… or bc1… or T… or a Solana address');
  $('check-btn-label').textContent = L('افحص', 'Check');
  $('hint').textContent = L('الصق عنوان عام فقط. كاشف ما بيطلبش ولا بيقبل مفاتيح خاصة أو عبارات استرداد.',
    'Paste a public address only. Kashif never asks for, or accepts, a private key or seed phrase.');
  $('summary-label').textContent = L('إجمالي تقديري', 'Estimated total');
  $('notice-title').textContent = L('قاعدة ثابتة', 'Hard rule');
  $('notice-body').textContent = L(
    'كاشف للقراءة فقط: ما فيهاش أي كود بيوقّع معاملة، ولا اتصال بمحفظة، ولا خانة للمفتاح الخاص أو عبارة الاسترداد. أي حد يطلب منك عبارة الاسترداد فهو محتال.',
    'Kashif is read-only: no transaction signing, no wallet connection, and no field for a private key or seed phrase. Anyone who asks for your seed phrase is a thief.');
  $('footer-read').textContent = L('قراءة فقط', 'read-only');

  $('watch-title').textContent = L('المراقبة — برج المراقبة', 'Watchtower');
  $('watch-hint').textContent = L(
    'سجّل عنوان عام، وكاشف يفحصه كل ربع ساعة على السيرفر ويسجّل أي تغيير: رصيد اتحرك، توكن مزيف ظهر، تصريح صرف جديد. من غير حساب ولا إيميل — المفتاح الوحيد هو كود المراقبة المحفوظ في المتصفح ده.',
    'Register a public address and Kashif re-checks it every 15 minutes on the server, recording every change: balance moved, fake token appeared, new approval. No account, no email: the watch code saved in this browser is the only key.');
  $('watch-address-label').textContent = L('عنوان تراقبه', 'Address to watch');
  $('watch-address').placeholder = L('العنوان اللي عايز تراقبه', 'Address to watch');
  $('watch-add-label').textContent = L('راقب', 'Watch');

  $('check-title').textContent = L('قبل ما تبعت', 'Before you send');
  $('check-hint').textContent = L(
    'الصق العنوان اللي هتبعت عليه، وكاشف يقارنه بالعناوين المحفوظة عندك ويكشف حيلة العنوان الشبيه قبل ما تبعت.',
    'Paste the address you are about to send to. Kashif compares it with your saved addresses and catches the lookalike trick before you send.');
  $('check-address-label').textContent = L('العنوان اللي هتبعت عليه', 'Address you are about to send to');
  $('check-address').placeholder = L('العنوان اللي هتبعت عليه', 'Address you are about to send to');
  $('check-run-label').textContent = L('افحص العنوان', 'Check address');
  $('contacts-label').textContent = L('عناوينك المحفوظة (بتتقارن بيها):', 'Your saved addresses (used for comparison):');
  $('contact-input').placeholder = L('أضف عنوان تعرفه', 'Add an address you trust');

  document.querySelectorAll('.tab').forEach((tab) => {
    const key = tab.dataset.tab;
    const labels = {
      home: L('عن كاشف', 'About'),
      wallet: L('المحفظة', 'Wallet'),
      watch: L('المراقبة', 'Watchtower'),
      check: L('قبل الإرسال', 'Pre-send'),
      price: L('السعر', 'Pricing'),
    };
    const span = tab.querySelector('[data-label]');
    if (span) span.textContent = labels[key];
    else tab.textContent = labels[key];
  });

  localStorage.setItem('kashif.lang', state.lang);
  if (window.KashifPush) KashifPush.setLang();
  applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
  renderHome();
  renderPricing();
  renderWatches();
  renderContacts();
  if (state.last) render(state.last);
}

/* ------------------------------------------------------------------- tabs */

function showTab(name) {
  state.tab = name;
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('hidden', view.id !== `view-${name}`));
  document.querySelectorAll('.tab').forEach((tab) => {
    const on = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
  });
  if (name === 'home') renderHome();
  if (name === 'watch') refreshWatches();
  window.scrollTo(0, 0);
}

/* ------------------------------------------------------------------ chips */

function chainKind(id) {
  if (['bitcoin', 'solana', 'tron', 'zcash', 'monero'].includes(id)) return id;
  return 'evm';
}

function detectFamily(address) {
  const value = String(address || '').trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(value)) return 'evm';
  if (/^(bc1[a-zA-HJ-NP-Z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(value)) return 'bitcoin';
  if (/^(t[13][1-9A-HJ-NP-Za-km-z]{33}|z[s|t]?[1-9A-HJ-NP-Za-km-z]{50,100})$/.test(value)) return 'zcash';
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value)) return 'tron';
  if (/^([48][1-9A-HJ-NP-Za-km-z]{94}|4[1-9A-HJ-NP-Za-km-z]{105})$/.test(value)) return 'monero';
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return 'solana';
  return null;
}

function renderChips() {
  const box = $('chains');
  box.innerHTML = '';
  for (const chain of state.chains) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = chain.name;
    btn.setAttribute('aria-pressed', state.selected.has(chain.id) ? 'true' : 'false');
    btn.addEventListener('click', () => {
      if (state.selected.has(chain.id)) state.selected.delete(chain.id);
      else state.selected.add(chain.id);
      renderChips();
    });
    box.appendChild(btn);
  }
}

async function loadChains() {
  if (!API_BASE) { state.chains = [...DEFAULT_CHAINS]; renderChips(); return; }
  try {
    const res = await fetch(`${API_BASE}/v1/chains`);
    const body = await res.json();
    state.chains = Array.isArray(body.chains) && body.chains.length
      ? body.chains.map((c) => ({ id: c.id, name: c.name, symbol: c.symbol }))
      : [...DEFAULT_CHAINS];
  } catch {
    state.chains = [...DEFAULT_CHAINS];
  }
  renderChips();
}

/* ----------------------------------------------------------------- status */

function setStatus(message, kind = '') {
  const el = $('status');
  if (!message) { el.className = 'status hidden'; el.textContent = ''; return; }
  el.className = `status ${kind}`;
  el.textContent = message;
}

/* ---------------------------------------------------------------- wallet */

function txRow(chainId, tx) {
  const link = EXPLORERS[chainId] ? EXPLORERS[chainId](tx.hash) : null;
  const when = tx.at ? new Date(tx.at).toLocaleString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const dir = tx.direction || (tx.error ? 'out' : tx.direction === null ? 'unknown' : 'in');
  const amount = tx.delta !== null && tx.delta !== undefined ? `${tx.delta} ${tx.native || ''}`
    : tx.value !== undefined && tx.value !== null ? `${tx.value} ${tx.native || ''}`
    : tx.note ? '' : '';
  const glyph = dir === 'out' ? 'out' : dir === 'in' ? 'in' : 'info';
  const body = `<span class="mono">${esc(short(tx.hash, 10, 6))}</span>
    <div class="meta">${esc(when)}${tx.fee ? ` · ${L('رسوم', 'fee')} ${esc(tx.fee)}` : ''}${tx.status && tx.status !== 'ok' && tx.status !== 'SUCCESS' ? ` · ${esc(tx.status)}` : ''}</div>`;
  return `<div class="tx">
    <span class="dir ${dir}">${icon(glyph)}</span>
    <span>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${body}</a>` : body}</span>
    <span class="amount">${esc(amount)}</span>
  </div>`;
}

function tokenPill(token) {
  const usd = money(token.usd);
  const cls = token.suspicious ? 'token bad' : token.verified ? 'token good' : 'token dim';
  const title = (token.reasons || []).join(' · ');
  return `<span class="${cls}" title="${esc(title)}">
    <b>${esc(token.symbol || short(token.address, 6, 4))}</b> ${esc(token.balance)}${usd ? ` · ${esc(usd)}` : ''}
    ${token.suspicious ? `<span class="flag">${icon('alert')}</span>` : ''}
  </span>`;
}

function approvalsBlock(chain) {
  const approvals = chain.approvals;
  if (!approvals) return '';
  if (!approvals.available) {
    return `<p class="empty">${L('فحص التصاريح مش متاح دلوقتي على الشبكة دي.', 'Approval scan is not available on this chain right now.')}${approvals.note ? ` <span class="muted">(${esc(approvals.note)})</span>` : ''}</p>`;
  }
  if (!approvals.items.length) {
    return approvals.incomplete
      ? `<p class="warn-line">${L('فحص التصاريح رجع فاضي من المصدر المجاني — اعتبره "مش متأكد" مش "آمن". جرّب تاني بعد شوية.', 'The approval scan came back empty from the free source. Treat that as "not checked", not "safe". Try again in a little while.')}</p>`
      : `<p class="empty">${L('مفيش تصاريح صرف سارية. تمام.', 'No live token approvals. Good.')}</p>`;
  }
  const revoke = CHAIN_IDS[chain.chain]
    ? `https://revoke.cash/address/${encodeURIComponent(chain.address || '')}?chainId=${CHAIN_IDS[chain.chain]}`
    : null;
  const rows = approvals.items.slice(0, 8).map((item) => `<div class="tx approval ${item.unlimited ? 'danger' : ''}">
      <span class="dir ${item.unlimited ? 'out' : 'in'}">${icon(item.unlimited ? 'alert' : 'check')}</span>
      <span><span class="mono">${esc(short(item.spender, 8, 6))}</span>
        <div class="meta">${L('توكن', 'token')} <span class="mono">${esc(short(item.token, 8, 6))}</span>${item.last_seen ? ` · ${esc(new Date(item.last_seen).toLocaleDateString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'))}` : ''}</div></span>
      <span class="amount">${item.unlimited ? L('غير محدود', 'unlimited') : esc(item.allowance)}</span>
    </div>`).join('');
  return `<div class="tx-list">${rows}</div>
    ${approvals.unlimited ? `<p class="warn-line">${L(`${approvals.unlimited} تصريح غير محدود: العقد ده يقدر يسحب التوكن كله في أي وقت.`, `${approvals.unlimited} unlimited approval(s): that contract can move the whole token balance at any time.`)}</p>` : ''}
    ${revoke ? `<a class="revoke-link" href="${esc(revoke)}" target="_blank" rel="noopener">${L('الغي التصاريح من revoke.cash', 'Revoke them on revoke.cash')}${icon('external')}</a>
      <p class="muted">${L('كاشف ما بيوقّعش ولا بيبعت أي معاملة. الإلغاء بيحصل من محفظتك أنت.', 'Kashif never signs or sends anything. The revoke happens in your own wallet.')}</p>` : ''}`;
}

function chainCard(chain, address) {
  const native = chain.native || {};
  const usd = money(native.usd);
  const readable = native.balance !== null && native.balance !== undefined;
  const trusted = (chain.tokens || []).filter((t) => t.verified);
  const unknown = (chain.tokens || []).filter((t) => t.unverified);
  const fake = (chain.tokens || []).filter((t) => t.suspicious);
  const history = chain.history || { items: [] };
  const flagged = fake.length > 0;

  return `<article class="card">
    <div class="card-head">
      <div class="card-title"><span class="dot ${flagged ? 'warn' : 'ok'}"></span><span>${esc(chain.name)}</span></div>
      <div class="balance">${readable ? esc(native.balance) : L('مش متاح', 'not readable')} <small>${esc(native.symbol)}${usd ? ` · ${esc(usd)}` : ''}</small>
        ${usd && native.usd_meta && native.usd_meta.stale && native.usd_meta.at ? `<span class="stale">${L('سعر قديم', 'stale price')} · ${esc(new Date(native.usd_meta.at).toLocaleString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }))}</span>` : ''}
      </div>
    </div>
    <div class="card-body">
      ${!readable && (chain.note_ar || chain.note_en) ? `<div class="explain">
          <p>${esc(state.lang === 'ar' ? chain.note_ar : chain.note_en)}</p>
          ${chain.shielded ? `<p class="muted">${L('العنوان صالح، لكن الرصيد مش علني. كاشف مش بيحط صفر مكان رقم مش معروف.', 'The address is valid, but the balance is not public. Kashif never puts a zero where a number is unknown.')}</p>` : ''}
        </div>` : ''}
      ${chain.chain === 'monero' ? `<div class="viewkey">
          <p class="muted">${L('مفتاح العرض (view key) — اختياري، مقروء فقط:', 'View key — optional, read-only:')}</p>
          <div class="row">
            <input id="viewkey-input" type="text" spellcheck="false" autocapitalize="off" placeholder="${L('64 حرف hex', '64 hex characters')}" />
            <button class="btn btn-ghost" type="button" id="viewkey-check">${L('اتحقق', 'Check')}</button>
          </div>
          <p class="muted" id="viewkey-status">${L('المفتاح بيفضل في المتصفح: مش بيتبعت للسيرفر ولا بيتخزن. كاشف ما بيطلبش مفتاح صرف ولا عبارة استرداد أبدًا.', 'The key stays in this browser: it is never sent to the server and never stored. Kashif never asks for a spend key or a seed phrase.')}</p>
        </div>` : ''}
      ${trusted.length ? `<div class="tokens">${trusted.map(tokenPill).join('')}</div>` : ''}
      ${fake.length ? `<div class="fake-block">
          <p class="warn-line">${L(`${fake.length} توكن مشبوه — مش جزء من رصيدك الحقيقي:`, `${fake.length} suspicious token(s), not part of your real balance:`)}</p>
          <div class="tokens">${fake.slice(0, 12).map(tokenPill).join('')}</div>
          ${fake.length > 12 ? `<details><summary class="muted">${L(`و${fake.length - 12} كمان`, `and ${fake.length - 12} more`)}</summary><div class="tokens">${fake.slice(12).map(tokenPill).join('')}</div></details>` : ''}
          <p class="muted">${L('سيبها زي ما هي. متبيعش ومتبدلش ومتضغطش على أي لينك في اسمها.', 'Leave them alone: do not sell, swap, or click links in their names.')}</p>
        </div>` : ''}
      ${unknown.length ? `<details class="unknown-block">
          <summary>${L(`${unknown.length} توكن غير معروف وغير مسعّر`, `${unknown.length} unknown, unpriced token(s)`)}</summary>
          <div class="tokens">${unknown.map(tokenPill).join('')}</div>
          <p class="muted">${L('دي غالباً إسقاطات جوية. مش محسوبة في الإجمالي، وأغلبها مش بتتسوّق أصلًا.', 'Usually airdrop spam. Not counted in the total, and most cannot be sold at all.')}</p>
        </details>` : ''}
      ${chain.token_discovery && chain.token_discovery !== 'transfer-history' ? `<p class="muted">${L('قائمة التوكنات الكاملة مش متاحة دلوقتي، فالمعروض العملات المعروفة بس.', 'Full token discovery is unavailable right now, so only known tokens are shown.')}</p>` : ''}
      ${chain.fees && chain.fees.tx_count && chain.fees.recent_native !== null && chain.fees.recent_native !== undefined ? `<p class="muted">${L('رسوم آخر', 'Fees on the last')} ${chain.fees.tx_count} ${L('عملية:', 'transactions:')} <b>${esc(chain.fees.recent_native)} ${esc(native.symbol)}</b>${chain.fees.recent_usd ? ` (${esc(money(chain.fees.recent_usd))})` : ''}</p>` : ''}
      ${chain.nonce ? `<p class="muted">${L('عدد المعاملات الصادرة:', 'Outgoing transactions:')} ${chain.nonce}</p>` : ''}
      ${typeof chain.trc20_contracts === 'number' && chain.trc20_contracts > 0 ? `<p class="muted">${L('عقود TRC20:', 'TRC20 contracts:')} ${chain.trc20_contracts}</p>` : ''}
      ${chain.kind === 'evm' ? approvalsBlock({ ...chain, address }) : ''}
      <div class="tx-list">
        ${history.items && history.items.length
          ? history.items.map((tx) => txRow(chain.chain, tx)).join('')
          : `<p class="empty">${esc(history.available ? L('مفيش عمليات حديثة ظاهرة.', 'No recent activity shown.') : L('سجل العمليات مش متاح على الشبكة دي في النسخة الحالية.', 'Transaction history is not available on this chain yet.'))}</p>`}
      </div>
    </div>
  </article>`;
}

function render(body) {
  state.last = body;
  const total = money(body.total_usd_estimate);
  const readableChains = body.chains.filter((c) => c.native && c.native.balance !== null && c.native.balance !== undefined);
  $('summary-value').textContent = total
    || (readableChains.length ? L('مفيش تسعير متاح دلوقتي', 'No pricing available right now') : L('مفيش أرقام مقروءة للعنوان ده', 'No readable numbers for this address'));
  const notes = [];
  if (body.unpriced_token_count) {
    notes.push(L(`${body.unpriced_token_count} توكن غير مسعّر مش محسوب في الإجمالي.`, `${body.unpriced_token_count} unpriced token(s) are left out of the total.`));
  }
  if (body.stale_prices) {
    const stamp = (body.price_meta && Object.values(body.price_meta).find((m) => m && m.stale && m.at) || {}).at;
    notes.push(stamp
      ? L(`الأسعار من آخر قراءة ناجحة (${new Date(stamp).toLocaleString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })})، مش لحطية.`, `Prices are from the last successful read (${new Date(stamp).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}), not live.`)
      : L('الأسعار مش متاحة دلوقتي، والأرصدة معروضة بدون تقييم.', 'Pricing is unavailable right now; balances are shown without a value.'));
  }
  $('summary-note').textContent = notes.join(' ');
  $('summary-address').textContent = body.address;
  $('summary-time').textContent = `${L('آخر فحص', 'checked')} ${new Date(body.checked_at).toLocaleTimeString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}`;
  $('summary').classList.remove('hidden');

  const banner = $('alert-banner');
  const alerts = body.alerts || [];
  const serious = alerts.filter((a) => a.level === 'high' || a.level === 'warning');
  if (serious.length) {
    banner.className = 'banner';
    banner.innerHTML = serious.map((a) => `<div class="banner-row ${a.level}">
        <span class="banner-dot"></span>
        <span>${esc(state.lang === 'ar' ? (a.message_ar || a.message) : (a.message_en || a.message))}</span>
      </div>`).join('');
  } else {
    banner.className = 'hidden';
    banner.innerHTML = '';
  }

  const cards = body.chains.map((chain) => chainCard(chain, body.address));
  for (const error of body.errors || []) {
    cards.push(`<article class="card"><div class="card-head"><div class="card-title"><span class="dot warn"></span><span>${esc(error.chain)}</span></div></div>
      <div class="card-body"><p class="warn-line">${L('الشبكة دي مش راجعة', 'This chain did not answer')}: ${esc(error.error)}</p></div></article>`);
  }
  $('results').innerHTML = cards.join('');
  wireViewKey();
  if (body.errors && body.errors.length) setStatus(L('بعض الشبكات مردتش', 'Some chains did not answer'), 'error');
  else setStatus('');
}

async function inspect(address) {
  if (state.busy) return;
  const value = String(address || '').trim();
  const family = detectFamily(value);
  if (!family) { setStatus(L('العنوان مش صحيح. اتأكد إنه عنوان محفظة عام كامل.', 'That address is not valid. Use a full public wallet address.'), 'error'); return; }
  if (!API_BASE) { setStatus(L('لسه محتاج تحدد رابط الـ API في config.js بعد النشر.', 'Set the API URL in config.js after you deploy the worker.'), 'error'); return; }

  const known = state.chains.length ? state.chains : DEFAULT_CHAINS;
  let chains = [...state.selected].filter((id) => chainKind(id) === family);
  if (!chains.length) chains = known.filter((c) => chainKind(c.id) === family).map((c) => c.id);
  if (!chains.length) { setStatus(L('العنوان مش صحيح.', 'That address is not valid.'), 'error'); return; }

  state.busy = true;
  $('check-btn').disabled = true;
  setStatus(L('بجيب البيانات من الشبكات…', 'Reading the chains…'), 'loading');
  $('results').innerHTML = '';
  $('summary').classList.add('hidden');
  $('alert-banner').className = 'hidden';

  try {
    const url = `${API_BASE}/v1/wallet/${encodeURIComponent(value)}?chains=${chains.join(',')}&limit=10`;
    const res = await fetch(url);
    const body = await res.json();
    if (!res.ok || !body.ok) { setStatus(`${L('حصلت مشكلة', 'Request failed')}: ${body?.error?.message || res.status}`, 'error'); return; }
    render(body);
    store.set('kashif.last', value);
    const params = new URLSearchParams(location.search);
    params.set('address', value);
    params.set('chains', chains.join(','));
    history.replaceState(null, '', `?${params.toString()}`);
  } catch (err) {
    setStatus(`${L('حصلت مشكلة', 'Request failed')}: ${err.message}`, 'error');
  } finally {
    state.busy = false;
    $('check-btn').disabled = false;
  }
}

/**
 * Monero view key: validated in the browser, never transmitted. It is read-only
 * by definition (it cannot spend), and this version has no public source that can
 * turn it into a balance, so the panel says exactly that.
 */
function wireViewKey() {
  const button = document.getElementById('viewkey-check');
  const input = document.getElementById('viewkey-input');
  const status = document.getElementById('viewkey-status');
  if (!button || !input || !status) return;
  button.addEventListener('click', () => {
    const value = input.value.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(value)) {
      status.textContent = L('مفتاح العرض لازم يكون 64 حرف hex. أي حاجة تانية مش مفتاح عرض.', 'A view key is 64 hex characters. Anything else is not a view key.');
      return;
    }
    status.textContent = L(
      'المفتاح شكله صح، ومقروء فقط (مش بيقدر يصرف). فاضل حاجة واحدة: مفيش مصدر بيانات عام مجاني بيحسب الرصيد من مفتاح العرض، فكاشف مش هيعرض أرقام دلوقتي. المفتاح فضل في المتصفح ومتشالش ولا اتبعت.',
      'The key looks valid and it is read-only (it cannot spend). One thing is missing: no free public data source computes a balance from a view key, so Kashif will not show numbers yet. The key stayed in this browser and was never sent or stored.');
    input.value = '';
  });
}

/* ----------------------------------------------------------------- watch */

function watchStore() { return store.get('kashif.watches', []); }
function saveWatches(list) { store.set('kashif.watches', list); renderWatches(); }

async function addWatch() {
  const address = $('watch-address').value.trim();
  const status = $('watch-status');
  if (!detectFamily(address)) { status.textContent = L('العنوان مش صحيح.', 'That address is not valid.'); return; }
  if (!API_BASE) { status.textContent = L('لسه محتاج رابط الـ API في config.js.', 'Set the API URL in config.js first.'); return; }
  status.textContent = L('بسجّل المراقبة…', 'Registering the watch…');
  try {
    const res = await fetch(`${API_BASE}/v1/watch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address }),
    });
    const body = await res.json();
    if (!res.ok || !body.ok) { status.textContent = `${L('مش نافع', 'Failed')}: ${body?.error?.message || res.status}`; return; }
    const list = watchStore();
    list.unshift({ id: body.watch.id, token: body.watch.token, address: body.watch.address, created_at: body.watch.created_at });
    saveWatches(list);
    if (window.KashifPush) KashifPush.sync();
    $('watch-address').value = '';
    status.textContent = L('تمام، المراقبة شغالة. الفحص كل ربع ساعة.', 'Registered. It is checked every 15 minutes.');
    refreshWatches();
  } catch (err) {
    status.textContent = `${L('مش نافع', 'Failed')}: ${err.message}`;
  }
}

async function removeWatch(id) {
  const list = watchStore();
  const entry = list.find((w) => w.id === id);
  if (!entry) return;
  if (API_BASE) {
    await fetch(`${API_BASE}/v1/watch/${id}?token=${encodeURIComponent(entry.token)}`, { method: 'DELETE' }).catch(() => {});
  }
  saveWatches(list.filter((w) => w.id !== id));
  if (window.KashifPush) KashifPush.forget(id);
}

async function refreshWatches() {
  const list = watchStore();
  if (!list.length || !API_BASE) { renderWatches(); return; }
  for (const entry of list) {
    try {
      const res = await fetch(`${API_BASE}/v1/watch/${entry.id}?token=${encodeURIComponent(entry.token)}`);
      if (res.status === 404) { entry.missing = true; continue; }
      const body = await res.json();
      if (body.ok) entry.data = body.watch;
      entry.missing = false;
    } catch { /* offline: keep the last known state */ }
  }
  store.set('kashif.watches', list);
  renderWatches();
}

function renderWatches() {
  const box = $('watch-list');
  if (!box) return;
  const list = watchStore();
  if (!list.length) {
    box.innerHTML = emptyState('radar',
      L('مفيش عناوين مراقبة لسه', 'No watched addresses yet'),
      L('سجّل عنوان فوق، وكاشف يفحصه كل ربع ساعة ويبعتلك أي تغيير — من غير حساب ولا إيميل.', 'Register an address above and Kashif checks it every 15 minutes, recording any change. No account, no email.'));
    return;
  }
  box.innerHTML = list.map((entry) => {
    const data = entry.data;
    const alerts = data?.alerts || [];
    const high = alerts.filter((a) => a.level === 'high');
    const last = data?.last_checked_at ? new Date(data.last_checked_at).toLocaleString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : L('لسه', 'not yet');
    return `<article class="card">
      <div class="card-head">
        <div class="card-title"><span class="dot ${high.length ? 'warn' : 'ok'}"></span><span class="mono">${esc(short(entry.address || data?.address || '', 10, 8))}</span></div>
        <div class="balance">${data?.total_usd ? esc(money(data.total_usd)) : ''}</div>
      </div>
      <div class="card-body">
        <p class="muted">${L('آخر فحص', 'Last check')}: ${esc(last)} · ${L('فحوصات', 'checks')}: ${data?.checks ?? 0}</p>
        ${entry.missing ? `<p class="warn-line">${L('المراقبة دي مش موجودة على السيرفر (اتلغت أو الخادم اتصفّر). شيلها وأضفها تاني لو محتاجها.', 'This watch is not on the server any more (removed, or the store was reset). Remove it and add it again if you still need it.')}</p>` : ''}
        ${high.length ? `<p class="warn-line">${L(`${high.length} تنبيه خطير`, `${high.length} high alert(s)`)}</p>` : ''}
        <div class="tx-list">
          ${alerts.length ? alerts.slice(0, 8).map((a) => `<div class="tx alert ${a.level}">
              <span class="dir ${a.level === 'high' ? 'out' : 'unknown'}">${icon(a.level === 'high' ? 'alert' : 'info')}</span>
              <span>${esc(state.lang === 'ar' ? a.ar : a.en)}<div class="meta">${esc(new Date(a.at).toLocaleString(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }))}</div></span>
              <span></span>
            </div>`).join('') : `<p class="empty">${L('مفيش تنبيهات لسه.', 'No alerts yet.')}</p>`}
        </div>
        <div class="row">
          <button class="btn btn-ghost" type="button" data-report="${esc(entry.id)}">${L('تقرير الأسبوع', 'Weekly report')}</button>
          <button class="btn btn-danger" type="button" data-remove="${esc(entry.id)}">${L('إلغاء المراقبة', 'Stop watching')}</button>
        </div>
        <div id="report-${esc(entry.id)}" class="report hidden"></div>
      </div>
    </article>`;
  }).join('');

  box.querySelectorAll('[data-remove]').forEach((btn) => btn.addEventListener('click', () => removeWatch(btn.dataset.remove)));
  box.querySelectorAll('[data-report]').forEach((btn) => btn.addEventListener('click', () => loadReport(btn.dataset.report)));
}

async function loadReport(id) {
  const entry = watchStore().find((w) => w.id === id);
  const box = $(`report-${id}`);
  if (!entry || !box) return;
  box.classList.remove('hidden');
  box.textContent = L('بجهّز التقرير…', 'Building the report…');
  try {
    const res = await fetch(`${API_BASE}/v1/watch/${id}/report?token=${encodeURIComponent(entry.token)}&lang=${state.lang}`);
    const body = await res.json();
    box.textContent = body.ok ? body.report : `${L('مش نافع', 'Failed')}: ${body?.error?.message}`;
  } catch (err) {
    box.textContent = `${L('مش نافع', 'Failed')}: ${err.message}`;
  }
}

/* ----------------------------------------------------------------- check */

function contacts() { return store.get('kashif.contacts', []); }

function renderContacts() {
  const box = $('contact-list');
  if (!box) return;
  const list = contacts();
  box.innerHTML = list.length
    ? list.map((c) => `<span class="token"><span class="mono">${esc(short(c, 8, 6))}</span> <button class="mini" data-drop="${esc(c)}" aria-label="${L('إزالة', 'remove')}">${icon('x')}</button></span>`).join('')
    : `<span class="empty">${L('مفيش عناوين محفوظة.', 'No saved addresses.')}</span>`;
  box.querySelectorAll('[data-drop]').forEach((btn) => btn.addEventListener('click', () => {
    saveContacts(contacts().filter((c) => c !== btn.dataset.drop));
  }));
}

function saveContacts(list) { store.set('kashif.contacts', list.slice(0, 10)); renderContacts(); }

async function runCheck() {
  const address = $('check-address').value.trim();
  const box = $('check-result');
  if (!detectFamily(address)) {
    box.innerHTML = `<p class="status error">${L('العنوان مش صحيح.', 'That address is not valid.')}</p>`;
    return;
  }
  if (!API_BASE) {
    box.innerHTML = `<p class="status error">${L('لسه محتاج رابط الـ API في config.js.', 'Set the API URL in config.js first.')}</p>`;
    return;
  }
  box.innerHTML = `<p class="status loading">${L('بفحص العنوان…', 'Checking the address…')}</p>`;
  const compare = contacts().join(',');
  const url = `${API_BASE}/v1/check?address=${encodeURIComponent(address)}${compare ? `&compare=${encodeURIComponent(compare)}` : ''}`;
  try {
    const body = await (await fetch(url)).json();
    if (!body.ok) { box.innerHTML = `<p class="status error">${esc(body?.error?.message || 'failed')}</p>`; return; }
    const level = body.risk === 'high' ? 'high' : body.risk === 'medium' ? 'medium' : 'low';
    box.innerHTML = `<article class="card verdict ${level}">
      <div class="card-head">
        <div class="card-title"><span class="dot ${level === 'low' ? 'ok' : 'warn'}"></span><span>${L('النتيجة', 'Verdict')}: ${esc(level === 'high' ? L('خطر', 'high risk') : level === 'medium' ? L('اتأكد', 'needs a check') : L('شكله سليم', 'looks fine'))}</span></div>
        ${level === 'low' ? `<span class="dir in" style="color:var(--ink-3)">${icon('check')}</span>` : ''}
      </div>
      <div class="card-body">
        <p>${esc(state.lang === 'ar' ? body.verdict_ar : body.verdict_en)}</p>
        ${(body.reasons || []).filter((r) => r.level !== 'low').map((r) => `<p class="warn-line">${esc(state.lang === 'ar' ? r.ar : r.en)}</p>`).join('')}
        <p class="muted mono">${esc(address)}</p>
        ${body.checks?.is_contract ? `<p class="muted">${L('النوع: عقد', 'Type: contract')}</p>` : ''}
        ${typeof body.checks?.nonce === 'number' ? `<p class="muted">${L('معاملات صادرة من العنوان:', 'Transactions sent from it:')} ${body.checks.nonce}</p>` : ''}
      </div>
    </article>`;
  } catch (err) {
    box.innerHTML = `<p class="status error">${esc(err.message)}</p>`;
  }
}

/* --------------------------------------------------------------- pricing */

function renderPricing() {
  const panel = $('price-panel');
  if (!panel) return;
  const ar = state.lang === 'ar';
  panel.innerHTML = ar ? `
    <div class="view-head">
      <h2>السعر — من غير مفاجآت</h2>
      <p>كاشف بيقولك التكلفة الحقيقية من الأول، واللي مجاني فعلًا مجاني.</p>
    </div>
    <table class="price-table">
      <tr><th>دلوقتي</th><td><b>مجاني</b> — لغاية 10 عناوين مراقبة، فحص كل ربع ساعة، كل التقارير. من غير حساب ولا إيميل ولا KYC.</td></tr>
      <tr><th>تكلفة التشغيل</th><td>خطة Cloudflare المجانية: 100 ألف طلب في اليوم و1000 كتابة تخزين في اليوم. ده اللي بيحدد الـ10 عناوين.</td></tr>
      <tr><th>لو زاد العدد</th><td>التخزين المدفوع عند Cloudflare بـ5 دولار في الشهر بيدي 10 مليون كتابة، يعني مئات العناوين. أي سعر هيتحسب على التكلفة دي + هامش واضح.</td></tr>
      <tr><th>مفيش رسوم مخفية</th><td>مفيش رسوم على المحفظة، مفيش سبريد، مفيش عمولة على أي تحويل، ومفيش لينكات تابعة (affiliate). لينك الإلغاء بيروح revoke.cash من غير أي كود إحالة.</td></tr>
      <tr><th>الخصوصية</th><td>مفيش حساب ومفيش إيميل. المراقبة محفوظة على السيرفر بالعنوان العام بس، والمفتاح كود عشوائي في متصفحك.</td></tr>
    </table>
    <h2>سياسة الحذف — مفيش حذف في السر</h2>
    <p class="hint">المراقبة بتفضل شغالة لغاية ما أنت تلغيها من التطبيق، أو 30 يوم من آخر مرة تفتح فيها التطبيق. مفيش حذف صامت ومفيش تعطيل من غير ما تعرف.</p>
    <h2>اللي كاشف مش بيعمله</h2>
    <p class="hint">مفيش تبديل ولا جسر بين شبكات ولا شراء بعملة ورقية ولا KYC. كاشف بيقرأ ويوري، مش بيحرك فلوس.</p>
  ` : `
    <div class="view-head">
      <h2>Pricing — no surprises</h2>
      <p>Kashif states the real cost up front, and what is free stays free.</p>
    </div>
    <table class="price-table">
      <tr><th>Today</th><td><b>Free</b> — up to 10 watched addresses, checks every 15 minutes, every report. No account, no email, no KYC.</td></tr>
      <tr><th>What it costs to run</th><td>Cloudflare's free plan: 100k requests/day and 1,000 storage writes/day. That is what sets the 10-address cap.</td></tr>
      <tr><th>Beyond that</th><td>Cloudflare's paid storage is $5/month for 10 million writes, which covers hundreds of addresses. Any price will be that cost plus a stated margin.</td></tr>
      <tr><th>No hidden fees</th><td>No wallet fee, no spread, no cut of any transfer, and no affiliate links. The revoke link goes to revoke.cash with no referral code.</td></tr>
      <tr><th>Privacy</th><td>No account, no email. A watch stores the public address only; the key is a random code in your browser.</td></tr>
    </table>
    <h2>Removal policy — nothing deleted silently</h2>
    <p class="hint">A watch runs until you stop it in the app, or 30 days after you last opened it. No silent deletion, no quiet shutdown.</p>
    <h2>What Kashif does not do</h2>
    <p class="hint">No swaps, no bridges, no fiat on-ramp, no KYC. Kashif reads and shows; it never moves money.</p>
  `;
}

/* ------------------------------------------------------------------ wire */

function wire() {
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));

  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    inspect($('address').value);
  });

  $('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    store.set('kashif.theme', next);
    applyTheme(next);
  });

  $('lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    applyLang();
  });

  $('watch-add').addEventListener('click', addWatch);
  $('check-run').addEventListener('click', runCheck);
  $('contact-add').addEventListener('click', () => {
    const value = $('contact-input').value.trim();
    if (!detectFamily(value)) return;
    const list = contacts();
    if (!list.includes(value)) saveContacts([value, ...list]);
    $('contact-input').value = '';
  });

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    $('install-btn').classList.remove('hidden');
  });
  $('install-btn').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    $('install-btn').classList.add('hidden');
  });

  const params = new URLSearchParams(location.search);

  // Opening a watch link on another device: ?watch=<id>&token=<token>
  const watchId = params.get('watch');
  const watchToken = params.get('token');
  if (watchId && watchToken) {
    const list = watchStore();
    if (!list.some((w) => w.id === watchId)) {
      list.unshift({ id: watchId, token: watchToken, address: '', created_at: new Date().toISOString() });
      saveWatches(list);
    }
  }

  const compare = params.get('compare');
  if (compare) {
    const list = contacts();
    compare.split(',').map((c) => c.trim()).filter((c) => detectFamily(c) && !list.includes(c)).forEach((c) => list.unshift(c));
    saveContacts(list);
  }

  const address = params.get('address') || store.get('kashif.last', '');
  if (address) $('address').value = address;
  const chains = params.get('chains');
  if (chains) chains.split(',').forEach((id) => state.selected.add(id.trim()));

  // A shared pre-send check link runs the check straight away.
  if (params.get('tab') === 'check' && params.get('address')) {
    $('check-address').value = params.get('address');
    showTab('check');
    runCheck();
    return;
  }

  const initialTab = params.get('tab') || (address ? 'wallet' : 'home');
  showTab(initialTab);
  if (address) inspect(address);
}

state.chains = [...DEFAULT_CHAINS];
applyTheme(currentTheme());
applyLang();
renderChips();
wire();
loadChains();
refreshWatches();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
