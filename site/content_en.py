# -*- coding: utf-8 -*-
"""English copy and section markup for the Kashif site."""

SITE = {
    "lang": "en",
    "dir": "ltr",
    "title": "Kashif — a read-only wallet that tells you the truth about your address",
    "desc": "Paste a public address and Kashif separates your real balance from fake tokens, lists every live spending approval, and checks the address every 15 minutes. No keys, no seed phrase, no wallet connection.",
    "og_alt": "Kashif — read-only, no keys",
}

NAV = [
    ("#what", "The problem"),
    ("#features", "What it does"),
    ("#security", "Security"),
    ("#chains", "Chains"),
    ("#faq", "FAQ"),
]

UI = {
    "nav_download": "Download",
    "lang_href": "../",
    "lang_label": "AR",
    "theme_light": "Switch to light mode",
    "theme_dark": "Switch to dark mode",
    "brand_tag": "Read-only · no keys",
    "open_app": "Open Kashif",
    "to_app": "Open the app",
    "skip": "Skip to content",
}

from content_ar import ICON  # one icon set, shared

HERO = """
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">Read-only · no keys</p>
      <h1><span class="dim">Your wallet hides it.</span><br><span class="hot">Kashif shows it.</span></h1>
      <p class="lead">Paste a public address and Kashif separates your real balance from fake tokens, lists every spending approval still live on your funds, and checks the address every fifteen minutes so you hear about a change. No account, no private key, no connection to your wallet.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="__APP__">__OPEN_APP__ __ARROW__</a>
        <a class="btn btn-ghost btn-lg" href="#how">See how it works</a>
      </div>
      <p class="hero-note">__LOCK__ <span>No account, no email, no password. It runs in the browser, and you can install it to your home screen.</span></p>
    </div>
    <div class="phone">
      <img src="../assets/shots/home-light.png" width="430" height="940" alt="The Kashif home screen: an address field and six plain-language explanations" fetchpriority="high">
    </div>
  </div>
</section>
"""

FACTS = """
<section class="facts">
  <div class="wrap facts-in">
    <div class="fact"><b>15 min</b><span>Watchtower check cycle</span></div>
    <div class="fact"><b>10 addresses</b><span>Free tier ceiling</span></div>
    <div class="fact"><b>11 chains</b><span>With coverage stated</span></div>
    <div class="fact"><b>0 keys</b><span>Ever reach us. No seed phrase</span></div>
  </div>
</section>
"""

PROBLEM = """
<section class="block" id="what">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">The problem</p>
      <h2>Everyone has opened their wallet and seen numbers that make no sense</h2>
      <p class="lead">The wallet isn't lying. Nothing in it translates what is on the chain into something its owner can act on.</p>
    </div>
    <div class="problems">
      <div class="problem">
        <span class="n">01</span>
        <div>
          <h3>A balance claiming millions</h3>
          <p>Someone sent you a token named USDC with a link in its name. The wallet counts it in your total, so you see a number that was never yours.</p>
        </div>
      </div>
      <div class="problem">
        <span class="n">02</span>
        <div>
          <h3>Approvals open on your funds</h3>
          <p>Every contract you ever approved kept a spending permission on your tokens. Some have no limit at all, they stay live for years, and nobody told you.</p>
        </div>
      </div>
      <div class="problem">
        <span class="n">03</span>
        <div>
          <h3>Nothing says what is actually yours</h3>
          <p>The wallet shows you the chain as it is. It doesn't separate real from fake, and it doesn't tell you which approval to revoke first.</p>
        </div>
      </div>
    </div>
  </div>
</section>
"""

