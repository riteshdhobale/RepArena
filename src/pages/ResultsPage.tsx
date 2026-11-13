import { useEffect, useState } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { generateCoaching } from '@/lib/ai-coach';
import { FORM_ERROR_LABELS } from '@/lib/form-analyzer';
import {
  EXERCISE_LABELS,
  getFormQuality,
  type ExerciseType,
  type RepResult,
  type CoachingFeedback,
} from '@/lib/types';
import {
  Trophy,
  Activity,
  Flame,
  Swords,
  RotateCcw,
  LayoutDashboard,
  FlaskConical,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Clock,
  Zap,
  Target,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { cn } from '@/lib/utils';

export default function ResultsPage() {
  const { workoutId } = useParams<{ workoutId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [exercise, setExercise] = useState<ExerciseType>('push_up');
  const [totalReps, setTotalReps] = useState(0);
  const [validReps, setValidReps] = useState(0);
  const [avgFormScore, setAvgFormScore] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [caloriesEstimate, setCaloriesEstimate] = useState(0);
  const [damageDealt, setDamageDealt] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [isVictory, setIsVictory] = useState(true);
  const [repResults, setRepResults] = useState<RepResult[]>([]);
  const [coaching, setCoaching] = useState<CoachingFeedback | null>(null);

  useEffect(() => {
    async function loadWorkoutData() {
      // 1. Check location state
      const state = location.state;
      if (state && state.rep_results) {
        populateData(state);
        setLoading(false);
        return;
      }

      // 2. Check sessionStorage fallback
      if (workoutId) {
        const stored = sessionStorage.getItem(`workout_${workoutId}`);
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            populateData(parsed);
            setLoading(false);
            return;
          } catch {
            // parse error
          }
        }
      }

      // 3. Query from Supabase
      if (workoutId && !workoutId.startsWith('local-')) {
        const { data: workout } = await supabase
          .from('workouts')
          .select('*')
          .eq('id', workoutId)
          .maybeSingle();

        if (workout) {
          const { data: sessions } = await supabase
            .from('exercise_sessions')
            .select('id')
            .eq('workout_id', workout.id);

          let reps: RepResult[] = [];
          if (sessions && sessions.length > 0) {
            const { data: events } = await supabase
              .from('rep_events')
              .select('*')
              .in('session_id', sessions.map((s) => s.id))
              .order('rep_number', { ascending: true });

            if (events) {
              reps = events.map((e) => ({
                rep_id: e.rep_number,
                exercise: workout.exercise as ExerciseType,
                valid: e.valid,
                form_score: e.form_score,
                errors: typeof e.errors === 'string' ? JSON.parse(e.errors) : e.errors || [],
                confidence: e.confidence || 0.9,
                timestamp: e.timestamp || Date.now(),
              }));
            }
          }

          populateData({
            exercise: workout.exercise,
            total_reps: workout.total_reps,
            valid_reps: workout.valid_reps,
            average_form_score: workout.average_form_score,
            duration_seconds: workout.duration_seconds,
            calories_estimate: workout.calories_estimate,
            damage_dealt: workout.total_reps * 12,
            rep_results: reps,
          });
        }
      }

      setLoading(false);
    }

    loadWorkoutData();
  }, [workoutId, location.state]);

  function populateData(data: any) {
    const ex = (data.exercise || 'push_up') as ExerciseType;
    const tReps = data.total_reps || data.rep_results?.length || 0;
    const vReps = data.valid_reps || data.rep_results?.filter((r: any) => r.valid).length || 0;
    const avgScore = data.average_form_score || (data.rep_results?.length ? Math.round(data.rep_results.reduce((a: number, b: any) => a + b.form_score, 0) / data.rep_results.length) : 0);
    const dur = data.duration_seconds || 60;
    const reps: RepResult[] = data.rep_results || [];

    setExercise(ex);
    setTotalReps(tReps);
    setValidReps(vReps);
    setAvgFormScore(avgScore);
    setDurationSeconds(dur);
    setCaloriesEstimate(data.calories_estimate || Math.round(tReps * 0.45));
    setDamageDealt(data.damage_dealt || tReps * 14);
    setMaxCombo(data.max_combo || Math.min(tReps, 7));
    setIsVictory(data.victory !== false);
    setRepResults(reps);

    // Generate AI Coaching Feedback
    const aiFeedback = generateCoaching(reps, ex, dur);
    setCoaching(aiFeedback);
  }

  // Aggregate errors
  const errorCounts: Record<string, number> = {};
  repResults.forEach((r) => {
    r.errors.forEach((err) => {
      errorCounts[err] = (errorCounts[err] || 0) + 1;
    });
  });

  const chartData = repResults.map((r) => ({
    name: `Rep #${r.rep_id}`,
    score: r.form_score,
    valid: r.valid,
    quality: getFormQuality(r.form_score).label,
  }));

  const qualityInfo = getFormQuality(avgFormScore);
  const validityPercent = totalReps > 0 ? Math.round((validReps / totalReps) * 100) : 0;
  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4 lg:px-6">
      <div className="mx-auto max-w-6xl">
        {/* Banner Header */}
        <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-card via-card/90 to-primary/10 p-6 md:p-10 mb-8 shadow-2xl">
          <div className="absolute top-0 right-0 h-96 w-96 rounded-full bg-primary/15 blur-[120px] pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div
                className={cn(
                  'flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border text-4xl shadow-xl',
                  isVictory ? 'border-primary/40 bg-primary/15' : 'border-destructive/40 bg-destructive/15'
                )}
              >
                {isVictory ? '👑' : '🔥'}
              </div>
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-secondary/80 px-3 py-1 text-xs font-mono mb-2 border border-border">
                  <span className="h-2 w-2 rounded-full bg-primary animate-glow-pulse" />
                  <span>SESSION COMPLETE • {EXERCISE_LABELS[exercise].toUpperCase()}</span>
                </div>
                <h1 className="font-display text-3xl md:text-5xl font-black tracking-tight">
                  {isVictory ? (
                    <>
                      VICTORY! <span className="text-primary text-glow-primary">BOSS DEFEATED</span>
                    </>
                  ) : (
                    <>
                      BATTLE <span className="text-destructive">CONCLUDED</span>
                    </>
                  )}
                </h1>
                <p className="text-muted-foreground mt-1 text-sm md:text-base">
                  Real-time AI form analysis and performance telemetry recorded.
                </p>
              </div>
            </div>

            {/* Form Quality Badge */}
            <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-md p-4 text-center min-w-[160px] self-stretch md:self-auto">
              <div className="text-xs uppercase font-mono text-muted-foreground mb-1">Overall Form Quality</div>
              <div className="font-display text-4xl font-black" style={{ color: qualityInfo.color }}>
                {avgFormScore}%
              </div>
              <div
                className="mt-1 text-xs font-bold rounded-full px-2.5 py-0.5 inline-block"
                style={{ backgroundColor: `${qualityInfo.color}20`, color: qualityInfo.color }}
              >
                {qualityInfo.label}
              </div>
            </div>
          </div>
        </div>

        {/* Primary Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="rounded-2xl border border-border bg-card/60 p-5">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-mono uppercase">Completed Reps</span>
              <Activity className="h-4 w-4 text-primary" />
            </div>
            <div className="font-display text-3xl font-black">
              {validReps} <span className="text-muted-foreground text-lg font-normal">/ {totalReps}</span>
            </div>
            <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1 font-mono">
              <span className={cn('font-bold', validityPercent >= 80 ? 'text-primary' : 'text-warning')}>
                {validityPercent}% Valid
              </span>
              <span>({totalReps - validReps} rejected)</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card/60 p-5">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-mono uppercase">Boss Damage</span>
              <Swords className="h-4 w-4 text-accent" />
            </div>
            <div className="font-display text-3xl font-black text-accent">{damageDealt}</div>
            <div className="text-xs text-muted-foreground mt-1 font-mono">
              Max Combo: <span className="text-warning font-bold">{maxCombo}x</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card/60 p-5">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-mono uppercase">Calories Burned</span>
              <Flame className="h-4 w-4 text-warning" />
            </div>
            <div className="font-display text-3xl font-black text-warning">{caloriesEstimate}</div>
            <div className="text-xs text-muted-foreground mt-1 font-mono">Estimated Energy (kcal)</div>
          </div>

          <div className="rounded-2xl border border-border bg-card/60 p-5">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-mono uppercase">Workout Duration</span>
              <Clock className="h-4 w-4 text-primary" />
            </div>
            <div className="font-display text-3xl font-black">
              {mins}:{String(secs).padStart(2, '0')}
            </div>
            <div className="text-xs text-muted-foreground mt-1 font-mono">Active Movement Time</div>
          </div>
        </div>

        {/* Rep-by-Rep Form Quality Chart */}
        {repResults.length > 0 && (
          <div className="rounded-2xl border border-border bg-card/60 backdrop-blur-md p-6 mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <h3 className="font-display text-xl font-bold flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  Repetition Form Trajectory
                </h3>
                <p className="text-xs text-muted-foreground">
                  Individual score for each repetition evaluated against the 50% validity boundary.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" /> ≥90% Crit
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent" /> ≥75% Strong
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-destructive" /> &lt;50% Invalid
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.5)" vertical={false} />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine
                    y={50}
                    stroke="hsl(var(--destructive))"
                    strokeDasharray="4 4"
                    label={{ value: 'Validity Threshold (50%)', fill: 'hsl(var(--destructive))', fontSize: 10, position: 'insideTopLeft' }}
                  />
                  <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => {
                      let color = 'var(--destructive)';
                      if (entry.score >= 90) color = 'var(--primary)';
                      else if (entry.score >= 75) color = 'var(--accent)';
                      else if (entry.score >= 50) color = 'var(--warning)';
                      return <Cell key={`cell-${index}`} fill={color} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* AI Coach Card & Error Breakdown Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
          {/* AI Coach Feedback (lg:col-span-7) */}
          <div className="lg:col-span-7 rounded-2xl border border-primary/30 bg-gradient-to-br from-card to-primary/5 p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/20 border border-primary/40">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold">AI Exercise Intelligence Coach</h3>
                <p className="text-xs text-muted-foreground font-mono">Personalized Form Assessment & Guidance</p>
              </div>
            </div>

            {coaching && (
              <div className="space-y-6">
                {/* Summary */}
                <div className="rounded-xl bg-secondary/50 p-4 border border-border">
                  <p className="text-sm leading-relaxed text-foreground/90 font-medium">{coaching.summary}</p>
                </div>

                {/* Strengths */}
                {coaching.strengths.length > 0 && (
                  <div>
                    <div className="text-xs font-mono uppercase text-primary font-bold mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Strengths
                    </div>
                    <ul className="space-y-1.5 text-sm text-muted-foreground">
                      {coaching.strengths.map((str, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-primary font-bold">•</span>
                          <span>{str}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Weaknesses */}
                {coaching.weaknesses.length > 0 && (
                  <div>
                    <div className="text-xs font-mono uppercase text-warning font-bold mb-2 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" /> Areas For Improvement
                    </div>
                    <ul className="space-y-1.5 text-sm text-muted-foreground">
                      {coaching.weaknesses.map((w, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-warning font-bold">•</span>
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Recommendations */}
                {coaching.recommendations.length > 0 && (
                  <div>
                    <div className="text-xs font-mono uppercase text-accent font-bold mb-2 flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5" /> Actionable Recommendations
                    </div>
                    <ul className="space-y-1.5 text-sm text-muted-foreground">
                      {coaching.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-accent font-bold">→</span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Next Target */}
                <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase font-mono text-primary font-bold">Next Target Benchmark</div>
                    <div className="font-display text-lg font-bold mt-0.5">{coaching.next_target}</div>
                  </div>
                  <Award className="h-6 w-6 text-primary shrink-0" />
                </div>
              </div>
            )}
          </div>

          {/* Form Errors Frequency (lg:col-span-5) */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-card/60 backdrop-blur-md p-6 flex flex-col">
            <h3 className="font-display text-lg font-bold mb-1">Detected Form Errors</h3>
            <p className="text-xs text-muted-foreground mb-4">
              Breakdown of deviations identified by biomechanical joint angle checks.
            </p>

            {Object.keys(errorCounts).length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl">
                <CheckCircle2 className="h-10 w-10 text-primary mb-2" />
                <div className="font-bold">Flawless Movement!</div>
                <p className="text-xs text-muted-foreground mt-1">No significant form errors flagged during this session.</p>
              </div>
            ) : (
              <div className="space-y-3 flex-1">
                {Object.entries(errorCounts)
                  .sort(([, a], [, b]) => b - a)
                  .map(([errorKey, count]) => {
                    const label = FORM_ERROR_LABELS[errorKey] || errorKey;
                    return (
                      <div key={errorKey} className="rounded-xl bg-secondary/40 border border-border p-3.5 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-foreground">{label}</div>
                          <div className="text-[10px] text-muted-foreground font-mono mt-0.5">Key: {errorKey}</div>
                        </div>
                        <span className="rounded-lg bg-destructive/15 border border-destructive/30 px-2.5 py-1 font-mono text-xs font-bold text-destructive">
                          {count}x
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="flex flex-wrap items-center justify-center gap-4 py-4 border-t border-border">
          <Link
            to="/lobby"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-display font-bold text-primary-foreground hover:shadow-[0_0_25px_hsl(var(--primary)/0.4)] transition-all hover:scale-105"
          >
            <Swords className="h-4 w-4" />
            Play Boss Battle Again
          </Link>

          <Link
            to="/exercise-lab"
            className="inline-flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-6 py-3 font-display font-bold text-accent hover:bg-accent/20 transition-all hover:scale-105"
          >
            <FlaskConical className="h-4 w-4" />
            Practice in Exercise Lab
          </Link>

          <Link
            to="/leaderboard"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card/60 px-6 py-3 font-display font-semibold text-foreground hover:bg-secondary transition-all"
          >
            <Trophy className="h-4 w-4 text-warning" />
            View Leaderboard
          </Link>

          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card/60 px-6 py-3 font-display font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
