# كاشف — التغليف لكل منصة

كل المنصات بتتبني من **نفس كود الـ PWA** في `pwa/`. مفيش نسخة تانية من الواجهة، ومفيش منطق مكرر: السكربت `packaging/capacitor/sync-web.mjs` بينسخ `pwa/` جوه كل غلاف، وبيحقن رابط الـ API لو `KASHIF_API_BASE` متظبط.

قاعدة الأمان زي ما هي: مفيش مفاتيح، مفيش توقيع، ومفيش أي صلاحية زيادة للأغلفة.

## الحالة الفعلية للأرتيفاكتس

| المنصة | الأرتيفاكت | اتبنى فين | موجود دلوقتي؟ |
| --- | --- | --- | --- |
| Android | `kashif-2.5.0-debug.apk` (4 MB، موقّع بمفتاح debug) | اتبنى محليًا هنا | ✅ موجود، ومترفع على ريبو التنزيلات |
| Linux | `Kashif-2.5.0.AppImage` (108 MB) | اتبنى محليًا هنا | ✅ موجود |
| Windows | `.exe` (NSIS + portable) | GitHub Actions على `windows-latest` | ⚙️ متظبط، محتاج تشغيل الـ workflow |
| macOS | `.dmg` + `.zip` غير موقّعين | GitHub Actions على `macos-14` | ⚙️ متظبط، محتاج تشغيل الـ workflow |
| iOS | مشروع Capacitor + بناء Simulator غير موقّع | GitHub Actions على `macos-14` | ⚙️ متظبط؛ **IPA حقيقي مستحيل** بدون ماك وحساب Apple مدفوع |

**ملاحظة مهمة عن iOS:** أي IPA قابل للتركيب محتاج حساب Apple Developer (99 دولار/سنة)، وشهادة توزيع، وبروفايل توفير فيه UDIDs الأجهزة، وتوقيع كود. مفيش أي حاجة من دي ممكنة من غير الماك والحساب، ومفيش أي خطوة في الـ workflow بتوقّع أو بتنشر.

## بناء محلي

```bash
# مرة واحدة
cd packaging/capacitor && npm install
cd ../electron && npm install

# نسخ الواجهة + حقن رابط الـ API
KASHIF_API_BASE=https://kashif.<subdomain>.workers.dev npm run sync-web --prefix packaging/capacitor

# أندرويد (محتاج JDK 21 + Android SDK + Gradle)
cd packaging/capacitor && npx cap sync android
cd android && ./gradlew assembleDebug
# الناتج: app/build/outputs/apk/debug/app-debug.apk

# لينكس
cd packaging/electron && npm run build:linux
# الناتج: dist/Kashif-2.5.0.AppImage

# وندوز (لازم تشتغل على وندوز أو wine)
npm run build:win
```

## رابط الـ API

الواجهة بتقرا رابط الـ API من `pwa/config.js` بس، ومفيش خانة في التطبيق لتغييره وقت التشغيل. الرابط الحالي متسجّل في `config.js`، و`sync-web` بيستبدله باللي في `KASHIF_API_BASE` وقت البناء. لو المتغير ده فاضي، `sync-web` بيسيب الرابط اللي في `config.js` زي ما هو — عشان مايتلغيش رابط شغال بالغلط.

## الـ workflows

| الملف | بيعمل إيه | الأرتيفاكت |
| --- | --- | --- |
| `.github/workflows/release-desktop.yml` | مصفوفة Linux/Windows/macOS + electron-builder + نشر الأرتيفاكتس | حزم سطح المكتب |
| `.github/workflows/build-macos.yml` | بناء macOS على `macos-latest` (مش بوابة نشر) | حزم macOS للتجربة |
| `.github/workflows/build-linux-arm64.yml` | بناء Linux arm64 على `ubuntu-24.04-arm` (مش بوابة نشر) | AppImage وdeb لـ arm64 |
| `.github/workflows/attach-apk.yml` | يدوي فقط: بينزّل الـ APK، بيتأكد من الـ sha256، وبيرفعه على `kashif-releases` | `kashif-<version>-debug.apk` |
| `.github/workflows/android-release.yml` | يدوي فقط: `bundleRelease` موقّع → AAB جاهز لـ Google Play | `kashif-<version>-release-aab` |

كل الـ workflows بتشتغل على push لـ `main` (أو يدويًا من `workflow_dispatch`) ما عدا الاتنين الأخيرين، وبيعتمدوا على متغير ريبو اسمه `KASHIF_API_BASE` (Settings → Variables). لو ناقص، بيطلع تحذير والتطبيق بيطلب الرابط عند أول تشغيل.

### اللي محتاجه `android-release.yml`

أربع أسرار في Settings → Secrets and variables → Actions:

| السر | إيه هو |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | الـ keystore (`.jks`) مشفّر base64 |
| `ANDROID_KEYSTORE_PASSWORD` | باسورد الـ keystore |
| `ANDROID_KEY_ALIAS` | اسم المفتاح جوه الـ keystore (افتراضي `kashif`) |
| `ANDROID_KEY_PASSWORD` | باسورد المفتاح |

الـ workflow بيكتب الـ keystore في `RUNNER_TEMP` وبيمسحه في خطوة `always()`، وبيرفض يبني لو `ANDROID_KEYSTORE_BASE64` ناقص. **المشروع ده لسه ما اتبناش ولا مرة**: مفيش Android SDK في البيئة اللي اتجهّز فيها، فأول بناء حقيقي هو أول تحقق. وبيستهدف API 36 مع AGP 8.9.1 وGradle 8.11.1، وده أحدث من اللي اتبنى بيه الـ APK المنشور (AGP 8.7.2)، يعني أول AAB مش هي طبق الأصل من الـ APK اللي على الموقع.

## صلاحيات الأغلفة

- **Android**: صلاحية `INTERNET` بس. مفيش تخزين خارجي، مفيش كاميرا، مفيش جهات اتصال.
- **Electron**: `nodeIntegration: false`، `contextIsolation: true`، `sandbox: true`، وممنوع التنقل لأي مكان بره ملفات التطبيق. أي لينك خارجي بيتفتح في المتصفح.
- **iOS**: الـ WKWebView بملفات محلية بس، من غير وصول للكاميرا أو الموقع.

## ملاحظة عن الحجم

الـ AppImage 108 MB لأن Electron نفسه جوّاه. الـ APK 4 MB لأن Capacitor بيستخدم WebView النظام. لو الحجم مهم، Tauri بيدي ~5-10 MB على لينكس/وندوز بس محتاج Rust في البناء، وده مش متاح في البيئة اللي اتبنى فيها المشروع.
