# -*- coding: utf-8 -*-
"""Arabic copy and section markup for the Kashif site."""

SITE = {
    "lang": "ar",
    "dir": "rtl",
    "title": "كاشف — محفظة قراءة فقط تقولك الحقيقة عن عنوانك",
    "desc": "الصق عنوان عام، وكاشف يفصل رصيدك الحقيقي عن التوكنات المزيفة، ويعرض تصاريح الصرف السارية، ويفحص العنوان كل ربع ساعة. بدون مفاتيح، بدون عبارة استرداد، بدون اتصال بمحفظة.",
    "og_alt": "كاشف — قراءة فقط، بدون مفاتيح",
}

NAV = [
    ("#what", "إيه المشكلة"),
    ("#features", "بيعمل إيه"),
    ("#security", "الأمان"),
    ("#chains", "الشبكات"),
    ("#faq", "أسئلة"),
]

UI = {
    "nav_download": "التحميل",
    "lang_href": "en/",
    "lang_label": "EN",
    "theme_light": "الوضع النهاري",
    "theme_dark": "الوضع الليلي",
    "brand_tag": "قراءة فقط · بدون مفاتيح",
    "open_app": "افتح كاشف",
    "to_app": "افتح التطبيق",
    "skip": "روح للمحتوى",
}

# --------------------------------------------------------------------- icons

ICON = {
    "mark": '<svg viewBox="0 0 128 128" aria-hidden="true"><g transform="translate(11.135,4.865)"><path fill-rule="evenodd" fill="currentColor" d="M 30.00 52.00 a 30.0 30.0 0 1 0 60.0 0 a 30.0 30.0 0 1 0 -60.0 0 Z M 60.00 37.00 L 72.00 52.00 L 60.00 67.00 L 48.00 52.00 Z"/><line x1="43.03" y1="68.97" x2="23.23" y2="88.77" stroke="currentColor" stroke-width="15.0" stroke-linecap="round"/></g></svg>',
    "sun": '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M4.4 4.4l1.6 1.6M18 18l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.4 19.6l1.6-1.6M18 6l1.6-1.6"/></svg>',
    "moon": '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z"/></svg>',
    "arrow": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
    "lock": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/></svg>',
    "wallet": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.2A2.2 2.2 0 0 1 5.7 6h11.6a2.2 2.2 0 0 1 2.2 2.2"/><rect x="3.5" y="8.2" width="17" height="10.3" rx="2.4"/><path d="M16 13.3h2.2"/></svg>',
    "key": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.4" cy="15.6" r="3.4"/><path d="M10.9 13.1 19 5M15.6 5h3.4v3.4"/></svg>',
    "bell": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.6 9.6a5.4 5.4 0 0 1 10.8 0c0 4 1.5 5.4 1.5 5.4H5.1s1.5-1.4 1.5-5.4Z"/><path d="M10.2 18.2a2 2 0 0 0 3.6 0"/></svg>',
    "shield": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2 19 6v5.4c0 4.3-2.9 7.4-7 9.4-4.1-2-7-5.1-7-9.4V6Z"/><path d="m9.2 11.9 2 2 3.6-3.8"/></svg>',
    "receipt": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.6h12v17l-2.4-1.6-2.4 1.6-2.4-1.6L8.4 20.6 6 19Z"/><path d="M9.2 8h5.6M9.2 11.6h5.6M9.2 15.2h3"/></svg>',
    "doc": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 3.6h8L18.6 8v12.4H6.2Z"/><path d="M13.8 3.8V8h4.4M9.2 12.4h6.2M9.2 15.8h4.2"/></svg>',
    "check": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.6 4.4 4.4L19 6.8"/></svg>',
    "x": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6"/></svg>',
    "info": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4M12 7.9v.1"/></svg>',
    "apple": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.6 12.4c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.7-3.1.7-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.4 1.1 8.5.7 1 1.5 2.2 2.6 2.1 1-.04 1.4-.7 2.7-.7s1.6.6 2.7.6c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4-.02-.01-2.1-.8-2.1-3.4Z"/><path d="M13.6 6.1c.6-.7 1-1.7.9-2.7-.9.04-2 .6-2.6 1.3-.6.6-1 1.6-.9 2.6 1 .1 2-.5 2.6-1.2Z"/></svg>',
    "windows": '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 6.2 11 5v6.2H4Zm0 11.6V12.4h7v6.4Zm8-13 8-1.1v7.5h-8Zm0 6.4h8V20l-8-1.1Z"/></svg>',
    "linux": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.4 6.6a3.6 3.6 0 0 1 7.2 0c0 1.6-.5 2.3-.5 3.4 0 1.7 2.6 3.2 2.6 6.1 0 1.5-.7 2.5-1.8 2.5-1 0-1.4-.6-2.5-.6h-2.8c-1.1 0-1.5.6-2.5.6-1.1 0-1.8-1-1.8-2.5 0-2.9 2.6-4.4 2.6-6.1 0-1.1-.5-1.8-.5-3.4Z"/><path d="M10.6 7.4h.1M13.4 7.4h.1"/></svg>',
    "android": '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.4 5.1 8.6 7a6.7 6.7 0 0 1 6.8 0l1.2-1.9.8.5-1.2 1.9A6.3 6.3 0 0 1 18.5 12H5.5a6.3 6.3 0 0 1 2.3-4.5L6.6 5.6Zm2.1 4.2a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Zm5 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z"/><path d="M5.9 13.4h12.2v5.1a1.7 1.7 0 0 1-1.7 1.7H7.6a1.7 1.7 0 0 1-1.7-1.7Zm-2.6.3a1.1 1.1 0 0 1 1.1 1.1v3.4a1.1 1.1 0 0 1-2.2 0v-3.4a1.1 1.1 0 0 1 1.1-1.1Zm17.4 0a1.1 1.1 0 0 1 1.1 1.1v3.4a1.1 1.1 0 0 1-2.2 0v-3.4a1.1 1.1 0 0 1 1.1-1.1Z"/></svg>',
    "download": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10.4M7.6 10.6 12 15l4.4-4.4M5 19h14"/></svg>',
    "clock": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.9"/></svg>',
}

