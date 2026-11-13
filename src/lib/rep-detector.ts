import type { ExerciseType, RepResult } from '@/lib/types';
import type { PoseFeatures } from './pose-features';
import { averageAngle } from './pose-features';

export type RepState = 'idle' | 'descending' | 'bottom' | 'ascending' | 'up';

export interface RepDetectionState {
  exercise: ExerciseType;
  state: RepState;
  repCount: number;
  bottomFeatures: PoseFeatures | null;
  topFeatures: PoseFeatures | null;
  stateTimer: number;
  stateEntryTime: number;
  lastRepTime: number;
  minDepthAngle: number;
  maxDepthAngle: number;
}

export interface ExerciseThresholds {
  topAngle: number;
  bottomAngle: number;
  type: 'angle_decrease' | 'spread_increase';
  getAngle: (f: PoseFeatures) => number;
}

export const THRESHOLDS: Record<string, ExerciseThresholds> = {
  push_up: {
    topAngle: 155,
    bottomAngle: 110,
    type: 'angle_decrease',
    getAngle: (f) => averageAngle(f.leftElbowAngle, f.rightElbowAngle),
  },
  squat: {
    topAngle: 155,
    bottomAngle: 120,
    type: 'angle_decrease',
    getAngle: (f) => averageAngle(f.leftKneeAngle, f.rightKneeAngle),
  },
  lunge: {
    topAngle: 155,
    bottomAngle: 125,
    type: 'angle_decrease',
    getAngle: (f) => {
      // For lunges, use the deeper (front) knee angle
      const lk = f.leftKneeAngle > 0 ? f.leftKneeAngle : 180;
      const rk = f.rightKneeAngle > 0 ? f.rightKneeAngle : 180;
      const minKnee = Math.min(lk, rk);
      return minKnee < 180 ? minKnee : averageAngle(f.leftKneeAngle, f.rightKneeAngle);
    },
  },
  jumping_jack: {
    topAngle: 0.30,
    bottomAngle: 0.60,
    type: 'spread_increase',
    getAngle: (f) => f.armSpread,
  },
};

export function getExerciseThresholds(exercise: ExerciseType): ExerciseThresholds {
  return THRESHOLDS[exercise] || THRESHOLDS.push_up;
}

export function createRepState(exercise: ExerciseType): RepDetectionState {
  return {
    exercise,
    state: 'idle',
    repCount: 0,
    bottomFeatures: null,
    topFeatures: null,
    stateTimer: 0,
    stateEntryTime: 0,
    lastRepTime: 0,
    minDepthAngle: 180,
    maxDepthAngle: 0,
  };
}

const STATE_TIMEOUT_MS = 7000;
const MIN_REP_INTERVAL_MS = 350;

export interface RepDetectionResult {
  repCompleted: boolean;
  state: RepState;
  repCount: number;
  bottomFeatures: PoseFeatures | null;
  currentAngle: number;
}