HOW = """
<section class="block" id="how">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">How it works</p>
      <h2>Three steps, no sign-up and no password</h2>
    </div>
    <div class="steps">
      <div class="step">
        <span class="badge">1</span>
        <h3>Paste a public address</h3>
        <p>From any wallet on any supported chain. Kashif reads the chain from public sources. Nothing is asked of you and no key is involved.</p>
      </div>
      <div class="step">
        <span class="badge">2</span>
        <h3>Kashif separates real from fake</h3>
        <p>Tokens whose contract is unverified and whose price is zero are pulled out of the total and parked in their own flagged list.</p>
      </div>
      <div class="step">
        <span class="badge">3</span>
        <h3>Read it in your language</h3>
        <p>Real balance, live approvals with a revoke link beside each one, and the fees you actually paid. One screen, Arabic and English.</p>
      </div>
    </div>
  </div>
</section>
"""

FEATURES = """
<section class="block" id="features">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">What it does</p>
      <h2>Six things, all of them about your own address</h2>
    </div>
    <div class="cards">
      <article class="card">
        <span class="ico">__I_WALLET__</span>
        <h3>The real balance</h3>
        <p>Fake and impersonating tokens are split out of the total and flagged. And no zero is ever printed where a number is unknown: unknown is stated as unknown.</p>
      </article>
      <article class="card">
        <span class="ico">__I_KEY__</span>
        <h3>Spending approvals</h3>
        <p>Every approval still live on your address, with a warning on the unlimited ones and a revoke link beside each. This is the most common way people are drained, and the thing they never see.</p>
      </article>
      <article class="card">
        <span class="ico">__I_BELL__</span>
        <h3>The watchtower</h3>
        <p>Register an address and Kashif checks it server-side every fifteen minutes. A new approval, a suspicious token, a balance that moved: a notification with the app closed, encrypted to that device.</p>
      </article>
      <article class="card">
        <span class="ico">__I_SHIELD__</span>
        <h3>Check before you send</h3>
        <p>Address poisoning, the lookalike that matches yours in the first four and last four characters, is caught before the money leaves.</p>
      </article>
      <article class="card">
        <span class="ico">__I_RECEIPT__</span>
        <h3>Fees, not estimates</h3>
        <p>Every transaction shows the fee it actually paid on chain, not an average and not a guess.</p>
      </article>
      <article class="card">
        <span class="ico">__I_DOC__</span>
        <h3>A weekly report in plain language</h3>
        <p>Not raw numbers. Sentences telling you what happened to your wallet this week and what needs your attention.</p>
      </article>
    </div>
  </div>
</section>
"""

SECURITY = """
<section class="block" id="security">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">Security</p>
      <h2>What Kashif does, and what it never does</h2>
      <p class="lead">The rule is in the code and covered by tests: no keys, no signing, no wallet connection.</p>
    </div>
    <div class="sec-grid">
      <div class="sec-col yes">
        <h3>__I_CHECK__ It does</h3>
        <ul class="sec-list">
          <li>Read balances, transactions and approvals of <b>public addresses</b> from public networks.</li>
          <li>Register an address with the watchtower, check it every fifteen minutes, and notify you when something changes.</li>
          <li>Separate fake tokens from your balance, and catch address poisoning before you send.</li>
          <li>Answer in Arabic and English, in light and dark.</li>
        </ul>
      </div>
      <div class="sec-col no">
        <h3>__I_X__ It never</h3>
        <ul class="sec-list">
          <li>Asks for a <b>private key</b> or a <b>seed phrase</b>. No field in the app accepts either.</li>
          <li>Signs a transaction, or contains any key-handling code.</li>
          <li>Connects to a wallet: no WalletConnect, no provider.</li>
          <li>Moves money: no swap, no bridge, no fiat on-ramp.</li>
          <li>Asks for an account, an email, or KYC.</li>
        </ul>
      </div>
    </div>
    <div class="callout">
      __I_LOCK__
      <div><b>If the site vanished tomorrow, your funds would be untouched.</b> Kashif holds nothing it could move, and knows nothing about you beyond an address that is already public on chain.</div>
    </div>
    <p class="data-note"><b>What is actually stored:</b> the public address you register for watching, a hash of the watch code, and a short snapshot of balances and alerts, on the server until you cancel the watch or thirty days after the last read. Your saved address list stays in your own browser. No email, no name, no phone number, no stored IP, no analytics cookies.</p>
  </div>
</section>
"""

