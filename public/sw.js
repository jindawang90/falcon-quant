const CACHE = 'falcon-v1';
const ASSETS = [
  '/', '/css/style.css', '/js/utils.js', '/js/api.js',
  '/js/components/dashboard.js', '/js/components/kline.js',
  '/js/components/watchlist.js', '/js/components/risk.js',
  '/js/app.js', '/lib/echarts.min.js', '/manifest.json'
];

// 安装：预缓存核心资源
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

// 激活：清理旧缓存
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// 请求：缓存优先（静态资源），API走网络
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // API 请求走网络，不缓存
  if (url.pathname.startsWith('/api/')) {
    return;
  }
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
