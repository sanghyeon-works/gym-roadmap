// 짐박스 장승배기점(gym 90) 머신 데이터를 받아 앱 카탈로그로 변환한다.
//   입력:  https://prod.supp.fitness/public/gym/90/machines  (공개 API)
//   출력:  data/source/gymboxx_gym90_machines.json  (원본 보존)
//          public/data/equipment.json   (이 지점의 보유 장비, 앱이 fetch)
//          public/data/exercises.json   (근육군·세트스킴이 매핑된 운동 카탈로그)
// 실행:  node scripts/build-catalog.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadImages } from './catalog-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GYM_ID = 90;
const API = `https://prod.supp.fitness/public/gym/${GYM_ID}/machines`;

// bodyPart(영문) -> 근육군(한글)
const MUSCLE = { CHEST: '가슴', BACK: '등', LEG: '하체', SHOULDER: '어깨', ARM: '팔', CORE: '코어', CARDIO: '유산소' };
const STRENGTH_PARTS = ['CHEST', 'BACK', 'LEG', 'SHOULDER', 'ARM', 'CORE'];

// type -> 카테고리(한글)
const CATEGORY = { PIN: '핀 머신', PLATE_LOADED: '플레이트 머신', CABLES: '케이블 머신', FREE_WEIGHT: '프리웨이트', CARDIO: '유산소' };

const slug = (...parts) =>
  parts.filter(Boolean).join(' ').toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-+|-+$/g, '');

// 복합/고립 판별: 팔·코어는 고립, 고립 키워드 우선, 그다음 복합 키워드.
const ISOLATION_KW = /curl|extension|\bfly\b|raise|abduction|adduction|crunch|push-?down|pec|calf|shrug|kickback/i;
const COMPOUND_KW = /press|\brow\b|pulldown|pull-?down|pullover|squat|dead|\bdip\b|leg[- ]?press|chin|jungle|lunge|thrust/i;
// 애매한 복합기능 기구는 명시적으로 분류(키워드 규칙보다 우선)
const TYPE_OVERRIDES = { 'Calf Raise and Squat Machine': '복합' };
const classifyType = (m) => {
  if (TYPE_OVERRIDES[m.name]) return TYPE_OVERRIDES[m.name];
  if (m.bodyPart === 'ARM' || m.bodyPart === 'CORE') return '고립'; // 팔·코어는 단관절 고립
  if (ISOLATION_KW.test(m.name)) return '고립';
  if (COMPOUND_KW.test(m.name)) return '복합';
  return '고립';
};
const isAssist = (name) => /assist/i.test(name);

// 세트 스킴: 머신(핀/플레이트/케이블) = 오름 피라미드, 프리웨이트 = 스트레이트
const setSchemeFor = (m) => (m.type === 'FREE_WEIGHT' ? 'straight' : 'pyramid');

const res = await fetch(API, { headers: { accept: 'application/json' } });
if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
const raw = await res.json();
const list = raw.gymMachineList;
if (!Array.isArray(list) || list.length === 0) {
  const got = list === undefined ? 'undefined' : list === null ? 'null' : typeof list;
  throw new Error(`unexpected API response: gymMachineList missing or empty (got ${got})`);
}

await mkdir(path.join(ROOT, 'data', 'source'), { recursive: true });
await writeFile(
  path.join(ROOT, 'data', 'source', `gymboxx_gym${GYM_ID}_machines.json`),
  JSON.stringify(raw, null, 2), 'utf8'
);

// 장비: 모든 머신/스테이션
const equipment = list.map((m) => ({
  id: slug(m.machineBrand?.name, m.line, m.name),
  name: m.name,
  brand: m.machineBrand?.name ?? null,
  line: m.line || null,
  category: CATEGORY[m.type] ?? m.type,
  type: m.type,
  typeDetail: m.typeDetail,
  bodyPart: m.bodyPart ? (MUSCLE[m.bodyPart] ?? m.bodyPart) : null,
  amount: m.amount ?? 1,
  image: m.imageUrl || null,
}));

// 운동: 근육군이 있는 항목만(실제 웨이트 운동)
const exercises = list
  // 프리웨이트(벤치·덤벨·바벨·랙)는 장비이지 개별 머신운동이 아니므로 제외
  .filter((m) => STRENGTH_PARTS.includes(m.bodyPart) && m.type !== 'FREE_WEIGHT')
  .map((m) => {
    const type = classifyType(m);
    const compound = type === '복합';
    return {
      id: slug(m.machineBrand?.name, m.line, m.name),
      name: m.name,
      muscle: MUSCLE[m.bodyPart],
      equipment: slug(m.machineBrand?.name, m.line, m.name),
      category: CATEGORY[m.type] ?? m.type,
      machineType: m.typeDetail,
      type,
      assist: isAssist(m.name),
      setScheme: setSchemeFor(m),
      sets: 4,
      repRange: compound ? [6, 10] : [10, 15],
    };
  });

// 기구 이미지를 같은 출처로 셀프 호스팅(오프라인 캐시 가능). image를 로컬 상대경로로 교체.
console.log('downloading equipment images...');
const imageMap = await downloadImages(
  equipment.map((q) => ({ id: q.id, imageUrl: q.image })),
  ROOT,
);
// 다운로드 실패 시 원본 원격 URL을 보존(온라인 표시 유지 + npm run images 재시도 가능).
for (const q of equipment) q.image = imageMap.get(q.id) ?? q.image;

await mkdir(path.join(ROOT, 'public', 'data'), { recursive: true });
await writeFile(path.join(ROOT, 'public', 'data', 'equipment.json'), JSON.stringify(equipment, null, 2), 'utf8');
await writeFile(path.join(ROOT, 'public', 'data', 'exercises.json'), JSON.stringify(exercises, null, 2), 'utf8');

const byMuscle = {};
for (const e of exercises) byMuscle[e.muscle] = (byMuscle[e.muscle] ?? 0) + 1;
const byType = {};
for (const q of equipment) byType[q.typeDetail] = (byType[q.typeDetail] ?? 0) + 1;

console.log(`gym: ${raw.name} (id ${raw.id})`);
console.log(`machines: ${list.length} | exercises: ${exercises.length}`);
console.log('exercises by muscle:', byMuscle);
console.log('equipment by typeDetail:', byType);

// 오프라인 보장: 다운로드 실패로 원격 URL이 남은 항목이 있으면 실패 코드로 종료.
// (equipment.json은 이미 기록됐으므로 `npm run images`로 재시도 가능)
const stillRemote = equipment.filter((q) => /^https?:\/\//i.test(q.image ?? '')).map((q) => q.id);
if (stillRemote.length) {
  console.error(`✗ 원격 URL로 남은 이미지 ${stillRemote.length}건(오프라인 미캐시). 재시도: npm run images`);
  console.error(`  ${stillRemote.join(', ')}`);
  process.exitCode = 1;
}
