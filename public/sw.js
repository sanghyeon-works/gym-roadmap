// 최소 서비스워커: 런타임 캐시(stale-while-revalidate 유사). 프로덕션에서만 등록됨.
const CACHE = 'gym-roadmap-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // 네트워크 갱신(stale-while-revalidate). waitUntil로 이벤트 수명에 연결해 중단 방지.
  const update = caches.open(CACHE).then((cache) =>
    fetch(req).then(async (res) => {
      if (res && res.ok) await cache.put(req, res.clone()); // 캐시 쓰기까지 대기
      return res;
    }),
  );
  e.waitUntil(update.catch(() => {}));
  e.respondWith(caches.match(req).then((cached) => cached || update));
});
