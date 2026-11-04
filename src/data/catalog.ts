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
  cache = { exercises, equipment };
  return cache;
}
