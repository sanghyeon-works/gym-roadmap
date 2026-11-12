import type { Exercise, WorkoutSet } from '../types';

const STEP = 2.5; // kg 반올림 단위

function round(w: number): number {
  return Math.round(w / STEP) * STEP;
}

// setScheme + assist 로 세트별 중량·횟수 생성.
// baseWeight = 해당 운동의 '탑세트' 기준 중량(기록 없으면 null → 사용자가 채움).
export function generateSets(ex: Exercise, baseWeight: number | null): WorkoutSet[] {
  const n = Math.max(1, ex.sets ?? 4);
  const [lo, hi] = ex.repRange ?? [8, 12];
  const scheme = ex.setScheme ?? 'straight';
  const sets: WorkoutSet[] = [];

  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 1 : i / (n - 1); // 세트 진행 위치 0..1
    let reps: number;
    let difficulty: number; // 0=가장 쉬움 .. 1=가장 어려움

    if (scheme === 'pyramid') {
      // 오름 피라미드: 세트마다 더 무겁게(어렵게), 횟수는 줄어듦
      difficulty = t;
      reps = Math.round(hi - (hi - lo) * t);
    } else if (scheme === 'reverse') {
      // 역피라미드: 첫 세트가 가장 무겁고(적은 횟수) 이후 가벼워짐
      difficulty = 1 - t;
      reps = Math.round(lo + (hi - lo) * t);
    } else {
      // 스트레이트: 전 세트 동일
      difficulty = 1;
      reps = hi;
    }

    let weight: number | null = null;
    if (baseWeight != null) {
      // 일반 저항: 어려울수록 중량↑(80~100%). 어시스트 머신: 어려울수록 보조중량↓.
      const factor = ex.assist ? 1.2 - 0.2 * difficulty : 0.8 + 0.2 * difficulty;
      weight = round(baseWeight * factor);
    }
    sets.push({ weight, reps, done: false });
  }
  return sets;
}