# ---------------------------------------------------------------------- home

HERO = """
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">قراءة فقط · بدون مفاتيح</p>
      <h1><span class="dim">المحفظة بتخفي.</span><br><span class="hot">كاشف بيوريك.</span></h1>
      <p class="lead">الصق عنوان عام، وكاشف يفصل رصيدك الحقيقي عن التوكنات المزيفة، ويعرض كل تصريح صرف ساري على فلوسك، ويفحص العنوان كل ربع ساعة ويبلّغك لو حصل أي تغيير. من غير حساب، ومن غير مفتاح خاص، ومن غير أي اتصال بمحفظتك.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="__APP__">__OPEN_APP__ __ARROW__</a>
        <a class="btn btn-ghost btn-lg" href="#how">شوف إزاي بيشتغل</a>
      </div>
      <p class="hero-note">__LOCK__ <span>مفيش حساب، مفيش إيميل، مفيش كلمة سر. الصفحة بتشتغل من المتصفح، وممكن تثبّتها على الشاشة الرئيسية.</span></p>
    </div>
    <div class="phone">
      <img src="assets/shots/home-light.png" width="430" height="940" alt="الشاشة الرئيسية لتطبيق كاشف: عنوان المحفظة وخانة الفحص وستة شرح لما بيعمله" fetchpriority="high">
    </div>
  </div>
</section>
"""

FACTS = """
<section class="facts">
  <div class="wrap facts-in">
    <div class="fact"><b>15 دقيقة</b><span>دورة فحص برج المراقبة</span></div>
    <div class="fact"><b>10 عناوين</b><span>الحد في الطبقة المجانية</span></div>
    <div class="fact"><b>11 شبكة</b><span>بدرجات تغطية معلنة</span></div>
    <div class="fact"><b>0 مفاتيح</b><span>بتوصل لنا. ولا عبارة استرداد</span></div>
  </div>
</section>
"""

PROBLEM = """
<section class="block" id="what">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">إيه المشكلة</p>
      <h2>كلنا فتحنا محفظتنا مرة ولقينا أرقام مش فاهماها</h2>
      <p class="lead">المشكلة مش في المحفظة. المشكلة إن مفيش حاجة بتترجم اللي على السلسلة للغة صاحبها.</p>
    </div>
    <div class="problems">
      <div class="problem">
        <span class="n">01</span>
        <div>
          <h3>رصيد بيقول ملايين</h3>
          <p>حد بعتلك توكن وسمّاه USDC وحط في اسمه لينك. المحفظة بتحسبه في الإجمالي، فتظهر لك أرقام مش بتاعتك. الرقم اللي شايفه مش فلوسك.</p>
        </div>
      </div>
      <div class="problem">
        <span class="n">02</span>
        <div>
          <h3>تصاريح مفتوحة على فلوسك</h3>
          <p>كل مرة وافقت فيها على عقد، سيبت له تصريح سحب على توكناتك. بعض التصاريح دي من غير حد أقصى، وبتفضل سارية سنين، ومحدش قالك.</p>
        </div>
      </div>
      <div class="problem">
        <span class="n">03</span>
        <div>
          <h3>مفيش حاجة بتقولك إيه اللي يخصك</h3>
          <p>المحفظة بتوريك السلسلة زي ما هي. مش بتفصل الحقيقي من المزيف، ومش بتقولك أنهي تصريح يستاهل تلغيه الأول.</p>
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
      <p class="eyebrow">إزاي بيشتغل</p>
      <h2>ثلاث خطوات، من غير تسجيل ولا كلمة سر</h2>
    </div>
    <div class="steps">
      <div class="step">
        <span class="badge">1</span>
        <h3>الصق عنوان عام</h3>
        <p>من أي محفظة على أي شبكة مدعومة. كاشف بيقرا الشبكة من مصادر عامة، مفيش مفاتيح ولا إذن مطلوب منك.</p>
      </div>
      <div class="step">
        <span class="badge">2</span>
        <h3>كاشف يفصل الحقيقي من المزيف</h3>
        <p>التوكنات اللي عقدها مش متحقق منه وسعرها صفر بتتشال من الإجمالي، وبتتحط في تاب لوحده اسمه مشبوه.</p>
      </div>
      <div class="step">
        <span class="badge">3</span>
        <h3>اقرا النتيجة بلغتك</h3>
        <p>رصيد حقيقي، تصاريح سارية بلينك إلغاء، والرسوم اللي دفعتها فعلًا. كله في شاشة واحدة، عربي أولًا.</p>
      </div>
    </div>
  </div>
</section>
"""

