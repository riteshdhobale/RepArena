import type { ExerciseType } from '@/lib/types';
import type { PoseFeatures } from './pose-features';
import { averageAngle } from './pose-features';

export interface FormAnalysisResult {
  score: number;
  errors: string[];
  confidence: number;
}

export function analyzeForm(
  exercise: ExerciseType,
  bottomFeatures: PoseFeatures | null,
  topFeatures: PoseFeatures | null,
  depthRatio: number
): FormAnalysisResult {
  if (!bottomFeatures || !bottomFeatures.valid) {
    return { score: 40, errors: ['no_detection'], confidence: 0.3 };
  }

  switch (exercise) {
    case 'push_up':
      return analyzePushUp(bottomFeatures, depthRatio);
    case 'squat':
      return analyzeSquat(bottomFeatures, depthRatio);
    case 'jumping_jack':
      return analyzeJumpingJack(bottomFeatures, topFeatures, depthRatio);
    case 'lunge':
      return analyzeLunge(bottomFeatures, depthRatio);
    default:
      return { score: 50, errors: ['unknown_exercise'], confidence: 0.3 };
  }
}

function analyzePushUp(f: PoseFeatures, depthRatio: number): FormAnalysisResult {
  const errors: string[] = [];
  let score = 100;

  const avgElbow = averageAngle(f.leftElbowAngle, f.rightElbowAngle);
  const avgHip = averageAngle(f.leftHipAngle, f.rightHipAngle);

  // Depth: elbow angle at bottom should be < 90 for full depth
  if (depthRatio < 0.5) {
    errors.push('insufficient_depth');
    score -= 25;
  } else if (depthRatio < 0.7) {
    errors.push('partial_depth');
    score -= 12;
  }

  // Body alignment: torso should be straight
  if (f.bodyAlignment > 0.15) {
    errors.push('hip_alignment');
    score -= 20;
  }

  // Hip sagging or piking: hip angle deviates from straight line
  if (avgHip < 140 || avgHip > 200) {
    errors.push('body_straightness');
    score -= 15;
  }

  // Elbow flare: elbows should be roughly 45 degrees
  if (avgElbow > 110 && avgElbow < 160) {
    // Elbows too flared or too tucked
    if (f.leftShoulderAngle > 100 || f.rightShoulderAngle > 100) {
      errors.push('elbow_position');
      score -= 10;
    }
  }

  score = Math.max(0, Math.min(100, score));
  return {
    score,
    errors,
    confidence: 0.85 + (depthRatio > 0.7 ? 0.05 : 0),
  };
}

function analyzeSquat(f: PoseFeatures, depthRatio: number): FormAnalysisResult {
  const errors: string[] = [];
  let score = 100;

  const avgKnee = averageAngle(f.leftKneeAngle, f.rightKneeAngle);
  const avgHip = averageAngle(f.leftHipAngle, f.rightHipAngle);

  // Depth: knee angle at bottom should be < 100 for full depth
  if (depthRatio < 0.5) {
    errors.push('insufficient_depth');
    score -= 25;
  } else if (depthRatio < 0.7) {
    errors.push('partial_depth');
    score -= 12;
  }

  // Torso angle: should stay relatively upright
  if (f.torsoAngle > 45) {
    errors.push('torso_lean');
    score -= 15;
  }

  // Knee tracking: both knees should bend similarly
  const kneeDiff = Math.abs(f.leftKneeAngle - f.rightKneeAngle);
  if (kneeDiff > 25) {
    errors.push('knee_tracking');
    score -= 15;
  }

  // Hip mobility
  if (avgHip > 130 && avgKnee < 110) {
    // Good hip flexion
  } else if (avgHip > 150) {
    errors.push('hip_mobility');
    score -= 10;
  }

  score = Math.max(0, Math.min(100, score));
  return { score, errors, confidence: 0.83 };
}

function analyzeJumpingJack(
  bottom: PoseFeatures,
  top: PoseFeatures | null,
  depthRatio: number
): FormAnalysisResult {
  const errors: string[] = [];
  let score = 100;

  // Arm spread at peak should be wide
  if (depthRatio < 0.5) {
    errors.push('insufficient_arm_spread');
    score -= 25;
  }

  // Foot separation
  if (bottom.footSpread < 0.2) {
    errors.push('insufficient_foot_spread');
    score -= 20;
  }

  // Symmetry: left and right should be similar
  if (top) {
    const armAsymmetry = Math.abs(top.leftShoulderAngle - top.rightShoulderAngle);
    if (armAsymmetry > 30) {
      errors.push('arm_symmetry');
      score -= 15;
    }
  }

  // Hand height: hands should reach above shoulders
  if (bottom.handHeight > 0.2) {
    errors.push('hand_height');
    score -= 15;
  }

  score = Math.max(0, Math.min(100, score));
  return { score, errors, confidence: 0.8 };
}

function analyzeLunge(f: PoseFeatures, depthRatio: number): FormAnalysisResult {
  const errors: string[] = [];
  let score = 100;

  const avgKnee = averageAngle(f.leftKneeAngle, f.rightKneeAngle);

  // Depth: front knee should bend significantly
  if (depthRatio < 0.5) {
    errors.push('insufficient_depth');
    score -= 25;
  }

  // Balance: knee angle difference indicates lunge stance
  const kneeDiff = Math.abs(f.leftKneeAngle - f.rightKneeAngle);
  if (kneeDiff < 20) {
    errors.push('stance_balance');
    score -= 15;
  }

  // Torso should be upright
  if (f.torsoAngle > 35) {
    errors.push('torso_lean');
    score -= 15;
  }

  // Hip alignment
  if (f.bodyAlignment > 0.15) {
    errors.push('hip_alignment');
    score -= 10;
  }

  score = Math.max(0, Math.min(100, score));
  return { score, errors, confidence: 0.78 };
}

export const FORM_ERROR_LABELS: Record<string, string> = {
  insufficient_depth: 'Lower your body further',
  partial_depth: 'Try to reach a deeper position',
  hip_alignment: 'Keep your hips aligned',
  body_straightness: 'Maintain a straighter back',
  elbow_position: 'Control your elbow position',
  torso_lean: 'Keep your torso more upright',
  knee_tracking: 'Keep your knees tracking correctly',
  hip_mobility: 'Work on hip mobility',
  insufficient_arm_spread: 'Spread your arms wider',
  insufficient_foot_spread: 'Step your feet further apart',
  arm_symmetry: 'Move both arms symmetrically',
  hand_height: 'Raise your hands higher',
  stance_balance: 'Check your lunge stance balance',
  no_detection: 'Could not detect body position',
  unknown_exercise: 'Unknown exercise type',
};
