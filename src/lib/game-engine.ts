import type { ExerciseType, RepResult } from '@/lib/types';
import { getFormQuality } from '@/lib/types';

export interface DamageResult {
  damage: number;
  combo: number;
  qualityLabel: string;
  qualityColor: string;
  isCritical: boolean;
  isInvalid: boolean;
}

const BASE_DAMAGE: Record<ExerciseType, number> = {
  push_up: 10,
  squat: 8,
  jumping_jack: 6,
  lunge: 15,
  idle: 0,
  unknown: 0,
};

const COMBO_MULTIPLIERS = [1.0, 1.1, 1.2, 1.3, 1.5, 1.7, 2.0];

export function calculateDamage(
  exercise: ExerciseType,
  formScore: number,
  comboCount: number,
  confidence: number
): DamageResult {
  const baseDamage = BASE_DAMAGE[exercise] || 0;
  const quality = getFormQuality(formScore);

  if (formScore < 50 || !baseDamage) {
    return {
      damage: 0,
      combo: 0,
      qualityLabel: quality.label,
      qualityColor: quality.color,
      isCritical: false,
      isInvalid: true,
    };
  }

  // Form multiplier
  let formMultiplier = 1.0;
  if (formScore >= 90) formMultiplier = 1.5;
  else if (formScore >= 75) formMultiplier = 1.2;
  else if (formScore >= 50) formMultiplier = 0.7;

  // Combo multiplier (capped)
  const comboIdx = Math.min(comboCount, COMBO_MULTIPLIERS.length - 1);
  const comboMult = COMBO_MULTIPLIERS[comboIdx];

  // Confidence scaling
  const confidenceScale = Math.min(1, confidence);

  const damage = Math.round(
    baseDamage * formMultiplier * comboMult * confidenceScale
  );

  return {
    damage,
    combo: comboCount + 1,
    qualityLabel: quality.label,
    qualityColor: quality.color,
    isCritical: formScore >= 90,
    isInvalid: false,
  };
}

export function calculateCalories(exercise: ExerciseType, reps: number): number {
  const caloriesPerRep: Record<ExerciseType, number> = {
    push_up: 0.5,
    squat: 0.32,
    jumping_jack: 0.28,
    lunge: 0.45,
    idle: 0,
    unknown: 0,
  };
  return Math.round((caloriesPerRep[exercise] || 0) * reps * 10) / 10;
}

export interface GamePlayerStats {
  reps: number;
  validReps: number;
  damage: number;
  combo: number;
  maxCombo: number;
  bestRep: RepResult | null;
  exerciseStats: Partial<Record<ExerciseType, { reps: number; avgForm: number }>>;
}

export function createPlayerStats(): GamePlayerStats {
  return {
    reps: 0,
    validReps: 0,
    damage: 0,
    combo: 0,
    maxCombo: 0,
    bestRep: null,
    exerciseStats: {},
  };
}

export function updatePlayerStats(
  stats: GamePlayerStats,
  rep: RepResult,
  damage: number
): GamePlayerStats {
  const newStats = { ...stats };
  newStats.reps += 1;
  if (rep.valid) {
    newStats.validReps += 1;
    newStats.combo += 1;
    newStats.maxCombo = Math.max(newStats.maxCombo, newStats.combo);
  } else {
    newStats.combo = 0;
  }
  newStats.damage += damage;

  if (!newStats.bestRep || rep.form_score > newStats.bestRep.form_score) {
    newStats.bestRep = rep;
  }

  const exStat = newStats.exerciseStats[rep.exercise] || { reps: 0, avgForm: 0 };
  const newReps = exStat.reps + 1;
  const newAvg = (exStat.avgForm * exStat.reps + rep.form_score) / newReps;
  newStats.exerciseStats = {
    ...newStats.exerciseStats,
    [rep.exercise]: { reps: newReps, avgForm: Math.round(newAvg) },
  };

  return newStats;
}
