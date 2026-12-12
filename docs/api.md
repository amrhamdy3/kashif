# مرجع الـ API — كاشف

الأساس: `https://kashif.<subdomain>.workers.dev`
كل القراءات `GET`. الكتابة الوحيدة: تسجيل مراقبة (`POST /v1/watch`) وإلغاؤها (`DELETE`)، ومحتواها عنوان عام.

## GET /health

```json
{ "ok": true, "service": "kashif-api", "version": "2.4.2", "read_only": true,
  "features": ["balances", "token-discovery", "suspicious-token-flags", "erc20-approvals", "fees", "watchtower", "address-poisoning-check", "web-push"],
  "watch_limits": { "maxWatches": 10, "perRun": 3, "maxAlerts": 60, "maxChains": 6, "inactivityDays": 30 },
  "push": { "configured": true, "public_key": "B…", "max_devices_per_watch": 5, "ttl_seconds": 900 } }
```

## GET /v1/chains
الشبكات المدعومة، عملاتها، نوع العنوان، وهل سجل العمليات متاح.

## GET /v1/wallet/{address} · GET /v1/wallet?address=

| باراميتر | الافتراضي | ملاحظات |
| --- | --- | --- |
| `chains` | كل الشبكات المطابقة لنوع العنوان | بحد أقصى 9 |
| `limit` | 10 | عمليات لكل شبكة، أقصى 25 |
| `usd` | مفعّل | `usd=0` يوقف التسعير |

لكل شبكة: `native` (رصيد + سعر)، `tokens[]` مع `verified` / `suspicious` / `unverified` و`reasons`، `approvals` (سارية فقط، مع `unlimited`)، `fees` (مجموع رسوم آخر العمليات)، `history`، `nonce`.

في الجذر: `total_usd_estimate` (المؤكد والمسعّر بس)، `unpriced_token_count`، `alerts[]` بثنائي اللغة (`message_ar` / `message_en`).

## GET /v1/tx/{chain}/{address} · GET /v1/tx?chain=&address=
سجل العمليات لشبكة واحدة، كاش 30 ثانية.

## GET /v1/check — فحص قبل الإرسال

| باراميتر | إلزامي | ملاحظات |
| --- | --- | --- |
| `address` | ✅ | العنوان اللي هتبعت عليه |
| `compare` | لا | عناوينك الموثوقة، مفصولة بفواصل (حتى 10) |
| `chain` | لا | افتراضي ethereum لعناوين EVM |

الرد: `risk` (`low` / `medium` / `high`)، `verdict_ar`، `verdict_en`، `reasons[]`، و`checks` (`balance`, `nonce`, `is_contract`).

أسباب محتملة: `address_poisoning` (أول وآخر حروف زي عنوان محفوظ عندك)، `is_contract`، `unused_address`، `known_contact`، `no_reference`.

## POST /v1/watch

```json
{ "address": "0x…", "chains": ["ethereum"] }
```

يرجّع `201` مع `watch.id` و`watch.token`. **الكود ده هو المفتاح الوحيد** — السيرفر بيخزّن هاش منه. حد التسجيل: 6 في الساعة لكل IP، وسقف 10 عناوين.

## GET /v1/watch/{id}?token=…
حالة المراقبة: آخر فحص، عدد الفحوصات، الأرصدة المختصرة، وكل التنبيهات.

## GET /v1/watch/{id}/report?token=&lang=ar|en
تقرير أسبوعي نصي بلغة عادية: الأرصدة، التنبيهات الخطيرة، والخطوة الجاية.

## DELETE /v1/watch/{id}?token=…
حذف فوري للسجل، وبيشيل معاه كل أجهزة التنبيهات المربوطة بالمراقبة دي.

## التنبيهات (Web Push) — من v2.4.0

### GET /v1/push/key
```json
{ "ok": true, "public_key": "B…", "ttl_seconds": 900, "max_devices": 5 }
```
المفتاح اللي المتصفح بيستخدمه كـ `applicationServerKey` في `pushManager.subscribe`. لو المفاتيح مش مضبوطة على السيرفر: `503 push_not_configured`.

### POST /v1/push/subscribe
```json
{ "watch_id": "w_…", "token": "…", "lang": "ar",
  "subscription": { "endpoint": "https://fcm.googleapis.com/fcm/send/…",
                    "keys": { "p256dh": "B…", "auth": "…" } } }
```
- `token` هو كود المراقبة نفسه؛ غلطه بيرجّع `404 watch_not_found` ومش بيكتب حاجة.
- نفس الجهاز تاني: بيتحدّث مش بيتكرر (نفس `device_id`).
- سقف 5 أجهزة لكل مراقبة (`429 push_device_limit`)، و20 تسجيل في الساعة لكل IP.
- `endpoint` لازم يكون خدمة دفع معروفة (FCM، Mozilla، Apple، WNS) — غير كده `400 push_bad_endpoint`.

### POST /v1/push/unsubscribe
```json
{ "watch_id": "w_…", "token": "…", "endpoint": "https://fcm.googleapis.com/fcm/send/…" }
```
بيرجّع `{ ok, removed, devices }`. الإلغاء المتكرر مش خطأ (`removed: false`).

التفاصيل الكاملة والتكلفة: `docs/push.md`.

## الأخطاء

