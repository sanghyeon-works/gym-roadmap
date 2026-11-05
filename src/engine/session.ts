import type { Catalog } from '../data/catalog';
import type { Equipment, Session } from '../types';
import { generateSets } from './progression';
import { localDate, type SplitDay } from './roadmap';

export interface GenerateOptions {
  date?: string; // 기록할 날짜(선택한 일정 슬롯). 기본은 오늘.
  repRange?: [number, number]; // 6개월 단계의 목표 반복수.
  weightFactor?: number; // 단계 강도 계수(디로드 0.6 ~ 피크 1.05 등). 기본 1.
}

// 가드레일: 생성 중량을 기준 탑세트의 40~130%로 제한.
// 카탈로그에 기구별 스택 최대중량이 없어, 단계 계수(특히 보조 디로드)가
// 비현실적으로 커지지 않도록 범위를 묶는다. (값은 입력에서 다시 조정 가능)
const WEIGHT_MIN = 0.4;
const WEIGHT_MAX = 1.3;
const STEP = 2.5;
const roundStep = (w: number) => Math.round(w / STEP) * STEP;
const clamp = (w: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, w));

// 기구 위치 표시용 라벨(현재 데이터엔 좌표가 없어 브랜드·라인을 구역 대체값으로).
function locationOf(eq: Equipment | undefined): string | null {
  if (!eq) return null;
  const parts = [eq.brand, eq.line].filter(Boolean);
  return parts.length ? parts.join(' · ') : eq.category || null;
}

// 분할일(부위 묶음) + 보유 기구 + 지난 기록 → 세션.
// 부위별로 복합운동 먼저, 그다음 고립운동. 단일 부위면 더 깊게, 다부위면 부위당 얕게.
// 단계 반복수(repRange)와 강도 계수(weightFactor)를 반영하고, 기구 이미지·위치를 붙인다.
export function generateSession(
  day: SplitDay,
  catalog: Catalog,
  lastWeights: Record<string, number>,
  opts: GenerateOptions = {},
): Session {
  const date = opts.date ?? localDate();
  const factor = opts.weightFactor ?? 1;
  const single = day.muscles.length === 1;
  const equipById = new Map(catalog.equipment.map((q) => [q.id, q]));

  const picked = day.muscles.flatMap((m) => {
    const pool = catalog.exercises.filter((e) => e.muscle === m);
    const compound = pool.filter((e) => e.type === '복합');
    const isolation = pool.filter((e) => e.type === '고립');
    return single
      ? [...compound.slice(0, 3), ...isolation.slice(0, 2)]
      : [...compound.slice(0, 2), ...isolation.slice(0, 1)];
  });

  return {
    id: `${date}-${day.key}`,
    date,
    muscle: day.focus,
    exercises: picked.slice(0, 6).map((e) => {
      // 단계 강도 계수를 탑세트 중량에 반영.
      // 보조 머신은 보조 중량이 '낮을수록' 어려우므로 계수를 역방향(2 - factor)으로.
      // 유효하지 않은 과거 중량(음수·NaN)만 기록 없음으로 간주해 기본 진행값 사용.
      // 0kg은 유효 기록(맨몸·보조 0)으로 인정 — 입력(min=0)·기록 필터와 기준 통일.
      const raw = lastWeights[e.id];
      const top = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : null;
      const exFactor = e.assist ? 2 - factor : factor;
      const base = top != null ? top * exFactor : null;
      let sets = generateSets(opts.repRange ? { ...e, repRange: opts.repRange } : e, base);

      // 가드레일: 기록이 있을 때만, 생성 중량을 기준 탑세트의 40~130%로 제한.
      if (top != null) {
        const lo = roundStep(top * WEIGHT_MIN);
        const hi = roundStep(top * WEIGHT_MAX);
        sets = sets.map((s) => (s.weight == null ? s : { ...s, weight: clamp(s.weight, lo, hi) }));
      }

      const eq = equipById.get(e.equipment);
      return {
        id: e.id,
        name: e.name,
        category: e.category,
        setScheme: e.setScheme,
        assist: e.assist,
        sets,
        image: eq?.image ?? null,
        location: locationOf(eq),
      };
    }),
  };
}
