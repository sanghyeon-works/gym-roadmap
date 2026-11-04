import { useEffect, useState } from 'react';
import { MUSCLES, todayMuscle } from './engine/roadmap';
import { loadCatalog, type Catalog } from './data/catalog';
import { generateSession } from './engine/session';
import { saveSession, lastTopWeights, allSessions } from './data/db';
import type { Session, WorkoutSet } from './types';

const SCHEME_LABEL: Record<string, string> = {
  pyramid: '피라미드',
  reverse: '역피라미드',
  straight: '스트레이트',
};

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [muscle, setMuscle] = useState<string>(todayMuscle());
  const [session, setSession] = useState<Session | null>(null);
  const [lastWeights, setLastWeights] = useState<Record<string, number>>({});
  const [lastDate, setLastDate] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [statusError, setStatusError] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // 카탈로그 로드는 필수. 과거 기록 읽기는 실패해도 빈 기록으로 진행(저장소 오류가 생성을 막지 않도록).
    const weightsSettled = lastTopWeights().then(setLastWeights).catch(() => setLastWeights({}));
    allSessions().then((s) => setLastDate(s[0]?.date ?? null)).catch(() => {});
    Promise.all([loadCatalog().then(setCatalog), weightsSettled])
      .then(() => setReady(true))
      .catch(() => {
        setStatus('카탈로그를 불러오지 못했어요.');
        setStatusError(true);
      });
  }, []);

  function generate() {
    if (!catalog) return;
    setSession(generateSession(muscle, catalog, lastWeights));
    setStatus('');
    setStatusError(false);
  }

  function patchSet(ei: number, si: number, patch: Partial<WorkoutSet>) {
    setSession((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((e, i) =>
        i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, ...patch })) },
      );
      return { ...prev, exercises };
    });
  }

  function addSet(ei: number) {
    setSession((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((e, i) => {
        if (i !== ei) return e;
        const last = e.sets[e.sets.length - 1] ?? { weight: null, reps: 10 };
        return { ...e, sets: [...e.sets, { ...last, done: false }] };
      });
      return { ...prev, exercises };
    });
  }

  function removeSet(ei: number, si: number) {
    setSession((prev) => {
      if (!prev) return prev;
      const exercises = prev.exercises.map((e, i) =>
        i !== ei ? e : { ...e, sets: e.sets.filter((_, j) => j !== si) },
      );
      return { ...prev, exercises };
    });
  }

  async function save() {
    if (!session) return;
    // 1) 저장 쓰기 — 실패 시에만 '저장 실패'로 처리하고 현재 세션은 유지
    try {
      await saveSession(session);
    } catch {
      setStatus('저장에 실패했어요. 다시 시도해 주세요.');
      setStatusError(true);
      return;
    }
    setStatus('저장됨 ✓ (로컬 IndexedDB)');
    setStatusError(false);
    // 2) 후속 조회는 파생 상태 갱신일 뿐 — 실패해도 저장 성공을 뒤집지 않음
    try {
      setLastWeights(await lastTopWeights());
      setLastDate((await allSessions())[0]?.date ?? null);
    } catch {
      /* 갱신 실패는 조용히 무시 */
    }
  }

  const available = catalog ? catalog.exercises.filter((e) => e.muscle === muscle).length : 0;

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Gym Roadmap</h1>
          <p className="sub">장승배기점 · 오늘의 운동</p>
        </div>
        {lastDate && <span className="pill">최근 기록 {lastDate}</span>}
      </header>

      <section className="card">
        <div className="label">오늘 부위</div>
        <div className="chips">
          {MUSCLES.map((m) => (
            <button
              key={m}
              className={`chip ${m === muscle ? 'on' : ''}`}
              onClick={() => setMuscle(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="row">
          <span className="muted">{ready ? `${available}개 기구 사용 가능` : '불러오는 중…'}</span>
          <button className="primary" onClick={generate} disabled={!ready}>
            세션 생성
          </button>
        </div>
      </section>

      {status && <p className={statusError ? 'status error' : 'status'}>{status}</p>}

      {session && (
        <section className="session">
          {session.exercises.length === 0 && (
            <p className="muted">이 부위에 등록된 운동이 없어요.</p>
          )}
          {session.exercises.map((ex, ei) => (
            <div className="card ex" key={ex.id + ei}>
              <div className="ex-head">
                <div>
                  <div className="ex-name">{ex.name}</div>
                  <div className="ex-meta">
                    {ex.category} · {SCHEME_LABEL[ex.setScheme] ?? ex.setScheme}
                    {ex.assist ? ' · 보조' : ''}
                  </div>
                </div>
              </div>
              <table className="sets">
                <thead>
                  <tr>
                    <th>세트</th>
                    <th>{ex.assist ? '보조(kg)' : '중량(kg)'}</th>
                    <th>횟수</th>
                    <th>완료</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {ex.sets.map((s, si) => (
                    <tr key={si} className={s.done ? 'done' : ''}>
                      <td>{si + 1}</td>
                      <td>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={s.weight ?? ''}
                          placeholder="-"
                          onChange={(e) =>
                            patchSet(ei, si, {
                              weight: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={s.reps}
                          onChange={(e) => patchSet(ei, si, { reps: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          checked={!!s.done}
                          onChange={(e) => patchSet(ei, si, { done: e.target.checked })}
                        />
                      </td>
                      <td>
                        <button className="x" onClick={() => removeSet(ei, si)} aria-label="세트 삭제">
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="ghost" onClick={() => addSet(ei)}>
                + 세트 추가
              </button>
            </div>
          ))}

          {session.exercises.length > 0 && (
            <button className="primary wide" onClick={save}>
              세션 저장
            </button>
          )}
        </section>
      )}
    </div>
  );
}