FEATURES = """
<section class="block" id="features">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">بيعمل إيه</p>
      <h2>ستة حاجات، وكلها عن عنوانك إنت</h2>
    </div>
    <div class="cards">
      <article class="card">
        <span class="ico">__I_WALLET__</span>
        <h3>الرصيد الحقيقي</h3>
        <p>التوكنات المزيفة والمنتحلة بتتفصل عن الإجمالي، وبتتحط في تاب مشبوه. ومفيش صفر بيظهر مكان رقم مجهول: المجهول بيتقال عليه مجهول.</p>
      </article>
      <article class="card">
        <span class="ico">__I_KEY__</span>
        <h3>تصاريح الصرف</h3>
        <p>كل تصريح ساري على عنوانك بيتعرض. غير المحدود بيظهر بعلامة تحذير، وجنب كل تصريح لينك إلغاء. ده أكتر طريق بيتسحب بيه فلوس الناس، وهو الحاجة اللي محدش بيشوفها.</p>
      </article>
      <article class="card">
        <span class="ico">__I_BELL__</span>
        <h3>برج المراقبة</h3>
        <p>سجّل عنوان، وكاشف يفحصه على السيرفر كل ربع ساعة. تصريح جديد، توكن مشبوه، رصيد اتحرك: تنبيه على موبايلك والتطبيق مقفول، مشفّر للجهاز نفسه.</p>
      </article>
      <article class="card">
        <span class="ico">__I_SHIELD__</span>
        <h3>فحص قبل ما تبعت</h3>
        <p>العنوان الشبيه اللي بيطابق عنوانك في أول أربع حروف وآخر أربع، بيتكشف قبل ما الفلوس تخرج من إيدك.</p>
      </article>
      <article class="card">
        <span class="ico">__I_RECEIPT__</span>
        <h3>الرسوم مش تقدير</h3>
        <p>كل عملية بتظهر بالرسوم اللي دفعتها فعلًا على الشبكة، مش برقم تقريبي ولا بمتوسط.</p>
      </article>
      <article class="card">
        <span class="ico">__I_DOC__</span>
        <h3>تقرير أسبوعي بلغة عادية</h3>
        <p>مش أرقام خام. جمل بتقولك إيه اللي حصل لمحفظتك الأسبوع اللي فات، وإيه اللي محتاج انتباهك.</p>
      </article>
    </div>
  </div>
</section>
"""

