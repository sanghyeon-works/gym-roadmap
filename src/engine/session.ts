import type { Catalog } from '../data/catalog';
import type { Session } from '../types';
import { generateSets } from './progression';
import { localDate } from './roadmap';

// 오늘 부위 + 보유 기구(카탈로그) + 지난 기록 → 오늘 세션.
// 복합운동 먼저, 그다음 고립운동. 최대 5개.
export function generateSession(
  muscle: string,
  catalog: Catalog,
  lastWeights: Record<string, number>,
): Session {
  const pool = catalog.exercises.filter((e) => e.muscle === muscle);
  const compound = pool.filter((e) => e.type === '복합');
  const isolation = pool.filter((e) => e.type === '고립');
  const picked = [...compound.slice(0, 3), ...isolation.slice(0, 2)].slice(0, 5);

  const date = localDate();

  return {
    id: `${date}-${muscle}`,
    date,
    muscle,
    exercises: picked.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      setScheme: e.setScheme,
      assist: e.assist,
      sets: generateSets(e, lastWeights[e.id] ?? null),
    })),
  };
}
