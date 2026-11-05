import type { Catalog } from '../data/catalog';
import type { Session } from '../types';
import { generateSets } from './progression';
import { localDate, type SplitDay } from './roadmap';

export interface GenerateOptions {
  date?: string; // 기록할 날짜(선택한 일정 슬롯). 기본은 오늘.
  repRange?: [number, number]; // 6개월 단계의 목표 반복수.
  weightFactor?: number; // 단계 강도 계수(디로드 0.6 ~ 피크 1.05 등). 기본 1.
}

// 분할일(부위 묶음) + 보유 기구 + 지난 기록 → 세션.
// 부위별로 복합운동 먼저, 그다음 고립운동. 단일 부위면 더 깊게, 다부위면 부위당 얕게.
// 단계 반복수(repRange)와 강도 계수(weightFactor)를 반영한다.
export function generateSession(
  day: SplitDay,
  catalog: Catalog,
  lastWeights: Record<string, number>,
  opts: GenerateOptions = {},
): Session {
  const date = opts.date ?? localDate();
  const factor = opts.weightFactor ?? 1;
  const single = day.muscles.length === 1;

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
      // 예) 디로드(0.6): 일반은 중량↓(쉬움), 보조는 보조중량↑(쉬움)으로 일치.
      const exFactor = e.assist ? 2 - factor : factor;
      const base = lastWeights[e.id] != null ? lastWeights[e.id] * exFactor : null;
      return {
        id: e.id,
        name: e.name,
        category: e.category,
        setScheme: e.setScheme,
        assist: e.assist,
        sets: generateSets(opts.repRange ? { ...e, repRange: opts.repRange } : e, base),
      };
    }),
  };
}