CHAIN_ROWS = [
    ("Ethereum", "yes", "yes", "yes", "yes"),
    ("Base", "yes", "yes", "yes", "no"),
    ("Arbitrum", "yes", "yes", "yes", "no"),
    ("Polygon", "yes", "yes", "yes", "no"),
    ("BNB Chain", "yes", "yes", "yes", "no"),
    ("OP Mainnet", "yes", "yes", "yes", "yes"),
    ("Bitcoin", "yes", "no", "no", "yes"),
    ("Solana", "yes", "no", "no", "part:signatures"),
    ("Tron", "yes", "part:contract count", "no", "yes"),
    ("Zcash — t-addresses", "yes", "no", "no", "part:hashes only"),
    ("Zcash — shielded z-addresses", "part:unsupported by design", "no", "no", "no"),
    ("Monero", "part:address shape only", "no", "no", "no"),
]

CHAINS = """
<section class="block" id="chains">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">Chains</p>
      <h2>Eleven chains, each with its coverage stated</h2>
      <p class="lead">This is the coverage table from inside the app. A chain with partial coverage says so instead of hiding behind a number.</p>
    </div>
    <div class="table-wrap">
      <table>
        <caption class="sr-only">Chain coverage in Kashif: balance, tokens, approvals and transaction history</caption>
        <thead>
          <tr><th scope="col">Chain</th><th scope="col" class="c">Balance</th><th scope="col" class="c">Tokens</th><th scope="col" class="c">Approvals</th><th scope="col" class="c">History</th></tr>
        </thead>
        <tbody>
          __CHAIN_ROWS__
        </tbody>
      </table>
    </div>
    <p class="hint-row">Approvals are ERC-20 only in this version. NFT approvals (ApprovalForAll) are not covered yet.</p>
  </div>
</section>
"""

LIMITS = """
<section class="block" id="limits">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">Limits</p>
      <h2>The limits are written down before you ask</h2>
      <p class="lead">A tool that states its limits is worth more than one that promises everything.</p>
    </div>
    <div class="sec-grid">
      <div class="sec-col no">
        <h3>__I_INFO__ Limits of this version</h3>
        <ul class="sec-list">
          <li><b>10 addresses</b> on the free tier, because free-tier storage writes are what cap it. When you hit the ceiling the app tells you what it is and why, rather than refusing silently.</li>
          <li><b>No transaction history</b> on Base, Arbitrum, Polygon or BNB, because no free public explorer covers them.</li>
          <li><b>ERC-20 approvals only.</b> NFT approvals are not covered yet.</li>
          <li><b>iPhone notifications</b> need iOS 16.4 or newer with the app installed to the home screen. Android and desktop work from the browser.</li>
        </ul>
      </div>
      <div class="sec-col">
        <h3>__I_CLOCK__ Stated plainly</h3>
        <ul class="sec-list">
          <li><b>Tron:</b> token names aren't available from the free source, so you get the contract count only.</li>
          <li><b>Zcash:</b> t-addresses are read in full. For shielded z-addresses the app says the balance is encrypted on chain and no public source can read it, and it never prints a zero in place of an unknown.</li>
          <li><b>Monero:</b> the address shape is checked, and no figures are shown.</li>
          <li><b>Prices</b> come from three sources in order: CoinGecko, then Kraken, then Coinbase. When a price is unavailable you see the last known price with its timestamp and a stale marker, not a zero.</li>
        </ul>
      </div>
    </div>
  </div>
</section>
"""