SECURITY = """
<section class="block" id="security">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">الأمان</p>
      <h2>كاشف بيعمل إيه، واللي ما بيعملوش خالص</h2>
      <p class="lead">القاعدة ثابتة ومكتوبة في الكود ومتغطية باختبارات: مفيش مفاتيح، ومفيش توقيع، ومفيش اتصال بمحفظة.</p>
    </div>
    <div class="sec-grid">
      <div class="sec-col yes">
        <h3>__I_CHECK__ بيعمل</h3>
        <ul class="sec-list">
          <li>يقرا أرصدة وعمليات وتصاريح <b>عناوين عامة</b> من شبكات عامة.</li>
          <li>يسجّل عنوان في برج المراقبة ويفحصه كل ربع ساعة، ويبعت تنبيه لما يحصل تغيير.</li>
          <li>يفصل التوكنات المزيفة عن رصيدك، ويكشف العنوان الشبيه قبل الإرسال.</li>
          <li>يرجّع النتيجة بالعربي والإنجليزي، بوضع نهاري وليلي.</li>
        </ul>
      </div>
      <div class="sec-col no">
        <h3>__I_X__ ما بيعملش</h3>
        <ul class="sec-list">
          <li>ما بيطلبش <b>مفتاح خاص</b> ولا <b>عبارة استرداد</b>، ومفيش أي خانة تقبلهم.</li>
          <li>ما بيوقّعش أي معاملة، ومفيش فيه كود تشفير للمفاتيح.</li>
          <li>ما بيتصلش بمحفظة، ولا WalletConnect، ولا provider</li>
          <li>ما بيحركش فلوس: مفيش تبديل، مفيش جسر، مفيش شراء بعملة ورقية.</li>
          <li>ما بيطلبش حساب ولا إيميل ولا KYC.</li>
        </ul>
      </div>
    </div>
    <div class="callout">
      __I_LOCK__
      <div><b>لو الموقع اختفى بكرة، فلوسك زي ما هي.</b> كاشف مش بيملك أي حاجة يقدر يحركها، ومش بيعرف عنك أكتر من عنوان عام ظاهر أصلًا على السلسلة.</div>
    </div>
    <p class="data-note"><b>اللي بيتخزن فعلًا:</b> العنوان العام اللي تسجّله للمراقبة، وهاش كود المراقبة، ولقطة مختصرة من الأرصدة والتنبيهات، في تخزين السيرفر لغاية ما تلغي المراقبة أو 30 يوم من آخر قراءة. قائمة عناوينك المحفوظة بتفضل في متصفحك إنت. مفيش إيميل، مفيش اسم، مفيش رقم تليفون، مفيش IP مخزّن، ومفيش كوكيز تحليل.</p>
  </div>
</section>
"""

# rows: (network, balance, tokens, approvals, history)
CHAIN_ROWS = [
    ("Ethereum", "yes", "yes", "yes", "yes"),
    ("Base", "yes", "yes", "yes", "no"),
    ("Arbitrum", "yes", "yes", "yes", "no"),
    ("Polygon", "yes", "yes", "yes", "no"),
    ("BNB Chain", "yes", "yes", "yes", "no"),
    ("OP Mainnet", "yes", "yes", "yes", "yes"),
    ("Bitcoin", "yes", "no", "no", "yes"),
    ("Solana", "yes", "no", "no", "part:توقيعات"),
    ("Tron", "yes", "part:عدد العقود", "no", "yes"),
    ("Zcash — عناوين t", "yes", "no", "no", "part:هاشات بس"),
    ("Zcash — عناوين z المحمية", "part:مش مدعوم بالتصميم", "no", "no", "no"),
    ("Monero", "part:شكل العنوان بس", "no", "no", "no"),
]

CHAINS = """
<section class="block" id="chains">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">الشبكات</p>
      <h2>إحدى عشرة شبكة، وكل واحدة بتغطية معلنة</h2>
      <p class="lead">الأرقام اللي تحت من جدول التغطية اللي جوه التطبيق نفسه. الشبكة اللي تغطيتها ناقصة مكتوب عليها ناقصة، مش مخفية ورا رقم.</p>
    </div>
    <div class="table-wrap">
      <table>
        <caption class="sr-only">تغطية الشبكات في كاشف: الرصيد، التوكنات، تصاريح الصرف، وسجل العمليات</caption>
        <thead>
          <tr><th scope="col">الشبكة</th><th scope="col" class="c">رصيد</th><th scope="col" class="c">توكنات</th><th scope="col" class="c">تصاريح</th><th scope="col" class="c">سجل عمليات</th></tr>
        </thead>
        <tbody>
          __CHAIN_ROWS__
        </tbody>
      </table>
    </div>
    <p class="hint-row">تصاريح الصرف ERC-20 بس في النسخة دي. تصاريح الـ NFT (ApprovalForAll) لسه مش متغطية.</p>
  </div>
</section>
"""

