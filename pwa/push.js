/* كاشف / Kashif — Web Push on this device.
 *
 * Account-free, like the rest of the app: the browser's push subscription is
 * registered against a watch with that watch's token, and nothing else. There
 * is no account, no email, no phone number.
 *
 * This file is self-contained on purpose: it renders its own control inside the
 * watch panel, so restyling the app does not have to touch it. The app only has
 * to call KashifPush.sync() after adding a watch, KashifPush.forget(id) after
 * removing one, and KashifPush.setLang(lang) when the language changes.
 */
(() => {
  const API = () => (window.WALLET_API_BASE || '').replace(/\/+$/, '');
  const L = (ar, en) => (localStorage.getItem('kashif.lang') === 'en' ? en : ar);

  function read(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  }

  const watches = () => read('kashif.watches', []);
  const registered = () => read('kashif.push.watches', {});

  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }
  function isIos() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function standalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }

  function b64uToBytes(text) {
    const clean = String(text).replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean.length % 4 ? clean + '='.repeat(4 - (clean.length % 4)) : clean;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function ready() {
    // A browser where the worker never activates must not leave the button
    // stuck on "working": give it a few seconds and then report no support.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
    const registration = await Promise.race([navigator.serviceWorker.ready, timeout]);
    if (!registration) throw new Error('service worker is not active');
    return registration;
  }

  async function currentSubscription() {
    try {
      const reg = await ready();
      return await reg.pushManager.getSubscription();
    } catch {
      return null;
    }
  }

  async function post(path, body) {
    const res = await fetch(`${API()}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const error = new Error(data?.error?.message || `${path} failed (${res.status})`);
      error.status = res.status;
      throw error;
    }
    return data;
  }

  /** Registers this device for every watch saved in this browser. */
  async function registerAll(subscription) {
    const list = watches().filter((entry) => entry.id && entry.token);
    const done = registered();
    let count = 0;
    for (const entry of list) {
      try {
        await post('/v1/push/subscribe', {
          watch_id: entry.id,
          token: entry.token,
          lang: localStorage.getItem('kashif.lang') === 'en' ? 'en' : 'ar',
          subscription: subscription.toJSON ? subscription.toJSON() : subscription,
        });
        done[entry.id] = true;
        count += 1;
      } catch (err) {
        // A watch that was removed on the server is not a reason to fail the rest.
        if (err.status === 404) delete done[entry.id];
        else throw err;
      }
    }
    write('kashif.push.watches', done);
    write('kashif.push.lang', localStorage.getItem('kashif.lang') || 'ar');
    return count;
  }

  async function enable() {
    if (!supported()) {
      throw new Error(L('المتصفح ده مش بيدعم التنبيهات.', 'This browser does not support notifications.'));
    }
    if (isIos() && !standalone()) {
      throw new Error(L(
        'على الآيفون: ضيف كاشف للشاشة الرئيسية الأول (مشاركة ← إضافة للشاشة الرئيسية)، وبعدها افتحه من الأيقونة وشغّل التنبيهات.',
        'On iPhone: add Kashif to the Home Screen first (Share, then Add to Home Screen), open it from that icon, and turn alerts on there.'));
    }
    if (!API()) {
      throw new Error(L('لسه محتاج رابط الـ API في config.js.', 'Set the API URL in config.js first.'));
    }
    if (!watches().length) {
      throw new Error(L('مفيش عناوين مراقبة لسه. أضف عنوان الأول وبعدها شغّل التنبيهات.', 'No watched addresses yet. Add one first, then turn alerts on.'));
    }

    const keyRes = await fetch(`${API()}/v1/push/key`);
    const key = await keyRes.json().catch(() => ({}));
    if (!keyRes.ok || !key.ok || !key.public_key) {
      throw new Error(key?.error?.message || L('السيرفر مش مفعّل عليه التنبيهات.', 'Alerts are not enabled on this server.'));
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(L('المتصفح رفض الإذن. تقدر تسمح بالتنبيهات من إعدادات الموقع.', 'Permission was refused. You can allow notifications in the site settings.'));
    }

    const reg = await ready();
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64uToBytes(key.public_key),
      });
    }
    const count = await registerAll(subscription);
    if (!count) throw new Error(L('مفيش مراقبة اتسجلت. أضف عنوان وأعد المحاولة.', 'Nothing was registered. Add a watch and try again.'));
    return subscription;
  }

  async function disable() {
    const subscription = await currentSubscription();
    const list = watches().filter((entry) => entry.id && entry.token);
    if (subscription && API()) {
      for (const entry of list) {
        try {
          await post('/v1/push/unsubscribe', {
            watch_id: entry.id,
            token: entry.token,
            endpoint: subscription.endpoint,
          });
        } catch { /* the watch may be gone already; the server drops its devices with it */ }
      }
      await subscription.unsubscribe().catch(() => {});
    }
    write('kashif.push.watches', {});
  }

  /** Called after a watch is added: this device follows the new watch too. */
  async function sync() {
    const subscription = await currentSubscription();
    if (!subscription || !API() || !watches().length) return;
    if (Notification.permission !== 'granted') return;
    try { await registerAll(subscription); } catch { /* keep the UI quiet on a background sync */ }
  }

  /** Called after a watch is removed: the server deletes its devices with it. */
  function forget(id) {
    const done = registered();
    if (done[id]) {
      delete done[id];
      write('kashif.push.watches', done);
    }
  }

  /** Re-registers only when the language actually changed (one KV write). */
  async function setLang() {
    const subscription = await currentSubscription();
    if (!subscription || !API()) return;
    const now = localStorage.getItem('kashif.lang') || 'ar';
    if (read('kashif.push.lang', null) === now) return;
    try { await registerAll(subscription); } catch { /* a language change is not worth an error message */ }
  }

  /* ------------------------------------------------------------------ UI */

  function mount() {
    const view = document.getElementById('view-watch');
    if (!view || document.getElementById('push-panel')) return;

    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.id = 'push-panel';
    panel.innerHTML = `
      <h2>${L('التنبيهات على الجهاز ده', 'Alerts on this device')}</h2>
      <p class="hint" id="push-hint"></p>
      <div class="row">
        <button id="push-toggle" class="ghost" type="button"></button>
      </div>
      <p class="hint" id="push-status" role="status"></p>`;

    const anchor = view.querySelector('.panel');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    else view.appendChild(panel);

    document.getElementById('push-toggle').addEventListener('click', toggle);
    paint();
  }

  async function paint() {
    const button = document.getElementById('push-toggle');
    const hint = document.getElementById('push-hint');
    const status = document.getElementById('push-status');
    if (!button || !hint) return;

    hint.textContent = L(
      'كاشف يفحص عنوانك كل ربع ساعة على السيرفر. من غير تنبيهات، لازم تفتح التطبيق عشان تشوف اللي حصل. لو شغّلتهم هنا، التنبيه يوصلك والتطبيق مقفول — من غير حساب ولا إيميل، والاشتراك مربوط بالمراقبة نفسها.',
      'Kashif checks your address every 15 minutes on the server. Without alerts you have to open the app to see what happened. Turn them on and the alert reaches you with the app closed: no account, no email, and the subscription is tied to the watch itself.');

    const subscription = await currentSubscription();
    if (subscription) {
      button.textContent = L('اقفل التنبيهات على الجهاز ده', 'Turn alerts off on this device');
      button.dataset.on = '1';
      status.textContent = L('التنبيهات شغالة على الجهاز ده.', 'Alerts are on for this device.');
    } else {
      button.textContent = L('شغّل التنبيهات', 'Turn alerts on');
      button.dataset.on = '';
      status.textContent = supported()
        ? (isIos() && !standalone() ? L('على الآيفون لازم تضيف كاشف للشاشة الرئيسية الأول.', 'On iPhone, add Kashif to the Home Screen first.') : '')
        : L('المتصفح ده مش بيدعم التنبيهات.', 'This browser does not support notifications.');
    }
  }

  let busy = false;
  async function toggle() {
    if (busy) return;
    busy = true;
    const button = document.getElementById('push-toggle');
    const status = document.getElementById('push-status');
    const wasOn = button?.dataset.on === '1';
    if (button) button.disabled = true;
    if (status) status.textContent = L('بجهّز…', 'Working…');
    try {
      if (wasOn) {
        await disable();
        if (status) status.textContent = L('التنبيهات اتقفلت على الجهاز ده.', 'Alerts are off for this device.');
      } else {
        await enable();
        if (status) status.textContent = L('تمام. أول تنبيه هيوصلك لما يحصل تغيير على أي عنوان بتراقبه.', 'Done. The first alert arrives when something changes on a watched address.');
      }
    } catch (err) {
      if (status) status.textContent = err.message;
    } finally {
      busy = false;
      if (button) button.disabled = false;
      await paint();
    }
  }

  window.KashifPush = { supported, enable, disable, sync, forget, setLang, paint, toggle, mount, currentSubscription };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
