import type { Exercise, Equipment } from '../types';

const base = import.meta.env.BASE_URL;

export interface Catalog {
  exercises: Exercise[];
  equipment: Equipment[];
}

let cache: Catalog | null = null;

export async function loadCatalog(): Promise<Catalog> {
  if (cache) return cache;
  const [exercises, equipment] = await Promise.all([
    fetch(`${base}data/exercises.json`).then((r) => r.json() as Promise<Exercise[]>),
    fetch(`${base}data/equipment.json`).then((r) => r.json() as Promise<Equipment[]>),
  ]);
  // 로컬(상대) 이미지 경로는 앱 base를 붙여 해석(GitHub Pages의 /<repo>/ 대응).
  // 과거 원격 http URL은 그대로 둔다.
  cache = {
    exercises,
    equipment: equipment.map((q) => ({
      ...q,
      image: q.image && !/^https?:\/\//i.test(q.image) ? `${base}${q.image}` : q.image,
    })),
  };
  return cache;
}