SHOTS = """
<section class="block" id="screens">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">Inside the app</p>
      <h2>Real screens, not mockups</h2>
    </div>
    <div class="shots">
      <figure class="shot">
        <div class="phone"><img src="../assets/shots/wallet-light.png" width="430" height="940" loading="lazy" alt="The wallet screen: an estimated total, tokens, and a list of approvals including unlimited ones"></div>
        <figcaption>The wallet: real balance and approvals</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="../assets/shots/watch-light.png" width="430" height="940" loading="lazy" alt="The watch screen: register an address and turn on device notifications"></div>
        <figcaption>The watchtower: register an address</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="../assets/shots/wallet-stale.png" width="430" height="940" loading="lazy" alt="A wallet screen with a suspicious token flagged on its own, and a stale price marked with its time"></div>
        <figcaption>A suspicious token, flagged on its own</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="../assets/shots/home-dark.png" width="430" height="940" loading="lazy" alt="The home screen in dark mode"></div>
        <figcaption>Dark mode</figcaption>
      </figure>
    </div>
  </div>
</section>
"""

FAQ = """
<section class="block" id="faq">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">FAQ</p>
      <h2>What people ask first</h2>
    </div>
    <div class="faq">
      <details>
        <summary>Do I need an account?<span class="plus" aria-hidden="true"></span></summary>
        <p>No. No account, no email, no password. Paste a public address and read the result. A watch gets a random code kept in your browser; the server stores only a hash of it.</p>
      </details>
      <details>
        <summary>Will it ask for my seed phrase?<span class="plus" aria-hidden="true"></span></summary>
        <p>No, and no field in the app accepts one. If anyone asks for your seed phrase or private key in Kashif's name, that is phishing, and the answer is to close the conversation.</p>
      </details>
      <details>
        <summary>Can Kashif move my funds?<span class="plus" aria-hidden="true"></span></summary>
        <p>No. No private key, no signing, no wallet connection, and no code that touches funds. The most it does is read and tell you.</p>
      </details>
      <details>
        <summary>Does it cost anything?<span class="plus" aria-hidden="true"></span></summary>
        <p>The free tier covers ten addresses, a check every fifteen minutes, alerts and the weekly report. No subscription is needed to use it, there is no fee on any transfer, and no link on the site carries a commission.</p>
      </details>
      <details>
        <summary>How do I put it on my phone?<span class="plus" aria-hidden="true"></span></summary>
        <p>Open the link in your browser and choose "Add to Home Screen" from the share menu. It then opens like an app, and notifications arrive with the app closed. On iPhone you need iOS 16.4 or newer.</p>
      </details>
      <details>
        <summary>Who sees my address?<span class="plus" aria-hidden="true"></span></summary>
        <p>A public address is already visible on chain to anyone. What Kashif does is refuse to tie it to an identity: no email, no name, no phone. A watch is protected by a random 192-bit code, and the server stores only its hash.</p>
      </details>
      <details>
        <summary>I lost the watch code. Now what?<span class="plus" aria-hidden="true"></span></summary>
        <p>The watch can't be reopened, because the code is the key and nobody can recover it. Cancel it in the app and add the address again with a new code.</p>
      </details>
    </div>
  </div>
</section>
"""

CLOSE = """
<section class="close">
  <div class="wrap close-in">
    <p class="eyebrow">Start with one address</p>
    <h2>Know what is on your address before anyone else does.</h2>
    <p class="lead">Open Kashif in the browser, paste your address, and read the result in a second. If you want the alerts, install it to your home screen.</p>
    <div class="hero-cta">
      <a class="btn btn-primary btn-lg" href="__APP__">__OPEN_APP__ __ARROW__</a>
      <a class="btn btn-ghost btn-lg" href="download/">Desktop downloads</a>
    </div>
  </div>
</section>
"""

DL_INTRO = {
    "eyebrow": "Download",
    "title": "Kashif on your device",
    "lead": "The same app in its own shell for each system: desktop or Android. No extra permissions: it reads a public address, exactly like the browser does.",
    "note": "The app already runs in the browser on any device with no download at all. What follows is for a desktop icon.",
}

