// 운동 로드맵 엔진 (3단계).
//  · 매크로: 6개월(26주) 주기화 — 적응→근비대→근력→피크→디로드
//  · 메조:   주 3~4일 분할(부위 묶음)
//  · 마이크로: 이번 주 진행도 기준 '오늘 할 세션'
// "오늘은 어디?"를 요일이 아니라 분할 + 운동 이력으로 계산한다.

export const MUSCLES = ['등', '가슴', '하체', '어깨', '팔', '코어'] as const;
export type Muscle = (typeof MUSCLES)[number];

// ── 주간 분할(메조) ─────────────────────────────────────────────
export type Freq = 3 | 4;

// getDay(0=일 .. 6=토) → 한글 라벨. 표시는 월요일부터.
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const; // 월~일

// 선택한 운동일 수에 맞는 분할(3일 이하 → 3분할, 그 이상 → 4분할 반복).
export function splitFor(count: number): SplitDay[] {
  return count <= 3 ? SPLITS[3] : SPLITS[4];
}

export interface SplitDay {
  key: string;
  name: string; // 밀기 / 등 ...
  focus: string; // 표시용 '가슴·어깨'
  muscles: Muscle[]; // 이 세션에서 다루는 부위
}

// 6부위를 주 N회로 분할(각 부위 주 1회).
export const SPLITS: Record<Freq, SplitDay[]> = {
  3: [
    { key: 'push', name: '밀기', focus: '가슴·어깨', muscles: ['가슴', '어깨'] },
    { key: 'pull', name: '당기기', focus: '등·팔', muscles: ['등', '팔'] },
    { key: 'legs', name: '하체·코어', focus: '하체·코어', muscles: ['하체', '코어'] },
  ],
  4: [
    { key: 'back', name: '등', focus: '등', muscles: ['등'] },
    { key: 'chest', name: '가슴', focus: '가슴', muscles: ['가슴'] },
    { key: 'legs', name: '하체·코어', focus: '하체·코어', muscles: ['하체', '코어'] },
    { key: 'arms', name: '어깨·팔', focus: '어깨·팔', muscles: ['어깨', '팔'] },
  ],
};

// ── 매크로(6개월) 단계 ──────────────────────────────────────────
export const MACRO_WEEKS = 26; // 약 6개월

export type PhaseTone = 'adapt' | 'hyper' | 'strength' | 'peak' | 'deload';

export interface Phase {
  key: PhaseTone;
  name: string;
  weeks: number;
  repRange: [number, number];
  intensity: '낮음' | '중간' | '높음' | '매우 높음';
  weightFactor: number; // 탑세트 대비 중량 계수(디로드↓ 피크↑)
  goal: string;
}

// 4 + 8 + 8 + 4 + 2 = 26주
export const PHASES: Phase[] = [
  { key: 'adapt', name: '적응기', weeks: 4, repRange: [15, 20], intensity: '낮음', weightFactor: 0.8, goal: '자세·관절 적응, 운동 습관화' },
  { key: 'hyper', name: '근비대기', weeks: 8, repRange: [10, 15], intensity: '중간', weightFactor: 0.9, goal: '볼륨 중심으로 근육량 키우기' },
  { key: 'strength', name: '근력기', weeks: 8, repRange: [6, 10], intensity: '높음', weightFactor: 1.0, goal: '중량을 올려 최대근력 발달' },
  { key: 'peak', name: '피크기', weeks: 4, repRange: [3, 6], intensity: '매우 높음', weightFactor: 1.05, goal: '고강도 저반복으로 정점 자극' },
  { key: 'deload', name: '디로드', weeks: 2, repRange: [12, 15], intensity: '낮음', weightFactor: 0.6, goal: '가볍게 회복하고 다음 사이클 준비' },
];

// ── 공통 타입 ───────────────────────────────────────────────────
export interface HistoryItem {
  date: string; // YYYY-MM-DD (로컬)
  muscle: string;
  exercises: unknown[];
}

export type RecoveryStatus = 'fresh' | 'ready' | 'recovering';

export interface RecoveryInfo {
  muscle: Muscle;
  lastDate: string | null;
  daysSince: number | null;
  status: RecoveryStatus;
}

const RECOVERY_DAYS = 2;

// ── 날짜 유틸 ───────────────────────────────────────────────────
export function localDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function daysBetween(fromStr: string, toStr: string): number {
  return Math.round((parseLocal(toStr).getTime() - parseLocal(fromStr).getTime()) / 86_400_000);
}

