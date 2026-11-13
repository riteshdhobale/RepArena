import type { RepResult, ExerciseType, CoachingFeedback } from '@/lib/types';
import { FORM_ERROR_LABELS } from './form-analyzer';
import { EXERCISE_LABELS } from './types';

export function generateCoaching(
  repResults: RepResult[],
  exercise: ExerciseType,
  durationSeconds: number
): CoachingFeedback {
  if (repResults.length === 0) {
    return {
      summary: 'No reps detected during this session. Make sure your full body is visible in the camera.',
      strengths: [],
      weaknesses: ['No repetitions detected'],
      recommendations: ['Position yourself so your entire body is visible', 'Ensure good lighting'],
      next_target: 'Complete at least 10 reps with visible form.',
    };
  }

  const validReps = repResults.filter((r) => r.valid);
  const invalidReps = repResults.filter((r) => !r.valid);
  const avgScore = Math.round(
    repResults.reduce((sum, r) => sum + r.form_score, 0) / repResults.length
  );
  const validAvgScore = validReps.length > 0
    ? Math.round(validReps.reduce((sum, r) => sum + r.form_score, 0) / validReps.length)
    : 0;
  const bestRep = repResults.reduce((best, r) => (r.form_score > best.form_score ? r : best));
  const errorCounts: Record<string, number> = {};
  repResults.forEach((r) => {
    r.errors.forEach((e) => {
      errorCounts[e] = (errorCounts[e] || 0) + 1;
    });
  });
  const topErrors = Object.entries(errorCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  const exerciseLabel = EXERCISE_LABELS[exercise];
  const validRate = Math.round((validReps.length / repResults.length) * 100);

  // Strengths
  const strengths: string[] = [];
  if (avgScore >= 80) strengths.push(`Excellent overall form with an average score of ${avgScore}%`);
  if (validRate >= 85) strengths.push(`High validity rate — ${validRate}% of reps were clean`);
  if (bestRep.form_score >= 95) strengths.push(`Peak performance — your best rep scored ${bestRep.form_score}%`);
  if (repResults.length >= 25) strengths.push(`Great volume — ${repResults.length} total reps completed`);
  if (validReps.length >= 20) strengths.push(`Strong endurance with ${validReps.length} valid reps`);
  if (strengths.length === 0) strengths.push('You showed up and put in the work — that\'s the first step');

  // Weaknesses
  const weaknesses: string[] = [];
  if (avgScore < 70) weaknesses.push(`Overall form score of ${avgScore}% leaves room for improvement`);
  if (validRate < 60) weaknesses.push(`${invalidReps.length} reps were invalid (${100 - validRate}% rejection rate)`);
  topErrors.forEach(([error, count]) => {
    const label = FORM_ERROR_LABELS[error] || error;
    weaknesses.push(`${label} — occurred ${count} time${count > 1 ? 's' : ''}`);
  });
  if (weaknesses.length === 0) weaknesses.push('No significant form issues detected — keep maintaining your standards');

  // Recommendations
  const recommendations: string[] = [];
  topErrors.forEach(([error]) => {
    switch (error) {
      case 'insufficient_depth':
        recommendations.push('Focus on controlled descent — aim to reach a consistent bottom position every rep');
        break;
      case 'hip_alignment':
        recommendations.push('Practice holding a plank position to build core stability and hip alignment awareness');
        break;
      case 'body_straightness':
        recommendations.push('Keep your core engaged throughout the movement — imagine a straight line from head to heels');
        break;
      case 'torso_lean':
        recommendations.push('Keep your chest up and torso upright — practice in front of a mirror to build awareness');
        break;
      case 'knee_tracking':
        recommendations.push('Ensure both knees bend equally — check your stance width and foot positioning');
        break;
      case 'arm_symmetry':
        recommendations.push('Practice symmetric movements — both arms should reach full extension simultaneously');
        break;
      case 'elbow_position':
        recommendations.push('Keep elbows at a consistent 45-degree angle during push-ups');
        break;
      default:
        recommendations.push(`Focus on correcting: ${FORM_ERROR_LABELS[error] || error}`);
    }
  });
  if (recommendations.length === 0) {
    recommendations.push('Continue your current routine — your form is solid');
    recommendations.push('Try increasing rep count or adding slower tempo for extra challenge');
  }

  // Summary
  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;
  const durationStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  const summary = `You completed ${repResults.length} ${exerciseLabel.toLowerCase()}s in ${durationStr} with an average form score of ${avgScore}%. ${validReps.length} reps were valid with an average score of ${validAvgScore}%.`;

  // Next target
  const targetReps = Math.max(repResults.length + 5, 20);
  const targetScore = Math.min(avgScore + 5, 95);
  const next_target = `${targetReps} reps with ${targetScore}%+ form quality`;

  return {
    summary,
    strengths,
    weaknesses,
    recommendations,
    next_target,
  };
}