| الكود | الحالة | المعنى |
| --- | --- | --- |
| `bad_address` / `wrong_chain_kind` / `unknown_chain` | 400 | عنوان أو شبكة مش مطابقة |
| `unauthorized` | 401 | مفتاح ناقص (لو `API_KEY` مضبوط) |
| `missing_token` | 401 | مسار المراقبة محتاج `?token=` — كود المراقبة هو المفتاح الوحيد |
| `missing_watch` | 400 | ناقص `watch_id` أو `token` في تسجيل التنبيهات أو إلغائها |
| `watch_not_found` | 404 | مفيش مراقبة بالكود ده |
| `rate_limited` / `watch_limit` | 429 | تعدّيت الحد |
| `watch_not_configured` | 503 | الـ KV مش مربوط على النشرة دي |
| `push_not_configured` | 503 | مفاتيح VAPID مش مضبوطة على السيرفر |
| `push_bad_endpoint` / `push_bad_subscription` | 400 | endpoint مش خدمة دفع معروفة، أو مفاتيح الاشتراك ناقصة |
| `push_device_limit` | 429 | المراقبة وصلت سقف 5 أجهزة |
| `method_not_allowed` | 405 | غير GET (أو POST/DELETE على مسار المراقبة) |


## Zcash وMonero (من v2.3.0)

`GET /v1/wallet/t1...` — عنوان شفاف: `native.balance` و`received` و`tx_count`، و`history.items[]` فيه **هاش كل عملية** (المبالغ مش مفكوكة في النسخة دي) و`note`.

`GET /v1/wallet/zs1...` — عنوان محمي: `shielded: true`, `viewable: false`, `native.balance: null`، و`note_ar` / `note_en` بيشرحوا إن الرصيد مشفّر ومفيش مصدر عام يقدر يقراه. مفيش أي طلب للمصدر بيتعمل.

`GET /v1/wallet/4...` — Monero: `address_valid: true`, `integrated` (للعناوين المدمجة), `viewable: false`, `native.balance: null`, و`note_ar` / `note_en` بيشرحوا مفتاح العرض والحدود.

في كل الحالات: `balance: null` معناها "مش معروف"، مش صفر. و`total_usd_estimate` بيسيب أي شبكة مش مقروءة بره الحساب.

## تبديل RPC والأسعار

`GET /v1/chains` بيرجّع `rpc_endpoints` لكل شبكة EVM (4 على الأقل). لو كلهم فشلوا، الشبكة بتظهر في `errors[]` برسالة واحدة زي `all 4 RPC endpoints for ethereum failed (last: upstream 429 via ethereum-rpc.publicnode.com)` — من غير ما تسقّط باقي الرد. الأسعار: CoinGecko ثم Kraken ثم Coinbase، وأي عملة مش متسعّرة بترجع `null`.


## الأسعار وحالة قدمها (من v2.4.1)

كل رد فيه `prices` (قيمة كل عملة) و`price_meta` لكل عملة:

```json
"prices": { "ethereum": 1450.65 },
"price_meta": { "ethereum": { "at": "2026-12-11T12:05:00.000Z", "stale": true, "source": "coingecko" } },
"stale_prices": true
```

- المصادر بالترتيب: CoinGecko ثم Kraken ثم Coinbase، كل واحد بمهلة 4 ثواني ومحاولة إعادة واحدة.
- السعر الطازج (أقل من 5 دقايق) بيستخدم زي ما هو و`stale: false`.
- لو كل المصادر فشلت، بيرجع **آخر سعر اتشاف فعلًا** مع وقته و`stale: true` بدل `null`، والتطبيق بيكتب "سعر قديم" وجنبه الوقت.
- `null` بيحصل بس لما مفيش أي سعر سابق (أول تشغيل والمصادر كلها فاشلة)، وساعتها `at: null` و`source: null`.
- `PRICE_FRESH_MS` متغير بيئة اختياري لتغيير مدة "طازج" (افتراضي 300000).


## الأداء (من v2.4.2)

- **قراءة التوكنات والتصاريح بقت دفعة واحدة**: كل أرصدة التوكنات (وكل تأكيدات `allowance`) بتتبعت في طلب JSON-RPC واحد مجمّع لكل شبكة، بدل عشرات الطلبات المنفصلة.
- **المراحل الثلاث متوازية**: (1) رصيد الشبكة + سجل التحويلات + سجل التصاريح في نفس اللحظة، (2) قراءات التوكنات المجمّعة + سجل العمليات، ثم التركيب. كل مصدر بطيء محدود بـ6 ثواني وبيرجع بديل بدل ما يعلّق الرد.
- **الأسعار بتبدأ مع الشبكات مش بعدها**: `getPrices` بيتنادى قبل ما ننتظر قراءات الشبكات، فمصادر الأسعار مش بتتأخر وتفشل بسبب شبكة بطيئة.
- **User-Agent وصفي** على كل طلب خارجي: `Kashif/2.4.2 (read-only wallet inspector; +https://github.com/amrhamdy3/amrhamdy)`. CoinGecko بيرفض Cloudflare بدون User-Agent (403).
- قياس فعلي على `vitalik.eth` (39 توكن، 12 تصريح): من ~12.7 ثانية لـ**1.8 ثانية** في أول طلب، و**1.2 ثانية** بعدها. ست شبكات EVM مع بعض: **2.8 ثانية**.
- `?debug=1` بيرجّع `timings` لكل مرحلة ولكل شبكة (عدد المرشحين، التوكنات، زمن كل مرحلة).
