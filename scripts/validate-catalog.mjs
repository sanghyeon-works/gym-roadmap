// 배포 카탈로그(public/data/equipment.json)의 오프라인 무결성 검증기.
//   - 모든 image는 로컬 상대경로여야 한다(원격 http URL이 남아 있으면 실패).
//   - 로컬 경로가 가리키는 파일이 public/ 아래 실제로 존재해야 한다(누락이면 실패).
// 서비스워커는 원격 이미지를 선캐시에서 조용히 제외하므로, 원격/누락 이미지가 섞인 채
// 배포되면 그 이미지는 오프라인에서 표시되지 않는다. 이를 '빌드 단계'에서 차단한다.
// (SW의 엄격 addAll은 '배포 경로에서 실제 응답'하는지를 런타임에 보장하는 별개 장치)
// 실행: node scripts/validate-catalog.mjs [equipment.json 경로]  — npm run build가 자동 실행.
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 인자로 경로를 주면 그 파일을 검사(테스트용), 없으면 실제 배포 파일.
const eqPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'public', 'data', 'equipment.json');
// image 상대경로(data/...)의 기준 디렉터리 = equipment.json이 든 data/의 상위(=public/).
const publicDir = path.dirname(path.dirname(eqPath));

const equipment = JSON.parse(await readFile(eqPath, 'utf8'));
if (!Array.isArray(equipment)) {
  console.error(`✗ ${eqPath}: 배열이 아님`);
  process.exit(1);
}

const remote = []; // image가 원격 http(s) URL인 항목
const missing = []; // 로컬 경로지만 실제 파일이 없는 항목
let local = 0; // 로컬 경로 + 파일 존재
let none = 0; // image 없음(null) — 캐시할 대상이 없어 허용

for (const q of equipment) {
  const src = typeof q.image === 'string' ? q.image.trim() : '';
  if (!src) {
    none++;
    continue;
  }
  if (/^https?:\/\//i.test(src)) {
    remote.push(q.id);
    continue;
  }
  const file = path.join(publicDir, ...src.split('/'));
  try {
    await access(file);
    local++;
  } catch {
    missing.push(`${q.id} -> ${src}`);
  }
}

const problems = remote.length + missing.length;
if (problems > 0) {
  console.error(`✗ 카탈로그 검증 실패: 오프라인에서 깨질 이미지 ${problems}건`);
  if (remote.length) console.error(`  원격 URL(셀프호스팅 필요 · npm run images): ${remote.join(', ')}`);
  if (missing.length) console.error(`  파일 누락: ${missing.join(', ')}`);
  process.exit(1);
}

console.log(`✓ 카탈로그 정상: 총 ${equipment.length}개 (로컬 이미지 ${local}, 이미지 없음 ${none})`);