function addDays(dateStr: string, n: number): string {
  const d = parseLocal(dateStr);
  d.setDate(d.getDate() + n);
  return localDate(d);
}

// 주차 회전 기준점(월요일). 2024-01-01은 월요일.
const EPOCH_MONDAY = '2024-01-01';

// 그 날이 속한 주의 시작(월요일) 날짜.
function weekStart(dateStr: string): string {
  const d = parseLocal(dateStr);
  const dow = (d.getDay() + 6) % 7; // 0=월 .. 6=일
  d.setDate(d.getDate() - dow);
  return localDate(d);
}

// 완료 세트(done)가 하나라도 있는 세션만 '운동한 것'으로 인정.
// 생성만 하고 체크 없이 저장한 세션이 주간 완료·회복에 잡히지 않도록.
function isCompleted(s: HistoryItem): boolean {
  const exercises = s.exercises as Array<{ sets?: Array<{ done?: boolean }> }>;
  return (
    Array.isArray(exercises) &&
    exercises.some((e) => Array.isArray(e?.sets) && e.sets.some((st) => st?.done))
  );
}

function trainedOnly(history: readonly HistoryItem[]): HistoryItem[] {
  return history
    .filter((s) => !!s.muscle && isCompleted(s))
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); // 내림차순
}

// ── 주간 스케줄 + 오늘 계획(마이크로) ───────────────────────────
export type EntryState = 'done' | 'today' | 'missed' | 'upcoming';

export interface WeekEntry {
  weekday: number; // getDay (0=일)
  label: string; // 월
  date: string; // YYYY-MM-DD (이번 주)
  day: SplitDay; // 배정된 분할 세션
  state: EntryState;
}

export interface WeekPlan {
  date: string; // 오늘
  schedule: number[]; // 선택한 운동 요일(getDay)
  split: SplitDay[]; // 사용 중인 분할
  entries: WeekEntry[]; // 이번 주 일정(월→일 순)
  today: WeekEntry | null; // 오늘 세션(오늘이 운동일일 때)
  next: WeekEntry | null; // 다음 예정 세션
  isTrainingDay: boolean; // 오늘이 선택한 운동일인지
  doneToday: boolean;
  isRest: boolean; // 오늘 쉬는 날(또는 오늘 운동 완료)
  reason: string;
  weekDone: number; // 이번 주 완료 세션 수
  weekTarget: number; // 이번 주 선택한 운동일 수
  recovery: RecoveryInfo[];
}

// 운동 이력 + 이번 주 선택 요일 → 주간 일정 & 오늘 세션.
// 선택한 요일에 분할 세션을 순서대로 배정하고, 오늘이 운동일이면 해당 세션을 추천한다.
export function planWeek(
  history: readonly HistoryItem[],
  schedule: readonly number[],
  now: Date = new Date(),
): WeekPlan {
  const today = localDate(now);
  const ws = weekStart(today);
  const trained = trainedOnly(history);
  const trainedDates = new Set(trained.map((s) => s.date));

  // 선택 요일을 월→일 순서로 정렬.
  const ordered = [...new Set(schedule)].sort(
    (a, b) => WEEK_ORDER.indexOf(a as 0) - WEEK_ORDER.indexOf(b as 0),
  );
  const split = splitFor(ordered.length);

  // 주차마다 분할 시작점을 이어붙여, 저빈도(주 1~2일)에서도 모든 부위가 결국 순환하도록.
  const weekIdx = Math.floor(daysBetween(EPOCH_MONDAY, ws) / 7);
  const baseIdx = (((weekIdx * ordered.length) % split.length) + split.length) % split.length;

  const entries: WeekEntry[] = ordered.map((wd, i) => {
    const pos = (wd + 6) % 7; // 월=0
    const date = addDays(ws, pos);
    const done = trainedDates.has(date);
    const state: EntryState = done
      ? 'done'
      : date === today
        ? 'today'
        : date < today
          ? 'missed'
          : 'upcoming';
    return {
      weekday: wd,
      label: WEEKDAYS[wd],
      date,
      day: split[(baseIdx + i) % split.length],
      state,
    };
  });

  const todayWd = now.getDay();
  const isTrainingDay = ordered.includes(todayWd);
  const doneToday = trainedDates.has(today);
  const todayEntry = entries.find((e) => e.date === today) ?? null;
  const next = entries.find((e) => e.date >= today && e.state !== 'done') ?? null;
  const weekDone = entries.filter((e) => e.state === 'done').length;
  const weekTarget = ordered.length;

  let isRest: boolean;
  let reason: string;
  if (!isTrainingDay) {
    isRest = true;
    reason = next
      ? `오늘은 쉬는 날 — 다음 운동일은 ${next.label}요일 ${next.day.name}(${next.day.focus})`
      : '이번 주 운동할 요일을 선택해 주세요';
  } else if (doneToday) {
    isRest = true;
    reason = next
      ? `오늘 운동 완료 ✓ · 다음은 ${next.label}요일 ${next.day.name}`
      : `오늘 운동 완료 ✓ · 이번 주 ${weekTarget}회 모두 끝냈어요`;
  } else {
    isRest = false;
    reason = `오늘은 ${todayEntry?.day.name ?? ''}(${todayEntry?.day.focus ?? ''}) 하는 날이에요 · 이번 주 ${weekDone}/${weekTarget}회`;
  }

  // 부위별 회복 현황(세션 focus 라벨에 부위명이 포함되는지로 매칭).
  const recovery: RecoveryInfo[] = MUSCLES.map((m) => {
    const hit = trained.find((s) => s.muscle === m || s.muscle.includes(m));
    const lastDate = hit?.date ?? null;
    const daysSince = lastDate ? daysBetween(lastDate, today) : null;
    const status: RecoveryStatus =
      daysSince == null ? 'fresh' : daysSince >= RECOVERY_DAYS ? 'ready' : 'recovering';
    return { muscle: m, lastDate, daysSince, status };
  });

  return {
    date: today,
    schedule: ordered,
    split,
    entries,
    today: todayEntry,
    next,
    isTrainingDay,
    doneToday,
    isRest,
    reason,
    weekDone,
    weekTarget,
    recovery,
  };
}

