import type { PoseLandmark } from '@/lib/types';

// MediaPipe 33 landmark indices
export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_FOOT: 29,
  RIGHT_FOOT: 30,
} as const;

// MoveNet COCO 17 landmark indices
export const MOVENET_LANDMARKS = {
  NOSE: 0,
  LEFT_EYE: 1,
  RIGHT_EYE: 2,
  LEFT_EAR: 3,
  RIGHT_EAR: 4,
  LEFT_SHOULDER: 5,
  RIGHT_SHOULDER: 6,
  LEFT_ELBOW: 7,
  RIGHT_ELBOW: 8,
  LEFT_WRIST: 9,
  RIGHT_WRIST: 10,
  LEFT_HIP: 11,
  RIGHT_HIP: 12,
  LEFT_KNEE: 13,
  RIGHT_KNEE: 14,
  LEFT_ANKLE: 15,
  RIGHT_ANKLE: 16,
} as const;

export interface LandmarkData {
  landmarks: PoseLandmark[];
  timestamp: number;
}

export function calculateAngle(
  a: PoseLandmark,
  b: PoseLandmark,
  c: PoseLandmark
): number {
  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return Math.round(angle * 10) / 10;
}

export function calculateDistance(
  a: PoseLandmark,
  b: PoseLandmark
): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

export function midpoint(
  a: PoseLandmark,
  b: PoseLandmark
): PoseLandmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: (a.visibility + b.visibility) / 2,
  };
}

export type LandmarkKey =
  | 'nose'
  | 'left_shoulder'
  | 'right_shoulder'
  | 'left_elbow'
  | 'right_elbow'
  | 'left_wrist'
  | 'right_wrist'
  | 'left_hip'
  | 'right_hip'
  | 'left_knee'
  | 'right_knee'
  | 'left_ankle'
  | 'right_ankle';

export function getLandmark(
  landmarks: PoseLandmark[],
  indexOrKey: number | LandmarkKey
): PoseLandmark | null {
  if (!landmarks || landmarks.length === 0) return null;

  // 1. Direct name lookup if key is a string
  if (typeof indexOrKey === 'string') {
    const byName = landmarks.find((lm) => lm.name === indexOrKey);
    if (byName && (byName.visibility === undefined || byName.visibility >= 0.2)) {
      return byName;
    }

    // Resolve index based on model type (MoveNet 17 vs MediaPipe 33)
    const isMoveNet = landmarks.length <= 17;
    const indexMap: Record<LandmarkKey, number> = isMoveNet
      ? {
          nose: 0,
          left_shoulder: 5,
          right_shoulder: 6,
          left_elbow: 7,
          right_elbow: 8,
          left_wrist: 9,
          right_wrist: 10,
          left_hip: 11,
          right_hip: 12,
          left_knee: 13,
          right_knee: 14,
          left_ankle: 15,
          right_ankle: 16,
        }
      : {
          nose: 0,
          left_shoulder: 11,
          right_shoulder: 12,
          left_elbow: 13,
          right_elbow: 14,
          left_wrist: 15,
          right_wrist: 16,
          left_hip: 23,
          right_hip: 24,
          left_knee: 25,
          right_knee: 26,
          left_ankle: 27,
          right_ankle: 28,
        };

    const idx = indexMap[indexOrKey];
    if (idx !== undefined && idx < landmarks.length) {
      const lm = landmarks[idx];
      if (lm && (lm.visibility === undefined || lm.visibility >= 0.2)) {
        return lm;
      }
    }
    return null;
  }

  // 2. Numeric index lookup
  let index = indexOrKey;
  // If a MediaPipe index (> 16) is passed into a MoveNet 17-point array, remap it
  if (landmarks.length <= 17 && index > 16) {
    const mpToMovenet: Record<number, number> = {
      11: 5, 12: 6, 13: 7, 14: 8, 15: 9, 16: 10,
      23: 11, 24: 12, 25: 13, 26: 14, 27: 15, 28: 16,
    };
    if (mpToMovenet[index] !== undefined) {
      index = mpToMovenet[index];
    } else {
      return null;
    }
  }

  if (index < 0 || index >= landmarks.length) return null;
  const lm = landmarks[index];
  if (!lm || (lm.visibility !== undefined && lm.visibility < 0.2)) return null;
  return lm;
}

export function normalizeLandmarks(
  landmarks: PoseLandmark[]
): PoseLandmark[] {
  const leftHip = getLandmark(landmarks, 'left_hip');
  const rightHip = getLandmark(landmarks, 'right_hip');
  const leftShoulder = getLandmark(landmarks, 'left_shoulder');
  const rightShoulder = getLandmark(landmarks, 'right_shoulder');

  const hip = leftHip && rightHip ? midpoint(leftHip, rightHip) : leftHip || rightHip;
  const shoulder = leftShoulder && rightShoulder ? midpoint(leftShoulder, rightShoulder) : leftShoulder || rightShoulder;

  if (!hip) return landmarks;
  const center = hip;
  const torsoLength = shoulder ? calculateDistance(center, shoulder) : 0.3;
  const scale = torsoLength > 0.05 ? torsoLength : 0.3;

  return landmarks.map((lm) => ({
    x: (lm.x - center.x) / scale,
    y: (lm.y - center.y) / scale,
    z: (lm.z - center.z) / scale,
    visibility: lm.visibility,
    name: lm.name,
  }));
}