export function updateRepState(
  stateObj: RepDetectionState,
  features: PoseFeatures,
  timestamp: number,
  _confidence = 1
): RepDetectionResult {
  const thresholds = getExerciseThresholds(stateObj.exercise);
  if (!features.valid) {
    return {
      repCompleted: false,
      state: stateObj.state,
      repCount: stateObj.repCount,
      bottomFeatures: stateObj.bottomFeatures,
      currentAngle: 0,
    };
  }

  const currentAngle = thresholds.getAngle(features);
  const { topAngle, bottomAngle, type } = thresholds;

  // Timeout: reset to idle if stuck in non-idle state for too long without movement
  if (stateObj.state !== 'idle' && timestamp - stateObj.stateEntryTime > STATE_TIMEOUT_MS) {
    stateObj.state = 'idle';
    stateObj.stateEntryTime = timestamp;
    stateObj.minDepthAngle = 180;
    stateObj.maxDepthAngle = 0;
  }

  // Handle standard angular decrease movements (Push-up, Squat, Lunge)
  if (type === 'angle_decrease') {
    switch (stateObj.state) {
      case 'idle':
      case 'up':
        // Start descent when angle drops significantly below top extension
        if (currentAngle < topAngle - 15 && currentAngle > 30) {
          stateObj.state = 'descending';
          stateObj.stateEntryTime = timestamp;
          stateObj.topFeatures = features;
          stateObj.minDepthAngle = currentAngle;
          stateObj.maxDepthAngle = currentAngle;
        }
        break;

      case 'descending':
        if (currentAngle < stateObj.minDepthAngle && currentAngle > 30) {
          stateObj.minDepthAngle = currentAngle;
          stateObj.bottomFeatures = features;
        }

        // Reached bottom depth inflection region
        if (currentAngle <= bottomAngle + 5 && currentAngle > 30) {
          stateObj.state = 'bottom';
          stateObj.stateEntryTime = timestamp;
          stateObj.bottomFeatures = features;
        } else if (currentAngle >= topAngle - 5) {
          // Aborted descent without reaching bottom
          stateObj.state = 'idle';
          stateObj.stateEntryTime = timestamp;
        }
        break;

      case 'bottom':
        // Update deepest point observed
        if (currentAngle < stateObj.minDepthAngle && currentAngle > 30) {
          stateObj.minDepthAngle = currentAngle;
          stateObj.bottomFeatures = features;
        }

        // Transition to ascending as soon as angle begins rising back up
        if (currentAngle > stateObj.minDepthAngle + 8 || timestamp - stateObj.stateEntryTime > 1500) {
          stateObj.state = 'ascending';
          stateObj.stateEntryTime = timestamp;
          stateObj.maxDepthAngle = currentAngle;
        }
        break;

      case 'ascending':
        if (currentAngle > stateObj.maxDepthAngle) {
          stateObj.maxDepthAngle = currentAngle;
        }

        // Returned to top position: Full repetition completed!
        if (currentAngle >= topAngle - 10) {
          // Debounce rapid frame artifacts
          if (timestamp - stateObj.lastRepTime > MIN_REP_INTERVAL_MS) {
            stateObj.repCount += 1;
            stateObj.lastRepTime = timestamp;
            stateObj.state = 'up';
            stateObj.stateEntryTime = timestamp;
            const capturedBottom = stateObj.bottomFeatures || features;

            // Reset trackers for next repetition
            stateObj.minDepthAngle = 180;
            stateObj.maxDepthAngle = 0;

            return {
              repCompleted: true,
              state: 'up',
              repCount: stateObj.repCount,
              bottomFeatures: capturedBottom,
              currentAngle,
            };
          }
        } else if (currentAngle < stateObj.minDepthAngle && timestamp - stateObj.stateEntryTime > 2500) {
          // Bounced back to bottom
          stateObj.state = 'bottom';
          stateObj.stateEntryTime = timestamp;
        }
        break;
    }
  } else {
    // Handle spreading / jumping movements (Jumping Jack)
    // Resting: small armSpread (< 0.35)
    // Apex: wide armSpread (> 0.55) or hands overhead
    const spread = currentAngle;
    const isHandsRaised = features.handHeight < 0.38;

    switch (stateObj.state) {
      case 'idle':
      case 'up':
        // User jumps out and raises arms
        if (spread > topAngle + 0.12 || isHandsRaised) {
          stateObj.state = 'descending'; // 'expanding' phase
          stateObj.stateEntryTime = timestamp;
          stateObj.topFeatures = features;
          stateObj.maxDepthAngle = spread;
        }
        break;

      case 'descending':
        if (spread > stateObj.maxDepthAngle) {
          stateObj.maxDepthAngle = spread;
          stateObj.bottomFeatures = features;
        }

        // Reached apex expansion
        if (spread >= bottomAngle - 0.05 || isHandsRaised) {
          stateObj.state = 'bottom'; // 'apex' phase
          stateObj.stateEntryTime = timestamp;
          stateObj.bottomFeatures = features;
        }
        break;

      case 'bottom':
        if (spread > stateObj.maxDepthAngle) {
          stateObj.maxDepthAngle = spread;
          stateObj.bottomFeatures = features;
        }

        // Begun returning hands down
        if (spread < stateObj.maxDepthAngle - 0.08 || !isHandsRaised) {
          stateObj.state = 'ascending'; // 'returning' phase
          stateObj.stateEntryTime = timestamp;
        }
        break;

      case 'ascending':
        // Returned to resting stance
        if (spread <= topAngle + 0.08 && !isHandsRaised) {
          if (timestamp - stateObj.lastRepTime > MIN_REP_INTERVAL_MS) {
            stateObj.repCount += 1;
            stateObj.lastRepTime = timestamp;
            stateObj.state = 'up';
            stateObj.stateEntryTime = timestamp;
            const capturedBottom = stateObj.bottomFeatures || features;

            stateObj.maxDepthAngle = 0;
            return {
              repCompleted: true,
              state: 'up',
              repCount: stateObj.repCount,
              bottomFeatures: capturedBottom,
              currentAngle: spread,
            };
          }
        }
        break;
    }
  }

  return {
    repCompleted: false,
    state: stateObj.state,
    repCount: stateObj.repCount,
    bottomFeatures: stateObj.bottomFeatures,
    currentAngle,
  };
}

export function createRepResult(
  repId: number,
  exercise: ExerciseType,
  formScore: number,
  errors: string[],
  confidence: number
): RepResult {
  return {
    rep_id: repId,
    exercise,
    valid: formScore >= 50,
    form_score: formScore,
    errors,
    confidence: Math.round(confidence * 100) / 100,
    timestamp: Date.now(),
  };
}