// ── 매크로사이클(6개월) ─────────────────────────────────────────
export interface MacroPhase extends Phase {
  index: number;
  startWeek: number; // 1-based
  endWeek: number;
  startDate: string;
  endDate: string;
  state: 'done' | 'current' | 'upcoming';
}

export interface Macrocycle {
  startDate: string; // 이번 사이클 시작
  endDate: string; // 이번 사이클 종료
  totalWeeks: number;
  currentWeek: number; // 1-based
  cycle: number; // 몇 번째 6개월 사이클인지(1-based)
  progress: number; // 0..1
  phases: MacroPhase[];
  current: MacroPhase | null;
}

// 프로그램 시작일(첫 운동일 또는 오늘) 기준으로 6개월 로드맵을 만든다.
// 26주를 넘기면 다음 사이클로 반복.
export function buildMacrocycle(startDate: string | null, now: Date = new Date()): Macrocycle {
  const today = localDate(now);
  const anchor = startDate ?? today;
  const cycleLen = MACRO_WEEKS * 7; // 182일

  const rawElapsed = Math.max(0, daysBetween(anchor, today));
  const cycle = Math.floor(rawElapsed / cycleLen) + 1;
  const elapsed = rawElapsed % cycleLen;
  const cycleStart = addDays(anchor, (cycle - 1) * cycleLen);
  const currentWeek = Math.floor(elapsed / 7) + 1;

  let wk = 1;
  const phases: MacroPhase[] = PHASES.map((p, index) => {
    const startWeek = wk;
    const endWeek = wk + p.weeks - 1;
    wk = endWeek + 1;
    const state: MacroPhase['state'] =
      currentWeek > endWeek ? 'done' : currentWeek >= startWeek ? 'current' : 'upcoming';
    return {
      ...p,
      index,
      startWeek,
      endWeek,
      startDate: addDays(cycleStart, (startWeek - 1) * 7),
      endDate: addDays(cycleStart, endWeek * 7 - 1),
      state,
    };
  });

  return {
    startDate: cycleStart,
    endDate: addDays(cycleStart, cycleLen - 1),
    totalWeeks: MACRO_WEEKS,
    currentWeek,
    cycle,
    progress: Math.min(1, elapsed / cycleLen),
    phases,
    current: phases.find((p) => p.state === 'current') ?? null,
  };
}

// 운동 이력에서 첫 운동일(없으면 null).
export function firstTrainedDate(history: readonly HistoryItem[]): string | null {
  const trained = trainedOnly(history);
  return trained.length ? trained[trained.length - 1].date : null;
}

// 하위 호환: 기록 없이 호출되는 초기 기본값(첫 분할일 라벨).
export function todayMuscle(): string {
  return SPLITS[4][0].focus;
}
