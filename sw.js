/* サティスファクションバトル service worker
 *
 * 方針:
 * - ページ遷移（index.html）は network-first。新しい版がすぐ届き、
 *   オフライン時だけキャッシュしたトップ画面を出す。
 * - ハッシュ付きアセット（JS/CSS/画像）は cache-first。ファイル名が
 *   変わるので古い版が残る心配がない。
 * - 対戦API（/actions）は一切キャッシュしない（オンライン対戦の
 *   盤面が古いまま固定される事故を防ぐ）。
 * キャッシュ名の版を上げると、古いキャッシュは activate 時に消える。
 */
// v2: カード一覧でイラストが表示されない問題の修正に合わせて版を上げ、
// 古い版のキャッシュ（旧ハッシュのアセット等）を activate 時に消す。
const CACHE_NAME = "satisfaction-battle-v1.3.170-turn-timer-position";
const PRECACHE = [
  "./",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // 1つでも欠けたら全体が失敗する addAll は使わず、個別に入れる
      Promise.allSettled(PRECACHE.map((url) => cache.add(url))),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 対戦API・ヘルスチェックは常にネットワークへ
  if (url.pathname.endsWith("/actions") || url.pathname.endsWith("/healthz")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          // 正常な応答だけをトップ画面としてキャッシュする。
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME)
              .then((cache) => cache.put("./", copy))
              .catch(() => { /* キャッシュできなくても表示は続ける */ });
          }
          return response;
        })
        .catch(() => caches.match("./", { ignoreSearch: true })
          .then((cached) => cached || Response.error())),
    );
    return;
  }

  // JS/CSSはnetwork-first。版が上がった時に古い音処理などを
  // cache-firstで返し続けない。オフライン時だけキャッシュを使う。
  if (url.pathname.endsWith(".js") || url.pathname.endsWith(".css")) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: true })
          .then((cached) => cached || Response.error())),
    );
    return;
  }

  // manifest は更新を拾えるよう network-first、それ以外は cache-first
  if (url.pathname.endsWith(".webmanifest")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        // HTML（SPAフォールバック等）を画像・JS・CSSのURLで
        // キャッシュすると、そのURLは以後ずっと壊れたままになる。
        // アセットとして妥当な応答だけをキャッシュする。
        const type = response.headers.get("content-type") || "";
        if (response.ok && response.type === "basic" && !type.includes("text/html")) {
          const copy = response.clone();
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => { /* 容量不足等で入れられなくても表示は続ける */ });
        }
        return response;
      });
    }),
  );
});
