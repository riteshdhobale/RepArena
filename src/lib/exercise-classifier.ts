import type { PoseLandmark, ExerciseType } from '@/lib/types';
import { extractFeatures, averageAngle, type PoseFeatures } from './pose-features';

export interface ClassificationResult {
  exercise: ExerciseType;
  confidence: number;
  features: PoseFeatures;
}

export function classifyExercise(
  landmarks: PoseLandmark[],
  prevFeatures: PoseFeatures | null
): ClassificationResult {
  const features = extractFeatures(landmarks);

  if (!features.valid) {
    return { exercise: 'unknown', confidence: 0, features };
  }

  const avgElbow = averageAngle(features.leftElbowAngle, features.rightElbowAngle);
  const avgKnee = averageAngle(features.leftKneeAngle, features.rightKneeAngle);
  const avgHip = averageAngle(features.leftHipAngle, features.rightHipAngle);

  // 1. Push-up: Horizontal torso (torso angle with vertical > 48 deg)
  if (features.torsoAngle > 48) {
    const confidence = features.torsoAngle > 65 ? 0.94 : 0.84;
    return { exercise: 'push_up', confidence, features };
  }

  // 2. Jumping Jack: Arms elevated / wide spread and active foot spread
  if (
    (features.armSpread > 0.45 && features.handHeight < 0.4) ||
    (features.armSpread > 0.55 && features.footSpread > 0.25)
  ) {
    return { exercise: 'jumping_jack', confidence: 0.9, features };
  }

  // 3. Lunge: Unilateral knee flexion asymmetry with upright torso
  const kneeDiff =
    features.leftKneeAngle > 0 && features.rightKneeAngle > 0
      ? Math.abs(features.leftKneeAngle - features.rightKneeAngle)
      : 0;

  if (features.torsoAngle < 40 && kneeDiff > 25 && avgKnee < 150 && avgKnee > 0) {
    return { exercise: 'lunge', confidence: 0.86, features };
  }

  // 4. Squat: Bilateral knee bending with upright/neutral torso
  if (features.torsoAngle < 45 && avgKnee < 150 && avgKnee > 0 && kneeDiff <= 25) {
    return { exercise: 'squat', confidence: 0.88, features };
  }

  // 5. Standing Idle: Upright posture with extended limbs
  if (avgKnee > 155 && (avgHip > 150 || avgHip === 0) && features.armSpread < 0.38) {
    return { exercise: 'idle', confidence: 0.92, features };
  }

  // Dynamic movement disambiguation from previous frame
  if (prevFeatures) {
    const prevAvgKnee = averageAngle(prevFeatures.leftKneeAngle, prevFeatures.rightKneeAngle);
    if (avgKnee > 0 && prevAvgKnee > 0 && avgKnee < prevAvgKnee - 4 && features.torsoAngle < 45) {
      if (kneeDiff > 25) return { exercise: 'lunge', confidence: 0.78, features };
      return { exercise: 'squat', confidence: 0.8, features };
    }
  }

  return { exercise: 'unknown', confidence: 0.5, features };
}
