import type { Session } from '../types';

const DB_NAME = 'gym-roadmap';
const VERSION = 2;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction; // versionchange 트랜잭션
      const oldVersion = event.oldVersion;

      // 최초 설치
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions', { keyPath: 'id' });
        return;
      }
      // v1(keyPath 'date') → v2(keyPath 'id'): 기존 기록을 읽어 id 부여 후 옮김(보존)
      if (oldVersion < 2 && tx) {
        const getAll = tx.objectStore('sessions').getAll();
        getAll.onsuccess = () => {
          const rows = (getAll.result ?? []) as Session[];
          db.deleteObjectStore('sessions');
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          for (const r of rows) store.put({ ...r, id: r.id ?? `${r.date}-${r.muscle}` });
        };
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
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (a.savedAt ?? '') < (b.savedAt ?? '') ? 1 : -1;
  });
}

// 운동별 '마지막 탑세트 중량' — 완료 세트 우선, 보조 운동은 최소값(가장 어려운 세트).
export async function lastTopWeights(): Promise<Record<string, number>> {
  const sessions = await allSessions(); // 최신 세션 우선
  const map: Record<string, number> = {};
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (ex.id in map) continue;
      // 완료 표시된 세트만 실제 기록으로 인정(계획 중량이 다음 기준이 되는 것 방지).
      // 음수·NaN만 제외하고 0kg은 유효 기록으로 인정(맨몸, 보조 머신의 '보조 0' 등).
      const done = ex.sets.filter(
        (x) => x.done && typeof x.weight === 'number' && Number.isFinite(x.weight) && x.weight >= 0,
      );
      if (done.length === 0) continue;
      const weights = done.map((x) => x.weight as number);
      map[ex.id] = ex.assist ? Math.min(...weights) : Math.max(...weights);
    }
  }
  return map;
}
