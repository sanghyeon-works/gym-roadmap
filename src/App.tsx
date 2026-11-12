import { useEffect, useState } from 'react';
import {
  planWeek,
  buildMacrocycle,
  firstTrainedDate,
  WEEKDAYS,
  WEEK_ORDER,
  type WeekPlan,
  type Macrocycle,
} from './engine/roadmap';
import { loadCatalog, type Catalog } from './data/catalog';
import { generateSession } from './engine/session';
import { saveSession, lastTopWeights, allSessions } from './data/db';
import type { Session, WorkoutSet } from './types';

const SCHEME_LABEL: Record<string, string> = {
  pyramid: '피라미드',
  reverse: '역피라미드',
  straight: '스트레이트',
};

const SCHED_KEY = 'gym-schedule';

function loadSchedule(): number[] {
  try {
    const raw = localStorage.getItem(SCHED_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((n) => typeof n === 'number');
    }
  } catch {
    /* 저장소 접근 실패는 기본값으로 */
  }
  return [1, 3, 5, 6]; // 기본: 월·수·금·토
}

function saveSchedule(s: number[]) {
  try {
    localStorage.setItem(SCHED_KEY, JSON.stringify(s));
  } catch {
    /* 무시 */
  }
}

const TIMES_KEY = 'gym-times';
const DEFAULT_TIME = '19:00';
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// 요일별 운동 시간(HH:MM). 키는 getDay(0=일).
type DayTimes = Record<number, string>;

function loadTimes(): DayTimes {
  try {
    const raw = localStorage.getItem(TIMES_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        const out: DayTimes = {};
        for (const [k, v] of Object.entries(obj)) {
          const wd = Number(k);
          if (Number.isInteger(wd) && wd >= 0 && wd <= 6 && typeof v === 'string' && TIME_RE.test(v)) {
            out[wd] = v;
          }
        }
        return out;
      }
    }
  } catch {
    /* 저장소 접근 실패는 기본값으로 */
  }
  return {};
}

function saveTimes(t: DayTimes) {
  try {
    localStorage.setItem(TIMES_KEY, JSON.stringify(t));
  } catch {
    /* 무시 */
  }
}

const MACRO_OPEN_KEY = 'gym-macro-open';

function loadMacroOpen(): boolean {
  try {
    return localStorage.getItem(MACRO_OPEN_KEY) === '1';
  } catch {
    return false; // 기본: 접힘
  }
}

