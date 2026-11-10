// 서비스워커: install 시 앱 셸 + 기구 이미지 전체를 선캐시(오프라인 대비),
// 이후 요청은 stale-while-revalidate 런타임 캐시. 프로덕션에서만 등록됨.
// 캐시 내용/전략을 바꾸면 버전을 올려 재설치·재선캐시를 유도한다.
const CACHE_PREFIX = 'gym-roadmap-';
const CACHE = `${CACHE_PREFIX}v2`;

// SW는 `${BASE_URL}sw.js`로 등록되므로, 경로에서 base를 되돌린다. (예: '/gym-roadmap/' 또는 '/')
const BASE = self.location.pathname.replace(/sw\.js$/, '');

async function fetchOk(url, as) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`precache fetch failed: ${url} -> HTTP ${res.status}`);
  return as === 'json' ? res.json() : res.text();
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);

      // 필수: 앱 셸(index.html + 해시 JS/CSS) + 데이터 JSON.
      // 하나라도 실패하면 아래 addAll이 거부되어 설치가 실패하고,
      // 이전 SW/캐시가 그대로 유지된다(다음 방문 때 재시도).
      const html = await fetchOk(`${BASE}index.html`, 'text');
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
      const equipment = await fetchOk(`${BASE}data/equipment.json`, 'json');

      // 같은 출처(상대경로) 이미지만 선캐시(원격 http URL은 제외).
      const images = equipment
        .map((q) => q && q.image)
        .filter((src) => typeof src === 'string' && !/^https?:\/\//i.test(src))
        .map((src) => `${BASE}${src}`);

      const urls = [
        ...new Set([
          BASE,
          `${BASE}index.html`,
          `${BASE}data/equipment.json`,
          `${BASE}data/exercises.json`,
          ...assets,
          ...images,
        ]),
      ];

      // 전부 캐시에 들어가야 설치 완료. addAll은 하나라도 실패하면 전체를 거부하므로
      // 셸·JSON·이미지 중 누락이 있으면 새 SW가 활성화되지 않는다(오프라인 전체 보장).
      await cache.addAll(urls);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      // 이 앱(gym-roadmap-*)의 이전 버전 캐시만 정리.
      // Cache Storage는 출처 전체가 공유하므로, 다른 앱의 캐시는 건드리지 않는다.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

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
  // 조회는 현재 앱 캐시로만 한정(출처의 다른 앱 캐시를 섞지 않음).
  const cached = caches.open(CACHE).then((cache) => cache.match(req));
  e.respondWith(cached.then((hit) => hit || update));
});
