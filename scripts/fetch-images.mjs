// 기구 이미지만 재수집한다(공개 API 재호출 없이 public/data/equipment.json의 원격 URL 사용).
//   입력:  public/data/equipment.json 의 image(원격 http URL)
//   출력:  public/data/equipment-images/<id>.<ext>  (같은 출처로 셀프 호스팅)
//          public/data/equipment.json 의 image를 로컬 상대경로로 교체
// 실행:  node scripts/fetch-images.mjs  (npm run images)
// 이미 로컬 경로로 바뀐 항목은 원격 URL이 아니므로 건너뛴다(멱등).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadImages } from './catalog-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const eqPath = path.join(ROOT, 'public', 'data', 'equipment.json');

const equipment = JSON.parse(await readFile(eqPath, 'utf8'));
const remote = equipment.filter((q) => /^https?:\/\//i.test(q.image ?? ''));
console.log(`equipment: ${equipment.length} | remote images to fetch: ${remote.length}`);

const imageMap = await downloadImages(
  equipment.map((q) => ({ id: q.id, imageUrl: q.image })),
  ROOT,
);

let rewritten = 0;
for (const q of equipment) {
  const local = imageMap.get(q.id);
  if (local) {
    q.image = local;
    rewritten++;
  }
}
await writeFile(eqPath, JSON.stringify(equipment, null, 2), 'utf8');
console.log(`equipment.json: ${rewritten} image path(s) rewritten to local.`);

// 다운로드 실패로 원격 URL이 남은 항목이 있으면 실패 코드로 종료(재시도 필요 신호).
const stillRemote = equipment.filter((q) => /^https?:\/\//i.test(q.image ?? '')).map((q) => q.id);
if (stillRemote.length) {
  console.error(`✗ 다운로드 실패로 원격 URL로 남은 이미지 ${stillRemote.length}건: ${stillRemote.join(', ')}`);
  process.exitCode = 1;
}