const STATE_BADGE: Record<string, string> = {
  done: '완료 ✓',
  today: '오늘',
  missed: '놓침',
  upcoming: '예정',
};

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [schedule, setSchedule] = useState<number[]>(loadSchedule);
  const [times, setTimes] = useState<DayTimes>(loadTimes);
  const [macroOpen, setMacroOpen] = useState<boolean>(loadMacroOpen);
  const [week, setWeek] = useState<WeekPlan | null>(null);
  const [macro, setMacro] = useState<Macrocycle | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [lastWeights, setLastWeights] = useState<Record<string, number>>({});
  const [lastDate, setLastDate] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [statusError, setStatusError] = useState(false);
  const [ready, setReady] = useState(false);

  function recompute(sched: number[], hist: Session[]) {
    const wp = planWeek(hist, sched);
    setWeek(wp);
    setSelectedDate((wp.today ?? wp.next ?? wp.entries[0])?.date ?? null);
    setMacro(buildMacrocycle(firstTrainedDate(hist)));
  }

  useEffect(() => {
    const weightsSettled = lastTopWeights().then(setLastWeights).catch(() => setLastWeights({}));
    const historySettled = allSessions()
      .then((s) => {
        setHistory(s);
        setLastDate(s[0]?.date ?? null);
        recompute(schedule, s);
      })
      .catch(() => recompute(schedule, [])); // 이력 읽기 실패해도 기본 일정으로 생성 가능하게
    Promise.all([loadCatalog().then(setCatalog), weightsSettled, historySettled])
      .then(() => setReady(true))
      .catch(() => {
        setStatus('카탈로그를 불러오지 못했어요.');
        setStatusError(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleDay(wd: number) {
    const next = schedule.includes(wd) ? schedule.filter((d) => d !== wd) : [...schedule, wd];
    setSchedule(next);
    saveSchedule(next);
    recompute(next, history);
  }

  function toggleMacro() {
    const next = !macroOpen;
    setMacroOpen(next);
    try {
      localStorage.setItem(MACRO_OPEN_KEY, next ? '1' : '0');
    } catch {
      /* 무시 */
    }
  }

  const timeOf = (wd: number) => times[wd] ?? DEFAULT_TIME;

  function setDayTime(wd: number, value: string) {
    if (!TIME_RE.test(value)) return; // 지우기 등 잘못된 값은 무시(기존 값 유지)
    const next = { ...times, [wd]: value };
    setTimes(next);
    saveTimes(next);
  }

  function applyTimeToAll(value: string) {
    const next = { ...times };
    for (const wd of schedule) next[wd] = value;
    setTimes(next);
    saveTimes(next);
  }

  const selEntry =
    week?.entries.find((e) => e.date === selectedDate) ?? week?.today ?? week?.next ?? null;

  function generate() {
    if (!catalog || !selEntry) return;
    // 기록 날짜를 '선택한 일정 슬롯'에 맞추고, 현재 단계의 반복수·강도를 반영.
    setSession(
      generateSession(selEntry.day, catalog, lastWeights, {
        date: selEntry.date,
        repRange: macro?.current?.repRange,
        weightFactor: macro?.current?.weightFactor,
      }),
    );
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
    try {
      await saveSession(session);
    } catch {
      setStatus('저장에 실패했어요. 다시 시도해 주세요.');
      setStatusError(true);
      return;
    }
    setStatus('저장됨 ✓ (로컬 IndexedDB)');
    setStatusError(false);
    try {
      setLastWeights(await lastTopWeights());
      const s = await allSessions();
      setHistory(s);
      setLastDate(s[0]?.date ?? null);
      recompute(schedule, s);
    } catch {
      /* 갱신 실패는 조용히 무시 */
    }
  }

  const todayWd = new Date().getDay();
  const available =
    catalog && selEntry
      ? catalog.exercises.filter((e) => selEntry.day.muscles.some((m) => m === e.muscle)).length
      : 0;

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Gym Roadmap</h1>
          <p className="sub">장승배기점 · 주 {schedule.length}일 로드맵</p>
        </div>
        {lastDate && <span className="pill">최근 기록 {lastDate}</span>}
      </header>

      {/* 오늘의 로드맵 */}
      <section className={`card roadmap ${week?.isRest ? 'rest' : ''}`}>
        {week && (
          <>
            <div className="rm-head">
              <span className="rm-kicker">
                오늘의 로드맵 · 이번 주 {week.weekDone}/{week.weekTarget}회
              </span>
              {week.doneToday && <span className="pill done">오늘 완료 ✓</span>}
            </div>
            <div className="rm-today">
              {!week.isTrainingDay ? (
                <>😴 오늘은 <b>쉬는 날</b></>
              ) : week.doneToday ? (
                <>✅ 오늘 완료 — 다음은 <b>{week.next?.day.name ?? '다음 주'}</b></>
              ) : (
                <>
                  💪 오늘은 <b>{week.today?.day.name}</b>
                  {week.today && week.today.day.focus !== week.today.day.name && (
                    <span className="rm-focus"> {week.today.day.focus}</span>
                  )}
                  {week.today && <span className="rm-time"> ⏰ {timeOf(week.today.weekday)}</span>}
                </>
              )}
            </div>
            <p className="rm-reason">{week.reason}</p>

            {macro?.current && (
              <p className="rm-phase">
                📅 {macro.cycle}주기 {macro.currentWeek}주차 · <b>{macro.current.name}</b> —{' '}
                {macro.current.repRange[0]}~{macro.current.repRange[1]}회 중심 · 강도{' '}
                {macro.current.intensity}
              </p>
            )}

            <div className="rm-recovery">
              {week.recovery.map((r) => (
                <span key={r.muscle} className={`rm-rec ${r.status}`}>
                  {r.muscle}
                  <em>{r.daysSince == null ? '—' : r.daysSince === 0 ? '오늘' : `${r.daysSince}일`}</em>
                </span>
              ))}
            </div>
          </>
        )}

        {/* 이번 주 운동 요일 선택 + 자동 배정 일정 */}
        <div className="rm-pick">
          <div className="pick-head">
            <div className="label">이번 주 운동 요일</div>
            <span className="muted">
              {schedule.length}일 · {week?.split.length ?? 0}분할
            </span>
          </div>
          <div className="weekday-row">
            {WEEK_ORDER.map((wd) => (
              <button
                key={wd}
                className={`wday ${schedule.includes(wd) ? 'on' : ''} ${
                  wd === todayWd ? 'is-today' : ''
                }`}
                onClick={() => toggleDay(wd)}
              >
                {WEEKDAYS[wd]}
              </button>
            ))}
          </div>

          {schedule.length > 0 && (
            <div className="time-pick">
              <div className="pick-head">
                <div className="label">요일별 운동 시간</div>
                {schedule.length > 1 && (
                  <button
                    className="link"
                    onClick={() => applyTimeToAll(timeOf(WEEK_ORDER.find((d) => schedule.includes(d))!))}
                  >
                    첫 요일 시간으로 통일
                  </button>
                )}
              </div>
              <div className="time-grid">
                {WEEK_ORDER.filter((wd) => schedule.includes(wd)).map((wd) => (
                  <label key={wd} className="time-cell">
                    <span>{WEEKDAYS[wd]}</span>
                    <input
                      type="time"
                      value={timeOf(wd)}
                      onChange={(e) => setDayTime(wd, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          <ol className="week-plan">
            {week?.entries.map((e) => (
              <li
                key={e.date}
                className={`wp-item ${e.state} ${e.date === selectedDate ? 'sel' : ''}`}
                onClick={() => setSelectedDate(e.date)}
              >
                <span className="wp-dot" />
                <span className="wp-day">{e.label}</span>
                <span className="wp-date">
                  {e.date.slice(5)}
                  <small>{timeOf(e.weekday)}</small>
                </span>
                <span className="wp-name">
                  {e.day.name}
                  {e.day.focus !== e.day.name && <em> {e.day.focus}</em>}
                </span>
                <span className={`tl-badge ${e.state}`}>{STATE_BADGE[e.state]}</span>
              </li>
            ))}
            {week && week.entries.length === 0 && (
              <li className="muted wp-empty">운동할 요일을 선택하세요</li>
            )}
          </ol>

          <div className="row">
            <span className="muted">
              {ready
                ? selEntry
                  ? `${selEntry.day.name} · ${available}개 기구`
                  : '요일을 선택하세요'
                : '불러오는 중…'}
            </span>
            <button className="primary" onClick={generate} disabled={!ready || !selEntry}>
              세션 생성
            </button>
          </div>
        </div>
      </section>

      {/* 6개월 로드맵 (매크로사이클) */}
      {macro && (
        <section className={`card macro ${macroOpen ? 'open' : 'collapsed'}`}>
          <button
            type="button"
            className="tl-head tl-toggle"
            onClick={toggleMacro}
            aria-expanded={macroOpen}
            aria-controls="macro-phases"
          >
            <div className="label">
              <span className="chev" aria-hidden="true">›</span> 6개월 로드맵
            </div>
            <span className="rm-kicker">
              {macro.cycle}주기 · {macro.currentWeek}/{macro.totalWeeks}주 · {macro.startDate} ~{' '}
              {macro.endDate}
            </span>
          </button>
          <div className="macro-bar">
            {macro.phases.map((p) => (
              <div key={p.key} className={`seg ${p.key} ${p.state}`} style={{ flex: p.weeks }}>
                <span>{p.name}</span>
              </div>
            ))}
            <div className="macro-cursor" style={{ left: `${macro.progress * 100}%` }} />
          </div>
          {macroOpen && (
            <ol className="phases" id="macro-phases">
              {macro.phases.map((p) => (
                <li key={p.key} className={`phase ${p.key} ${p.state}`}>
                  <span className="ph-dot" />
                  <div className="ph-main">
                    <div className="ph-top">
                      <b>{p.name}</b>
                      <span className="ph-weeks">
                        {p.startWeek}–{p.endWeek}주
                      </span>
                      {p.state === 'current' && <span className="tl-badge today">진행 중</span>}
                      {p.state === 'done' && <span className="tl-badge done">완료 ✓</span>}
                    </div>
                    <div className="ph-meta">
                      {p.repRange[0]}–{p.repRange[1]}회 · 강도 {p.intensity}
                    </div>
                    <div className="ph-goal">{p.goal}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {status && <p className={statusError ? 'status error' : 'status'}>{status}</p>}

      {session && (
        <section className="session">
          {session.exercises.length === 0 && (
            <p className="muted">이 부위에 등록된 운동이 없어요.</p>
          )}
          {session.exercises.map((ex, ei) => (
            <div className="card ex" key={ex.id + ei}>
              <div className="ex-head">
                {ex.image && (
                  <img
                    className="ex-img"
                    src={ex.image}
                    alt={ex.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <div className="ex-info">
                  <div className="ex-name">{ex.name}</div>
                  <div className="ex-meta">
                    {ex.category} · {SCHEME_LABEL[ex.setScheme] ?? ex.setScheme}
                    {ex.assist ? ' · 보조' : ''}
                  </div>
                  {ex.location && (
                    <div className="ex-loc">
                      📍 {ex.location} <span className="ex-loc-note">(브랜드·라인 참고)</span>
                    </div>
                  )}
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
                          min={0}
                          step={2.5}
                          value={s.weight ?? ''}
                          placeholder="-"
                          onChange={(e) => {
                            const v = e.target.value;
                            const n = Number(v);
                            // 음수·NaN 입력 거부(유효하지 않은 중량이 다음 추천 기준이 되는 것 방지)
                            patchSet(ei, si, {
                              weight: v === '' || !Number.isFinite(n) || n < 0 ? null : n,
                            });
                          }}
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