DL_GROUPS = [
    {
        "icon": "android",
        "title": "Android",
        "meta": "apk · installs straight onto the phone",
        "rows": [
            {"name": "Android · APK", "detail": "apk · debug build", "file": "kashif-2.5.0-debug.apk", "status": "live", "size": "4.28 MB", "sha": "a4e02cf8363c55f2b3573c4837efac32b57ef62b8865089a28c6f5ce5bc99028", "url": "https://kashif-cqk.pages.dev/download/kashif-2.5.0-debug.apk"},
        ],
        "install": [
            "This build is debug-signed, so Android will ask you to allow installing from an unknown source: allow it once and carry on.",
            "The app already runs in the browser with no download at all, so if you would rather not install anything, open it there.",
        ],
    },
    {
        "icon": "apple",
        "title": "macOS",
        "meta": "dmg · not signed by Apple, so first launch takes one extra step",
        "rows": [
            {"name": "macOS · Apple silicon", "detail": "dmg · M1 and later", "file": "Kashif-2.5.0-arm64.dmg", "status": "live", "size": "93.9 MB", "sha": "2266764a8f0f4b2b3f61abd51f56d72958674375b6f2530f390e43946119b528"},
            {"name": "macOS · Intel", "detail": "dmg · Intel machines", "file": "Kashif-2.5.0-x64.dmg", "status": "live", "size": "98.3 MB", "sha": "51adf787f53d0904ae991e822c8c5547c0c499ad57e916315a0c47987d15e325"},
        ],
        "install": [
            "Open the dmg and drag Kashif into Applications.",
            "First launch: right-click the icon and choose Open, because the build is not signed with an Apple certificate.",
        ],
    },
    {
        "icon": "windows",
        "title": "Windows",
        "meta": "exe · Windows 10 and 11, x64",
        "rows": [
            {"name": "Windows · x64", "detail": "exe · Windows 10 and 11", "file": "Kashif.Setup.2.5.0.exe", "status": "live", "size": "77.6 MB", "sha": "96014a0f5406ad771a2cf533be2183709b29c6255868a8c1ac1b924522f2ed3f"},
        ],
        "install": [
            "Run the installer. It installs for your user and needs no administrator rights.",
            "If SmartScreen appears: More info, then Run anyway, because the build is not code-signed.",
        ],
    },
    {
        "icon": "linux",
        "title": "Linux · AppImage",
        "meta": "AppImage · any distribution, nothing to install",
        "rows": [
            {"name": "Linux · AppImage, x64", "detail": "AppImage · any distribution", "file": "Kashif-2.5.0.AppImage", "status": "live", "size": "103 MB", "sha": "0334285af663e452af441fe3f41cc11531c42c2b734bfe0e00b44123a78090d2"},
            {"name": "Linux · AppImage, Arm", "detail": "AppImage · any distribution", "file": "Kashif-2.5.0-arm64.AppImage", "status": "soon"},
        ],
        "install": [
            "Make it executable: <span class=\"mono\">chmod +x Kashif-*.AppImage</span>",
            "Run it by double-clicking, or from a terminal: <span class=\"mono\">./Kashif-2.5.0.AppImage</span>",
            "The build is not code-signed, so the first launch may warn that it comes from an unknown source.",
        ],
    },
    {
        "icon": "linux",
        "title": "Linux · deb",
        "meta": "deb · Debian and Ubuntu",
        "rows": [
            {"name": "Debian and Ubuntu · x64", "detail": "deb", "file": "kashif-desktop_2.5.0_amd64.deb", "status": "live", "size": "71.7 MB", "sha": "59066be08e7d9b3ecd4722130772f1e495dbe70c90c25f49962059719c3d80c1"},
            {"name": "Debian and Ubuntu · Arm", "detail": "deb", "file": "kashif_2.5.0_arm64.deb", "status": "soon"},
        ],
        "install": [
            "<span class=\"mono\">sudo apt install ./kashif-desktop_2.5.0_amd64.deb</span>",
            "From then on the package manager updates it like any other program.",
            "The build is not code-signed, so the first launch may warn that it comes from an unknown source.",
        ],
    },
]