export interface PoseFeatures {
  leftElbowAngle: number;
  rightElbowAngle: number;
  leftShoulderAngle: number;
  rightShoulderAngle: number;
  leftHipAngle: number;
  rightHipAngle: number;
  leftKneeAngle: number;
  rightKneeAngle: number;
  bodyAlignment: number;
  hipShoulderDistance: number;
  handFeetDistance: number;
  armSpread: number;
  footSpread: number;
  handHeight: number;
  torsoAngle: number;
  valid: boolean;
}

export function extractFeatures(landmarks: PoseLandmark[]): PoseFeatures {
  const ls = getLandmark(landmarks, 'left_shoulder');
  const rs = getLandmark(landmarks, 'right_shoulder');
  const le = getLandmark(landmarks, 'left_elbow');
  const re = getLandmark(landmarks, 'right_elbow');
  const lw = getLandmark(landmarks, 'left_wrist');
  const rw = getLandmark(landmarks, 'right_wrist');
  const lh = getLandmark(landmarks, 'left_hip');
  const rh = getLandmark(landmarks, 'right_hip');
  const lk = getLandmark(landmarks, 'left_knee');
  const rk = getLandmark(landmarks, 'right_knee');
  const la = getLandmark(landmarks, 'left_ankle');
  const ra = getLandmark(landmarks, 'right_ankle');

  const shoulder = ls || rs;
  const hip = lh || rh;

  if (!shoulder || !hip) {
    return {
      leftElbowAngle: 0, rightElbowAngle: 0,
      leftShoulderAngle: 0, rightShoulderAngle: 0,
      leftHipAngle: 0, rightHipAngle: 0,
      leftKneeAngle: 0, rightKneeAngle: 0,
      bodyAlignment: 0, hipShoulderDistance: 0,
      handFeetDistance: 0, armSpread: 0, footSpread: 0,
      handHeight: 1, torsoAngle: 0,
      valid: false,
    };
  }

  // Joint Angles (falls back to single side if user is sideways to camera)
  const leftElbowAngle = le && ls && lw ? calculateAngle(ls, le, lw) : 0;
  const rightElbowAngle = re && rs && rw ? calculateAngle(rs, re, rw) : 0;
  const leftShoulderAngle = ls && le && lh ? calculateAngle(le, ls, lh) : 0;
  const rightShoulderAngle = rs && re && rh ? calculateAngle(re, rs, rh) : 0;
  const leftHipAngle = lh && lk && ls ? calculateAngle(ls, lh, lk) : 0;
  const rightHipAngle = rh && rk && rs ? calculateAngle(rs, rh, rk) : 0;
  const leftKneeAngle = lk && lh && la ? calculateAngle(lh, lk, la) : 0;
  const rightKneeAngle = rk && rh && ra ? calculateAngle(rh, rk, ra) : 0;

  const shoulderMid = ls && rs ? midpoint(ls, rs) : shoulder;
  const hipMid = lh && rh ? midpoint(lh, rh) : hip;
  const bodyAlignment = Math.abs(shoulderMid.x - hipMid.x);
  const hipShoulderDistance = calculateDistance(shoulderMid, hipMid);

  // Torso angle relative to vertical: 0 deg = standing upright, ~90 deg = horizontal push-up plank
  const dx = Math.abs(hipMid.x - shoulderMid.x);
  const dy = Math.abs(hipMid.y - shoulderMid.y);
  const torsoAngle = Math.abs(Math.atan2(dx, dy) * (180 / Math.PI));

  // Arm & foot spreads
  const armSpread = lw && rw ? calculateDistance(lw, rw) : lw || rw ? 0.35 : 0;
  const footSpread = la && ra ? calculateDistance(la, ra) : la || ra ? 0.25 : 0;

  // Hand height (relative to shoulders: lower y value = higher in camera frame)
  const wrist = lw && rw ? midpoint(lw, rw) : lw || rw;
  const handHeight = wrist ? wrist.y : 1;

  const handFeetDistance =
    (lw || rw) && (la || ra)
      ? calculateDistance(wrist || shoulderMid, (la && ra ? midpoint(la, ra) : la || ra)!)
      : 0;

  return {
    leftElbowAngle,
    rightElbowAngle,
    leftShoulderAngle,
    rightShoulderAngle,
    leftHipAngle,
    rightHipAngle,
    leftKneeAngle,
    rightKneeAngle,
    bodyAlignment,
    hipShoulderDistance,
    handFeetDistance,
    armSpread,
    footSpread,
    handHeight,
    torsoAngle,
    valid: true,
  };
}

export function averageAngle(a: number, b: number): number {
  if (a > 0 && b > 0) return Math.round(((a + b) / 2) * 10) / 10;
  if (a > 0) return a;
  if (b > 0) return b;
  return 0;
}
