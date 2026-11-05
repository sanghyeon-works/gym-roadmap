// 기구 이미지를 외부 호스트에서 내려받아 같은 출처(public/)로 셀프 호스팅한다.
// build-catalog.mjs(전체 재빌드)와 fetch-images.mjs(원격 URL만 재수집)가 공용으로 사용.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const EXT_BY_TYPE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

function extFromUrl(url) {
  const m = /\.(jpe?g|png|webp|gif|avif)(?:\?|#|$)/i.exec(url);
  if (!m) return null;
  return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
}

export const IMAGES_SUBDIR = 'data/equipment-images';

// items: [{ id, imageUrl }]. 원격(http/https) URL만 내려받는다.
// <root>/public/data/equipment-images/<id>.<ext> 로 저장하고,
// 성공한 항목의 id -> '<IMAGES_SUBDIR>/<id>.<ext>'(앱이 base를 붙여 사용) 맵을 반환.
export async function downloadImages(items, root, { concurrency = 6 } = {}) {
  const outDir = path.join(root, 'public', ...IMAGES_SUBDIR.split('/'));
  await mkdir(outDir, { recursive: true });

  const queue = items.filter((it) => it.id && /^https?:\/\//i.test(it.imageUrl ?? ''));
  const map = new Map();
  let next = 0;
  let ok = 0;
  let failed = 0;

  async function worker() {
    while (next < queue.length) {
      const { id, imageUrl } = queue[next++];
      try {
        const res = await fetch(imageUrl);
        if (!res.ok) {
          failed++;
          console.warn(`  skip ${id}: HTTP ${res.status}`);
          continue;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        const ctype = res.headers.get('content-type')?.split(';')[0]?.trim();
        const ext = extFromUrl(imageUrl) ?? EXT_BY_TYPE[ctype] ?? 'png';
        const file = `${id}.${ext}`;
        await writeFile(path.join(outDir, file), buf);
        map.set(id, `${IMAGES_SUBDIR}/${file}`);
        ok++;
      } catch (e) {
        failed++;
        console.warn(`  skip ${id}: ${e.message}`);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, worker),
  );
  console.log(`  images: ${ok} downloaded, ${failed} failed, ${items.length - queue.length} skipped (no remote url)`);
  return map;
}