LIMITS = """
<section class="block" id="limits">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">الحدود</p>
      <h2>الحدود مكتوبة قبل ما تسأل</h2>
      <p class="lead">أداة بتقولك حدودها بتساوي أكتر من أداة بتوعد بكل حاجة.</p>
    </div>
    <div class="sec-grid">
      <div class="sec-col no">
        <h3>__I_INFO__ حدود النسخة الحالية</h3>
        <ul class="sec-list">
          <li><b>10 عناوين</b> في الطبقة المجانية، والسبب كتابات التخزين في الخطة المجانية. لما توصل للسقف، التطبيق بيقولك السقف كام وليه، مش بيرفض بصمت.</li>
          <li><b>سجل العمليات مش متاح</b> على Base وArbitrum وPolygon وBNB، لأن مفيش فاحص عام مجاني بيغطيهم.</li>
          <li><b>تصاريح ERC-20 بس.</b> تصاريح NFT لسه مش متغطية.</li>
          <li><b>التنبيهات على آيفون</b> محتاجة iOS 16.4 أو أحدث، والتطبيق متثبت على الشاشة الرئيسية. على أندرويد والكمبيوتر بتشتغل من المتصفح.</li>
        </ul>
      </div>
      <div class="sec-col">
        <h3>__I_CLOCK__ حاجات بتتقال صريحة</h3>
        <ul class="sec-list">
          <li><b>Tron:</b> أسماء التوكنات مش متاحة من المصدر المجاني، فبنعرض عدد العقود بس.</li>
          <li><b>Zcash:</b> عناوين t بتتقرا بالكامل. عناوين z المحمية بيتقال عليها إن الرصيد مشفّر على السلسلة ومفيش مصدر عام يقدر يقراه، ومش بنحط صفر مكان رقم مجهول.</li>
          <li><b>Monero:</b> بيتحقق من شكل العنوان بس، ومش بيعرض أي أرقام.</li>
          <li><b>الأسعار</b> من ثلاث مصادر بالترتيب: CoinGecko ثم Kraken ثم Coinbase. لو السعر مش متاح، بيظهر آخر سعر معروف بوقته وعلامة «قديم»، مش صفر.</li>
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
      <p class="eyebrow">من جوه التطبيق</p>
      <h2>شاشات حقيقية، مش رسومات</h2>
    </div>
    <div class="shots">
      <figure class="shot">
        <div class="phone"><img src="assets/shots/wallet-light.png" width="430" height="940" loading="lazy" alt="شاشة المحفظة: إجمالي تقديري، وتوكنات، وقائمة تصاريح صرف بعضها غير محدود"></div>
        <figcaption>المحفظة: الرصيد الحقيقي والتصاريح</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="assets/shots/watch-light.png" width="430" height="940" loading="lazy" alt="شاشة المراقبة: تسجيل عنوان وتشغيل التنبيهات على الجهاز"></div>
        <figcaption>برج المراقبة: سجّل عنوان</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="assets/shots/wallet-stale.png" width="430" height="940" loading="lazy" alt="شاشة محفظة فيها توكن مشبوه ظاهر لوحده مع تحذير، وسعر قديم معلَّم بوقته"></div>
        <figcaption>التوكن المشبوه معزول لوحده</figcaption>
      </figure>
      <figure class="shot">
        <div class="phone"><img src="assets/shots/home-dark.png" width="430" height="940" loading="lazy" alt="الشاشة الرئيسية في الوضع الليلي"></div>
        <figcaption>الوضع الليلي</figcaption>
      </figure>
    </div>
  </div>
</section>
"""

FAQ = """
<section class="block" id="faq">
  <div class="wrap">
    <div class="block-head">
      <p class="eyebrow">أسئلة</p>
      <h2>اللي بيتسأل أكتر</h2>
    </div>
    <div class="faq">
      <details>
        <summary>محتاج أفتح حساب؟<span class="plus" aria-hidden="true"></span></summary>
        <p>لا. مفيش حساب، ولا إيميل، ولا كلمة سر. بتلصق عنوان عام وبتقرا النتيجة. المراقبة ليها كود عشوائي بيتحفظ في متصفحك، والسيرفر بيخزّن هاشه بس.</p>
      </details>
      <details>
        <summary>هيطلب مني عبارة الاسترداد؟<span class="plus" aria-hidden="true"></span></summary>
        <p>لا، ومفيش أي خانة في التطبيق تقبلها. لو حد طلب منك عبارة الاسترداد أو المفتاح الخاص باسم كاشف، ده تصيّد، والجواب إنك تقفل المحادثة.</p>
      </details>
      <details>
        <summary>كاشف يقدر يحرك فلوسي؟<span class="plus" aria-hidden="true"></span></summary>
        <p>لا. مفيش مفتاح خاص، ومفيش توقيع، ومفيش اتصال بمحفظة، ومفيش كود بيشتغل على الفلوس. أقصى حاجة بيعملها إنه يقرا ويقولك.</p>
      </details>
      <details>
        <summary>بفلوس؟<span class="plus" aria-hidden="true"></span></summary>
        <p>الطبقة المجانية بتغطي 10 عناوين وفحص كل ربع ساعة والتنبيهات والتقرير الأسبوعي. مفيش اشتراك مطلوب عشان تستخدمه، ومفيش رسوم على أي تحويل، ومفيش أي لينك بياخد عمولة.</p>
      </details>
      <details>
        <summary>إزاي أثبّته على الموبايل؟<span class="plus" aria-hidden="true"></span></summary>
        <p>افتح الرابط في المتصفح، ومن قائمة المشاركة اختار «إضافة إلى الشاشة الرئيسية». بعد كده بيفتح زي أي تطبيق، والتنبيهات بتوصلك والتطبيق مقفول. على آيفون لازم iOS 16.4 أو أحدث.</p>
      </details>
      <details>
        <summary>مين بيشوف عنواني؟<span class="plus" aria-hidden="true"></span></summary>
        <p>العنوان العام ظاهر على السلسلة أصلًا لأي حد. اللي كاشف بيعمله إنه ما يربطوش بأي هوية: مفيش إيميل ولا اسم ولا رقم. والمراقبة محمية بكود عشوائي 192 بت، والسيرفر بيخزّن هاشه بس.</p>
      </details>
      <details>
        <summary>نسيت كود المراقبة، أعمل إيه؟<span class="plus" aria-hidden="true"></span></summary>
        <p>المراقبة مش هتفتح تاني، لأن الكود هو المفتاح ومحدش يقدر يسترجعه. الغيها من التطبيق وأضف العنوان من جديد بكود جديد.</p>
      </details>
    </div>
  </div>
</section>
"""

