import { useCallback, useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePoseDetection } from '@/hooks/use-pose-detection';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { classifyExercise, type ClassificationResult } from '@/lib/exercise-classifier';
import { createRepState, updateRepState, createRepResult, getExerciseThresholds, type RepDetectionState } from '@/lib/rep-detector';
import { analyzeForm } from '@/lib/form-analyzer';
import { calculateCalories } from '@/lib/game-engine';
import { generateCoaching } from '@/lib/ai-coach';
import { EXERCISE_LABELS, getFormQuality, type ExerciseType, type RepResult } from '@/lib/types';
import { Camera, CameraOff, Loader2, Activity, Gauge, Zap, Target, AlertCircle, CheckCircle2, XCircle, RotateCcw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const EXERCISES: ExerciseType[] = ['push_up', 'squat', 'jumping_jack', 'lunge'];

export default function ExerciseLabPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleFrameRef = useRef<(landmarks: any[], fps: number) => void>(() => {});
  const { start, stop, isRunning, error, fps, videoRef, canvasRef } = usePoseDetection({
    onFrame: (landmarks, f) => handleFrameRef.current(landmarks, f),
  });

  const [selectedExercise, setSelectedExercise] = useState<ExerciseType>('push_up');
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);

  // Real-time stats
  const [repCount, setRepCount] = useState(0);
  const [validReps, setValidReps] = useState(0);
  const [currentFormScore, setCurrentFormScore] = useState(0);
  const [lastFormQuality, setLastFormQuality] = useState('');
  const [lastErrors, setLastErrors] = useState<string[]>([]);
  const [detectedExercise, setDetectedExercise] = useState<ExerciseType>('idle');
  const [confidence, setConfidence] = useState(0);
  const [repStateLabel, setRepStateLabel] = useState('idle');

  // Refs for the detection loop
  const repStateRef = useRef<RepDetectionState>(createRepState('push_up'));
  const prevFeaturesRef = useRef<ClassificationResult | null>(null);
  const repResultsRef = useRef<RepResult[]>([]);
  const startTimeRef = useRef<number>(0);
  const selectedExerciseRef = useRef<ExerciseType>('push_up');

  useEffect(() => {
    selectedExerciseRef.current = selectedExercise;
    repStateRef.current = createRepState(selectedExercise);
  }, [selectedExercise]);

  const handleFrame = useCallback((landmarks: any[], _fps: number) => {
    const exercise = selectedExerciseRef.current;
    const classification = classifyExercise(landmarks, prevFeaturesRef.current?.features ?? null);
    prevFeaturesRef.current = classification;

    setDetectedExercise(classification.exercise);
    setConfidence(classification.confidence);

    const now = performance.now();
    const result = updateRepState(
      repStateRef.current,
      classification.features,
      now,
      classification.confidence
    );
    setRepStateLabel(result.state);

    if (result.repCompleted && result.bottomFeatures) {
      const thresholds = getExerciseThresholds(exercise);
      const currentAngle = thresholds.getAngle(result.bottomFeatures);
      let depthRatio = 0;
      if (thresholds.type === 'spread_increase') {
        depthRatio = (currentAngle - thresholds.topAngle) / (thresholds.bottomAngle - thresholds.topAngle);
      } else {
        depthRatio = 1 - (currentAngle - thresholds.bottomAngle) / (thresholds.topAngle - thresholds.bottomAngle);
      }
      const clampedDepth = Math.max(0, Math.min(1, depthRatio));

      const formAnalysis = analyzeForm(
        exercise,
        result.bottomFeatures,
        repStateRef.current.topFeatures,
        clampedDepth
      );

      const rep = createRepResult(
        result.repCount,
        exercise,
        formAnalysis.score,
        formAnalysis.errors,
        formAnalysis.confidence
      );

      repResultsRef.current.push(rep);
      setRepCount(result.repCount);
      setCurrentFormScore(formAnalysis.score);
      setLastFormQuality(getFormQuality(formAnalysis.score).label);
      setLastErrors(formAnalysis.errors);

      if (rep.valid) {
        setValidReps((v) => v + 1);
      }
    }
  }, []);

  useEffect(() => {
    handleFrameRef.current = handleFrame;
  }, [handleFrame]);

  const handleStart = async () => {
    setLoading(true);
    const video = document.getElementById('pose-video') as HTMLVideoElement;
    const canvas = document.getElementById('pose-canvas') as HTMLCanvasElement;

    if (!video || !canvas) {
      toast.error('Could not find video elements');
      setLoading(false);
      return;
    }

    repResultsRef.current = [];
    setRepCount(0);
    setValidReps(0);
    setCurrentFormScore(0);
    setLastFormQuality('');
    setLastErrors([]);
    startTimeRef.current = performance.now();

    await start(video, canvas);
    setStarted(true);
    setLoading(false);
  };

  const handleStop = async () => {
    stop();
    setStarted(false);

    const results = repResultsRef.current;
    const duration = Math.round((performance.now() - startTimeRef.current) / 1000);
    const exercise = selectedExerciseRef.current;

    if (results.length === 0) {
      toast.info('No reps detected. Make sure your full body is visible.');
      return;
    }

    // Save workout to database
    if (user) {
      const avgScore = Math.round(results.reduce((s, r) => s + r.form_score, 0) / results.length);
      const validCount = results.filter((r) => r.valid).length;
      const calories = calculateCalories(exercise, results.length);

      const { data: workoutData, error: workoutError } = await supabase
        .from('workouts')
        .insert({
          user_id: user.id,
          exercise,
          duration_seconds: duration,
          total_reps: results.length,
          valid_reps: validCount,
          average_form_score: avgScore,
          calories_estimate: calories,
        })
        .select()
        .maybeSingle();

      if (workoutError) {
        toast.error('Failed to save workout: ' + workoutError.message);
        return;
      }

      if (workoutData) {
        // Save exercise session
        const { data: sessionData } = await supabase
          .from('exercise_sessions')
          .insert({
            workout_id: workoutData.id,
            exercise,
            rep_count: results.length,
            valid_reps: validCount,
            average_form_score: avgScore,
          })
          .select()
          .maybeSingle();

        // Save rep events
        if (sessionData) {
          const repEvents = results.map((r) => ({
            session_id: sessionData.id,
            rep_number: r.rep_id,
            form_score: r.form_score,
            valid: r.valid,
            errors: JSON.stringify(r.errors),
            confidence: r.confidence,
            timestamp: r.timestamp,
          }));

          // Insert in batches
          for (let i = 0; i < repEvents.length; i += 50) {
            await supabase.from('rep_events').insert(repEvents.slice(i, i + 50));
          }
        }

        // Update profile stats
        const newTotalReps = (user ? 0 : 0) + results.length;
        await supabase
          .from('profiles')
          .update({
            total_reps: (await supabase.from('profiles').select('total_reps').eq('id', user.id).maybeSingle()).data?.total_reps + results.length,
            total_workouts: (await supabase.from('profiles').select('total_workouts').eq('id', user.id).maybeSingle()).data?.total_workouts + 1,
            best_form_score: Math.max(
              (await supabase.from('profiles').select('best_form_score').eq('id', user.id).maybeSingle()).data?.best_form_score ?? 0,
              Math.max(...results.map((r) => r.form_score))
            ),
          })
          .eq('id', user.id);

        toast.success(`Workout saved! ${results.length} reps, avg form ${avgScore}%`);
        navigate(`/results/${workoutData.id}`);
      }
    }
  };

  const handleReset = () => {
    repResultsRef.current = [];
    repStateRef.current = createRepState(selectedExerciseRef.current);
    setRepCount(0);
    setValidReps(0);
    setCurrentFormScore(0);
    setLastFormQuality('');
    setLastErrors([]);
    startTimeRef.current = performance.now();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl md:text-4xl font-bold mb-2">
            Exercise <span className="text-primary">Lab</span>
          </h1>
          <p className="text-muted-foreground">Real-time AI pose detection, rep counting, and form analysis</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Camera Feed */}
          <div className="lg:col-span-2 space-y-4">
            {/* Exercise Selector */}
            {!started && (
              <div className="rounded-xl border border-border bg-card/50 p-4">
                <h3 className="text-sm font-semibold text-muted-foreground mb-3">SELECT EXERCISE</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {EXERCISES.map((ex) => (
                    <button
                      key={ex}
                      onClick={() => setSelectedExercise(ex)}
                      className={cn(
                        'rounded-lg border px-3 py-2.5 text-sm font-semibold transition-all',
                        selectedExercise === ex
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-secondary/30 text-muted-foreground hover:text-foreground hover:border-primary/30'
                      )}
                    >
                      {EXERCISE_LABELS[ex]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Camera Container */}
            <div className="relative rounded-xl overflow-hidden border border-border bg-card aspect-video">
              <video
                id="pose-video"
                className="absolute inset-0 h-full w-full object-cover"
                style={{ transform: 'scaleX(-1)' }}
                playsInline
                muted
              />
              <canvas
                id="pose-canvas"
                className="absolute inset-0 h-full w-full"
                style={{ transform: 'scaleX(-1)' }}
              />

              {/* Overlay - Not started */}
              {!started && !loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
                  <Camera className="h-12 w-12 text-primary mb-4" />
                  <p className="text-sm text-muted-foreground mb-6 max-w-xs text-center">
                    Position your camera so your full body is visible. Ensure good lighting.
                  </p>
                  <button
                    onClick={handleStart}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:shadow-[0_0_20px_hsl(var(--primary)/0.4)] transition-all"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </button>
                </div>
              )}

              {/* Loading */}
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/80">
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                </div>
              )}

              {/* Error */}
              {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/90 p-4">
                  <AlertCircle className="h-10 w-10 text-destructive mb-3" />
                  <p className="text-sm text-destructive text-center max-w-xs mb-4">{error}</p>
                  <p className="text-xs text-muted-foreground text-center max-w-xs">
                    Make sure to allow camera access in your browser settings.
                  </p>
                </div>
              )}

              {/* Top overlay stats */}
              {started && (
                <>
                  <div className="absolute top-3 left-3 flex items-center gap-2 rounded-lg bg-background/70 backdrop-blur px-3 py-1.5">
                    <span className={cn('flex h-2 w-2 rounded-full', isRunning ? 'bg-success animate-glow-pulse' : 'bg-muted-foreground')} />
                    <span className="text-xs font-mono text-foreground">{fps} FPS</span>
                  </div>
                  <div className="absolute top-3 right-3 rounded-lg bg-background/70 backdrop-blur px-3 py-1.5">
                    <span className="text-xs font-mono text-muted-foreground">
                      {detectedExercise !== 'idle' && detectedExercise !== 'unknown'
                        ? `Detected: ${EXERCISE_LABELS[detectedExercise]}`
                        : 'Waiting for movement...'}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Controls */}
            {started && (
              <div className="flex gap-3">
                <button
                  onClick={handleStop}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-destructive/10 border border-destructive/30 px-4 py-3 text-sm font-bold text-destructive hover:bg-destructive/20 transition-all"
                >
                  <CameraOff className="h-4 w-4" />
                  Finish & Save
                </button>
                <button
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary border border-border px-4 py-3 text-sm font-semibold text-foreground hover:bg-secondary/70 transition-all"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Stats Panel */}
          <div className="space-y-4">
            {/* Rep Counter - Big Display */}
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-6 text-center">
              <div className="text-sm font-semibold text-primary mb-2">REP COUNT</div>
              <div className="font-display text-6xl font-black text-foreground text-glow-primary">
                {repCount}
              </div>
              <div className="mt-2 text-sm text-muted-foreground">
                {validReps} valid · {repCount - validReps} invalid
              </div>
            </div>

            {/* Form Score */}
            <div className="rounded-xl border border-border bg-card/50 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Target className="h-4 w-4 text-accent" />
                <span className="text-sm font-semibold">Last Rep Form Score</span>
              </div>
              {currentFormScore > 0 ? (
                <>
                  <div className="font-display text-4xl font-bold mb-2" style={{
                    color: currentFormScore >= 90 ? 'var(--success)' : currentFormScore >= 75 ? 'var(--accent)' : currentFormScore >= 50 ? 'var(--warning)' : 'var(--destructive)'
                  }}>
                    {currentFormScore}<span className="text-lg text-muted-foreground">/100</span>
                  </div>
                  <div className="text-sm font-semibold" style={{
                    color: currentFormScore >= 90 ? 'var(--success)' : currentFormScore >= 75 ? 'var(--accent)' : currentFormScore >= 50 ? 'var(--warning)' : 'var(--destructive)'
                  }}>
                    {lastFormQuality}
                  </div>
                </>
              ) : (
                <div className="text-muted-foreground text-sm py-2">Perform a rep to see your score</div>
              )}
            </div>

            {/* Rep State Machine */}
            <div className="rounded-xl border border-border bg-card/50 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold">Rep State</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-mono font-semibold capitalize',
                  repStateLabel === 'idle' || repStateLabel === 'up'
                    ? 'bg-muted/30 text-muted-foreground'
                    : repStateLabel === 'descending'
                    ? 'bg-warning/10 text-warning'
                    : repStateLabel === 'bottom'
                    ? 'bg-accent/10 text-accent'
                    : 'bg-primary/10 text-primary'
                )}>
                  {repStateLabel}
                </div>
              </div>
            </div>

            {/* Confidence */}
            <div className="rounded-xl border border-border bg-card/50 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Gauge className="h-4 w-4 text-accent" />
                <span className="text-sm font-semibold">AI Confidence</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-300"
                    style={{ width: `${confidence * 100}%` }}
                  />
                </div>
                <span className="font-mono text-sm font-bold text-foreground">{Math.round(confidence * 100)}%</span>
              </div>
            </div>

            {/* Form Errors */}
            <div className="rounded-xl border border-border bg-card/50 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Zap className="h-4 w-4 text-warning" />
                <span className="text-sm font-semibold">AI Feedback</span>
              </div>
              {lastErrors.length > 0 ? (
                <div className="space-y-2">
                  {lastErrors.map((err, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <XCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
                      <span>{err.replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                </div>
              ) : currentFormScore > 0 ? (
                <div className="flex items-center gap-2 text-sm text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Good form! No issues detected.</span>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">Start exercising to get feedback</div>
              )}
            </div>

            {/* Privacy notice */}
            <div className="rounded-lg bg-secondary/20 p-3 flex items-start gap-2">
              <Sparkles className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">
                Camera feed is processed locally in your browser. Video is never uploaded.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
