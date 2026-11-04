import type { Session } from '../types';

const DB_NAME = 'gym-roadmap';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions', { keyPath: 'date' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSession(session: Session): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sessions', 'readwrite');
    tx.objectStore('sessions').put({ ...session, savedAt: new Date().toISOString() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function allSessions(): Promise<Session[]> {
  const db = await open();
  const rows = await new Promise<Session[]>((resolve, reject) => {
    const tx = db.transaction('sessions', 'readonly');
    const rq = tx.objectStore('sessions').getAll();
    rq.onsuccess = () => resolve(rq.result as Session[]);
    rq.onerror = () => reject(rq.error);
  });
  db.close();
  return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
}

// 운동별 '마지막 탑세트 중량' 맵 — 다음 세션의 진행 기준
export async function lastTopWeights(): Promise<Record<string, number>> {
  const sessions = await allSessions();
  const map: Record<string, number> = {};
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (ex.id in map) continue;
      const top = Math.max(0, ...ex.sets.map((x) => x.weight ?? 0));
      if (top > 0) map[ex.id] = top;
    }
  }
  return map;
}
