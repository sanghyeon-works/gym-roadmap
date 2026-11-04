// 로드맵(매크로) 최소 버전: 요일 고정 분할 + 오늘 부위.
export const MUSCLES = ['등', '가슴', '하체', '어깨', '팔', '코어'] as const;

// 요일(0=일) → 부위
const SPLIT: Record<number, string> = {
  0: '휴식',
  1: '등',
  2: '가슴',
  3: '하체',
  4: '어깨',
  5: '팔',
  6: '코어',
};

export function todayMuscle(d: Date = new Date()): string {
  const m = SPLIT[d.getDay()];
  return m === '휴식' ? '등' : m;
}

// 로컬(KST) 기준 YYYY-MM-DD. UTC toISOString()을 쓰면 자정~오전 날짜가 어긋남.
export function localDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
