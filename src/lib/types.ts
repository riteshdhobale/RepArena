export type ExerciseType = 'push_up' | 'squat' | 'jumping_jack' | 'lunge' | 'idle' | 'unknown';

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
  name?: string;
}

export interface RepResult {
  rep_id: number;
  exercise: ExerciseType;
  valid: boolean;
  form_score: number;
  errors: string[];
  confidence: number;
  timestamp: number;
}

export interface WorkoutStats {
  exercise: ExerciseType;
  duration_seconds: number;
  total_reps: number;
  valid_reps: number;
  average_form_score: number;
  calories_estimate: number;
  rep_results: RepResult[];
}

export interface CoachingFeedback {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  next_target: string;
}

export type GameRoomStatus = 'waiting' | 'countdown' | 'active' | 'ended';

export interface GameRoom {
  id: string;
  room_code: string;
  host_id: string;
  status: GameRoomStatus;
  boss_hp: number;
  max_players: number;
  game_duration: number;
  exercise_types: string[];
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
}

export interface GamePlayer {
  id: string;
  room_id: string;
  user_id: string;
  username: string;
  is_ready: boolean;
  reps: number;
  damage: number;
  score: number;
  joined_at: string;
}

export interface GameEvent {
  id: string;
  room_id: string;
  user_id: string;
  username: string;
  event_type: string;
  exercise: string | null;
  form_score: number | null;
  damage: number;
  combo: number;
  timestamp: number;
}

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  total_reps: number;
  total_workouts: number;
  best_form_score: number;
  current_streak: number;
  created_at: string;
}

export interface FormQuality {
  label: 'Critical Hit' | 'Strong Hit' | 'Weak Hit' | 'No Damage';
  color: string;
  min_score: number;
}

export const FORM_QUALITIES: FormQuality[] = [
  { label: 'Critical Hit', color: 'var(--success)', min_score: 90 },
  { label: 'Strong Hit', color: 'var(--accent)', min_score: 75 },
  { label: 'Weak Hit', color: 'var(--warning)', min_score: 50 },
  { label: 'No Damage', color: 'var(--destructive)', min_score: 0 },
];

export function getFormQuality(score: number): FormQuality {
  return FORM_QUALITIES.find((q) => score >= q.min_score) ?? FORM_QUALITIES[FORM_QUALITIES.length - 1];
}

export const EXERCISE_LABELS: Record<ExerciseType, string> = {
  push_up: 'Push-Up',
  squat: 'Squat',
  jumping_jack: 'Jumping Jack',
  lunge: 'Lunge',
  idle: 'Idle',
  unknown: 'Unknown',
};

export const EXERCISE_GAME_ACTIONS: Record<ExerciseType, { label: string; icon: string; color: string }> = {
  push_up: { label: 'Attack', icon: 'sword', color: 'var(--destructive)' },
  squat: { label: 'Shield', icon: 'shield', color: 'var(--accent)' },
  jumping_jack: { label: 'Energy', icon: 'zap', color: 'var(--warning)' },
  lunge: { label: 'Special', icon: 'flame', color: 'var(--success)' },
  idle: { label: '—', icon: 'minus', color: 'var(--muted-foreground)' },
  unknown: { label: '—', icon: 'minus', color: 'var(--muted-foreground)' },
};