CLOSE = """
<section class="close">
  <div class="wrap close-in">
    <p class="eyebrow">ابدأ بعنوان واحد</p>
    <h2>اعرف اللي على عنوانك قبل ما حد تاني يعرفه.</h2>
    <p class="lead">افتح كاشف في المتصفح، والصق عنوانك، واقرا النتيجة في ثانية. لو عايز التنبيهات، ثبّته على الشاشة الرئيسية.</p>
    <div class="hero-cta">
      <a class="btn btn-primary btn-lg" href="__APP__">__OPEN_APP__ __ARROW__</a>
      <a class="btn btn-ghost btn-lg" href="download/">التحميل لسطح المكتب</a>
    </div>
  </div>
</section>
"""

# ------------------------------------------------------------------ download

DL_INTRO = {
    "eyebrow": "التحميل",
    "title": "كاشف على جهازك",
    "lead": "نفس التطبيق، في غلاف مستقل لكل نظام: سطح مكتب أو أندرويد. مفيش صلاحيات زيادة: التطبيق بيقرا عنوان عام بس، زي المتصفح بالظبط.",
    "note": "التطبيق شغال من المتصفح على أي جهاز من غير أي تحميل. اللي تحت لللي عايز أيقونة على سطح المكتب.",
}

# status: "soon" = build not published yet, "live" = file exists at `file`
DL_GROUPS = [
    {
        "icon": "android",
        "title": "أندرويد",
        "meta": "apk · تثبيت مباشر على الموبايل",
        "rows": [
            {"name": "أندرويد · APK", "detail": "apk · نسخة debug", "file": "kashif-2.5.0-debug.apk", "status": "live", "size": "4.28 MB", "sha": "a4e02cf8363c55f2b3573c4837efac32b57ef62b8865089a28c6f5ce5bc99028", "url": "https://kashif-cqk.pages.dev/download/kashif-2.5.0-debug.apk"},
        ],
        "install": [
            "البناء ده موقّع بمفتاح debug، فأندرويد هيسألك تسمح بالتثبيت من مصدر غير معروف: اسمح مرة واحدة وكمّل.",
            "التطبيق شغال من المتصفح على طول من غير أي تحميل، فلو مش عايز تثبّت حاجة افتحه من البراوزر.",
        ],
    },
    {
        "icon": "apple",
        "title": "macOS",
        "meta": "dmg · موقّع مش من Apple، فالتثبيت محتاج خطوة زيادة",
        "rows": [
            {"name": "macOS · Apple silicon", "detail": "dmg · M1 وما بعده", "file": "Kashif-2.5.0-arm64.dmg", "status": "live", "size": "93.9 MB", "sha": "2266764a8f0f4b2b3f61abd51f56d72958674375b6f2530f390e43946119b528"},
            {"name": "macOS · Intel", "detail": "dmg · أجهزة إنتل", "file": "Kashif-2.5.0-x64.dmg", "status": "live", "size": "98.3 MB", "sha": "51adf787f53d0904ae991e822c8c5547c0c499ad57e916315a0c47987d15e325"},
        ],
        "install": [
            "افتح ملف dmg واسحب كاشف لمجلد التطبيقات.",
            "أول فتح: كليك يمين على الأيقونة ← فتح، لأن البناء مش موقّع بشهادة Apple.",
        ],
    },
    {
        "icon": "windows",
        "title": "ويندوز",
        "meta": "exe · ويندوز 10 و11، معمارية x64",
        "rows": [
            {"name": "ويندوز · x64", "detail": "exe · ويندوز 10 و11", "file": "Kashif.Setup.2.5.0.exe", "status": "live", "size": "77.6 MB", "sha": "96014a0f5406ad771a2cf533be2183709b29c6255868a8c1ac1b924522f2ed3f"},
        ],
        "install": [
            "شغّل ملف التثبيت. بيتثبت لحسابك، ومش محتاج صلاحيات مدير.",
            "لو ظهر SmartScreen: المزيد من المعلومات ← تشغيل على أي حال، لأن البناء مش موقّع رقميًا.",
        ],
    },
    {
        "icon": "linux",
        "title": "لينكس · AppImage",
        "meta": "AppImage · أي توزيعة، من غير تثبيت",
        "rows": [
            {"name": "لينكس · AppImage، x64", "detail": "AppImage · أي توزيعة", "file": "Kashif-2.5.0.AppImage", "status": "live", "size": "103 MB", "sha": "0334285af663e452af441fe3f41cc11531c42c2b734bfe0e00b44123a78090d2"},
            {"name": "لينكس · AppImage، Arm", "detail": "AppImage · أي توزيعة", "file": "Kashif-2.5.0-arm64.AppImage", "status": "soon"},
        ],
        "install": [
            "خليه قابل للتنفيذ: <span class=\"mono\">chmod +x Kashif-*.AppImage</span>",
            "شغّله بالدبل كليك، أو من الترمنال <span class=\"mono\">./Kashif-2.5.0.AppImage</span>",
            "البناء مش موقّع رقميًا، فأول تشغيل ممكن النظام ينبهك إنه من مصدر غير موثوق.",
        ],
    },
    {
        "icon": "linux",
        "title": "لينكس · deb",
        "meta": "deb · دبيان وأوبونتو",
        "rows": [
            {"name": "دبيان وأوبونتو · x64", "detail": "deb", "file": "kashif-desktop_2.5.0_amd64.deb", "status": "live", "size": "71.7 MB", "sha": "59066be08e7d9b3ecd4722130772f1e495dbe70c90c25f49962059719c3d80c1"},
            {"name": "دبيان وأوبونتو · Arm", "detail": "deb", "file": "kashif_2.5.0_arm64.deb", "status": "soon"},
        ],
        "install": [
            "<span class=\"mono\">sudo apt install ./kashif-desktop_2.5.0_amd64.deb</span>",
            "بعد كده التطبيق بيتحدث من مدير الحزم زي أي برنامج تاني.",
            "البناء مش موقّع رقميًا، فأول تشغيل ممكن النظام ينبهك إنه من مصدر غير موثوق.",
        ],
    },
]