DL_FOOT = {
    "status_title": "Build status",
    "status_body": "Five builds are ready to download now: Android, macOS (Apple silicon and Intel), Windows x64, and Linux x64 (AppImage and deb). Only the Linux Arm rows are still on the way, and no download button ever points at a file that doesn't exist. If you would rather not install anything, the app runs in the browser.",
    "versions_title": "Verifying the file",
    "versions_body": "Each download shows the file's SHA-256 under the button, and that printed digest is the reference: compare it before installing. The Windows and Linux x64 digests are also in SHA256SUMS.txt on the release page, but the two macOS builds are not listed in that file, so use the digest on this page for those. One small note: inside that file the Windows build is labelled with spaces (Kashif Setup 2.5.0.exe) instead of dots, and it is the same file.",
    "back": "Back to the home page",
}



PRIVACY = {
    "eyebrow": "Privacy",
    "title": "Privacy policy",
    "desc": "What Kashif sees, what it stores, and what goes where. No account, no email, no tracking.",
    "updated": "Last updated: 12 December 2026",
    "body": """
<h2>The short version</h2>
<p>Kashif reads public blockchain data. There is no account, no email, no name, no cookies, no analytics and no ads. What you give it is a public wallet address, which is already visible on the chain.</p>

<h2>What we do not collect</h2>
<ul>
  <li>No sign-up, no account, no password.</li>
  <li>No name, no email address, no phone number.</li>
  <li>No cookies, no analytics, no tracking pixels, on this site or in the app.</li>
  <li>No private keys, no seed phrases, no signing, no connection to your wallet. Kashif never asks for them.</li>
  <li>No selling of data, no sharing for advertising, no profiling.</li>
</ul>

<h2>What is stored on your device</h2>
<p>The app keeps a few small things in your browser (localStorage) so it can work without an account:</p>
<ul>
  <li>The light or dark theme you picked.</li>
  <li>The last address you opened.</li>
  <li>Your watch list: the addresses you registered and each watch's token, which is the only key to that record.</li>
  <li>Addresses you saved for the lookalike check before sending.</li>
</ul>
<p>These stay on your device. Clearing the site's data in your browser removes all of them.</p>

<h2>When you look up an address</h2>
<p>The address goes from your browser to the Kashif service on Cloudflare, which asks free public data sources for balances, tokens, approvals, transactions and prices: public JSON-RPC nodes, Blockscout, mempool.space, a public Solana node, TronGrid, and the price sources CoinGecko, Kraken and Coinbase. So the address you look up reaches those providers, exactly as it would in any public query against the chain. Nothing about you is sent with it.</p>
<p>Like any website, the hosting provider (Cloudflare) records the usual request data (time, IP address, browser type) to deliver the service and prevent abuse, under their own policies.</p>

<h2>The watchtower</h2>
<p>If you register an address to watch, the service keeps on its servers: the address itself, a snapshot of its state (balances and approvals) so a change can be noticed, and the alerts it produced. That record is keyed by a random watch token, which is the only way to reach it. It is not linked to any account or person.</p>
<ul>
  <li>At most 60 alerts per address; the oldest are dropped.</li>
  <li>A watch with no activity for 30 days is deleted automatically.</li>
  <li>You can delete a watch from the app at any time, and its record is removed from the server.</li>
</ul>

<h2>Notifications</h2>
<p>Notifications are optional and only work if you allow them. When you do, your browser gives Kashif a push endpoint for that device plus two encryption keys, which are stored with the watch so the service can send the alert. The alert travels through your browser vendor's push service (Google, Mozilla, Apple or Microsoft), which delivers it to the device. You can turn them off in the app or in your browser settings at any time.</p>

<h2>Children</h2>
<p>Kashif is not directed at children, has no accounts, and collects no personal data from anyone.</p>

<h2>Changes to this policy</h2>
<p>If any of this changes, the date above changes and the change is described on this page. The version published here is the one in force.</p>

<h2>Contact</h2>
<p>For any privacy question or a deletion request, open an issue in the public repository: <a href="https://github.com/amrhamdy3/kashif-releases/issues" rel="noopener">github.com/amrhamdy3/kashif-releases/issues</a>.</p>
""",
}
