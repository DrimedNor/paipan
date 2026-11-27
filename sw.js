/* 八字排盘 Service Worker · 支持添加到桌面（PWA）
   🔑 GitHub Pages 部署在 /paipan/ 子路径 ⇒ 所有路径基于 SW scope 解析，不硬编码根路径。
   策略：核心 shell 预缓存（含历法引擎 lunar.js 435KB，保证离线可排盘）；
         同源资源 stale-while-revalidate；HTML 走 network-first 保证更新。 */
var CACHE = 'paipan-shell-v1';
var SCOPE = self.registration.scope;              // 例如 https://drimednor.github.io/paipan/
var SCOPE_PATH = new URL(SCOPE).pathname;         // 例如 /paipan/（用于导航请求判断）
var SHELL = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'manifest.json',
  SCOPE + 'css/style.css',
  SCOPE + 'js/vendor/lunar.js',
  SCOPE + 'js/app.js',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png',
  SCOPE + 'icons/icon-maskable-512.png',
  SCOPE + 'icons/apple-touch-icon-180.png',
  SCOPE + 'js/engine/constants.js', SCOPE + 'js/engine/ganzhi.js',
  SCOPE + 'js/engine/wuxing.js', SCOPE + 'js/engine/shishen.js',
  SCOPE + 'js/engine/hiddenGan.js', SCOPE + 'js/engine/nayin.js',
  SCOPE + 'js/engine/xunkong.js', SCOPE + 'js/engine/changsheng.js',
  SCOPE + 'js/engine/tigerDun.js', SCOPE + 'js/engine/solarTime.js',
  SCOPE + 'js/engine/rules.js', SCOPE + 'js/engine/daYun.js',
  SCOPE + 'js/engine/chart.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // 逐个 add，容忍个别资源 404 不阻断整体安装（容错优于全失败）
      return Promise.all(SHELL.map(function (u) {
        return c.add(u).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 跨域不拦截

  // HTML 导航：network-first，离线回退缓存（保证版本更新）
  if (req.mode === 'navigate' || url.pathname === SCOPE_PATH ||
      /\/index\.html$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(SCOPE + 'index.html', copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(SCOPE + 'index.html').then(function (r) { return r || caches.match(SCOPE); });
    }));
    return;
  }

  // 其余同源静态资源：stale-while-revalidate
  e.respondWith(caches.match(req).then(function (cached) {
    var network = fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return cached; });
    return cached || network;
  }));
});