DL_FOOT = {
    "status_title": "حالة البناء",
    "status_body": "خمس نسخ متاحة للتحميل دلوقتي: أندرويد، وmacOS (Apple silicon و Intel)، وويندوز x64، ولينكس x64 (AppImage و deb). صفوف لينكس Arm بس هي اللي لسه في الطريق، ومفيش زرار تحميل بيوَدّي لملف مش موجود. ولو مش عايز تحمّل أي حاجة، التطبيق شغال من المتصفح على طول.",
    "versions_title": "التحقق من الملف",
    "versions_body": "تحت كل زرار تحميل مكتوبة بصمة SHA-256 للملف، وهي المرجع: قارنها قبل التثبيت. بصمات ويندوز ولينكس x64 موجودة كمان في SHA256SUMS.txt على صفحة الإصدار، لكن نسختي macOS مش مذكورين في الملف ده، فاعتمد على البصمة المكتوبة على الصفحة دي. ملاحظة صغيرة: جوه الملف اسم نسخة ويندوز مكتوب بمسافات (Kashif Setup 2.5.0.exe) بدل النقط، وهو نفس الملف بالظبط.",
    "back": "رجوع للصفحة الرئيسية",
}



PRIVACY = {
    "eyebrow": "الخصوصية",
    "title": "سياسة الخصوصية",
    "desc": "إيه اللي كاشف بيشوفه، وإيه اللي بيخزنه، وإيه اللي بيتبعت لمين. مفيش حساب، مفيش إيميل، مفيش تتبّع.",
    "updated": "آخر تحديث: 12 ديسمبر 2026",
    "body": """
<h2>الخلاصة في سطرين</h2>
<p>كاشف بيقرا بيانات عامة من البلوكشين. مفيش حساب، مفيش إيميل، مفيش اسم، مفيش كوكيز، مفيش أدوات تتبّع، ومفيش إعلانات. اللي بتديهولنا هو عنوان محفظة عام، وده أصلاً بيانات مكشوفة على السلسلة.</p>

<h2>إيه اللي إحنا مش بنجمعه</h2>
<ul>
  <li>مفيش تسجيل ولا حساب ولا كلمة سر.</li>
  <li>مفيش اسم ولا إيميل ولا رقم تليفون.</li>
  <li>مفيش كوكيز ولا أدوات تحليل ولا بيكسلات تتبّع، لا في التطبيق ولا في الموقع ده.</li>
  <li>مفيش مفاتيح خاصة ولا عبارات استرداد ولا توقيع ولا اتصال بمحفظتك. كاشف مبيطلبهمش أصلاً.</li>
  <li>مفيش بيع بيانات ولا مشاركة لأغراض إعلانية ولا بناء ملف تعريف عنك.</li>
</ul>

<h2>اللي بيتخزن على جهازك</h2>
<p>التطبيق بيحفظ حاجات صغيرة في متصفحك، في مساحة التخزين المحلية اللي اسمها localStorage، عشان يشتغل من غير حساب:</p>
<ul>
  <li>الوضع الليلي أو النهاري اللي اخترته.</li>
  <li>آخر عنوان فتحته.</li>
  <li>قائمة المراقبة: العناوين اللي سجلتها، وكود المراقبة الخاص بكل عنوان، وهو المفتاح الوحيد اللي بيفتحها.</li>
  <li>العناوين اللي حفظتها لفحص العنوان الشبيه قبل الإرسال.</li>
</ul>
<p>الحاجات دي بتفضل على جهازك. مسح بيانات الموقع من المتصفح بيمسحها كلها.</p>

<h2>لما تفتح عنوان</h2>
<p>العنوان بيتبعت من متصفحك لخدمة كاشف على Cloudflare، والخدمة بتسأل مصادر بيانات عامة ومجانية عن الرصيد والتوكنات والتصاريح والعمليات والأسعار: عُقد JSON-RPC عامة، وBlockscout، وmempool.space، وعقدة Solana العامة، وTronGrid، ومصادر الأسعار CoinGecko وKraken وCoinbase. يعني العنوان اللي بتسأل عنه بيوصل للمصادر دي زي أي استعلام عام على السلسلة. إحنا مش بنبعت معاه أي حاجة تخصك.</p>
<p>زي أي موقع على الإنترنت، مزوّد الاستضافة (Cloudflare) بيسجل بيانات الطلب المعتادة (وقت الطلب، وعنوان IP، ونوع المتصفح) لتوصيل الخدمة والحماية من الإساءة، وده وفق سياساتهم.</p>

<h2>برج المراقبة</h2>
<p>لو سجلت عنوان في المراقبة، الخدمة بتحفظ على سيرفراتها: العنوان نفسه، وصورة من حالته (الأرصدة والتصاريح) عشان تعرف تلاحظ التغيير، والتنبيهات اللي اتولدت. التخزين ده مربوط بكود مراقبة عشوائي، وهو المفتاح الوحيد اللي يوصل للسجل ده. مفيش ربط بينه وبين أي حساب أو شخص.</p>
<ul>
  <li>الحد الأقصى 60 تنبيه لكل عنوان، والأقدم بيتشال.</li>
  <li>العنوان اللي مفيش عليه نشاط لمدة 30 يوم بيتحذف تلقائيًا.</li>
  <li>تقدر تحذف المراقبة في أي وقت من التطبيق، وبعدها السجل بيتشال من السيرفر.</li>
</ul>

<h2>التنبيهات على الموبايل</h2>
<p>التنبيهات اختيارية وبتشتغل بس لو وافقت عليها. لما توافق، المتصفح بيدي كاشف عنوان إرسال خاص بالجهاز (push endpoint) ومعاه مفتاحين للتشفير، وبيتخزّنوا مع سجل المراقبة عشان الخدمة تقدر تبعت التنبيه. التنبيه نفسه بيتبعت عن طريق خدمة التنبيهات بتاعة متصفحك (جوجل أو موزيلا أو آبل أو مايكروسوفت) وهي اللي بتوصّله للجهاز. تقدر توقفها من التطبيق أو من إعدادات المتصفح في أي وقت.</p>

<h2>الأطفال</h2>
<p>كاشف مش موجه للأطفال، ومفيش فيه حسابات ولا محتوى مخصص لأي فئة عمرية، ومش بيجمع أي بيانات شخصية من أي حد.</p>

<h2>التغييرات على السياسة</h2>
<p>لو الكلام ده اتغير، بنحدّث التاريخ اللي فوق ونكتب التغيير في نفس الصفحة. النسخة المنشورة هنا هي النافذة.</p>

<h2>التواصل</h2>
<p>أي سؤال عن الخصوصية، أو طلب حذف، اكتبه في مشكلات المستودع العام: <a href="https://github.com/amrhamdy3/kashif-releases/issues" rel="noopener">github.com/amrhamdy3/kashif-releases/issues</a>.</p>
""",
}
