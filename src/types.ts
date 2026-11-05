export type SetScheme = 'pyramid' | 'reverse' | 'straight';

export interface Exercise {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  category: string;
  machineType: string;
  type: '복합' | '고립';
  assist: boolean;
  setScheme: SetScheme;
  sets: number;
  repRange: [number, number];
}

export interface Equipment {
  id: string;
  name: string;
  brand: string | null;
  line: string | null;
  category: string;
  type: string;
  typeDetail: string;
  bodyPart: string | null;
  amount: number;
  image: string | null;
}

export interface WorkoutSet {
  weight: number | null;
  reps: number;
  done?: boolean;
}

export interface SessionExercise {
  id: string;
  name: string;
  category: string;
  setScheme: SetScheme;
  assist: boolean;
  sets: WorkoutSet[];
}

export interface Session {
  id: string; // `${date}-${muscle}`
  date: string; // YYYY-MM-DD (로컬 시간 기준)
  muscle: string;
  exercises: SessionExercise[];
  savedAt?: string;
}
